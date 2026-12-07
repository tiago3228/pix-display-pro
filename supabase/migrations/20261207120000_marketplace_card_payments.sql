-- Revisão apenas. NÃO EXECUTAR sem validar o schema implantado e a RPC
-- create_storefront_order_atomic em staging.
-- O Vitrini nunca armazena cartão; os tokens OAuth abaixo chegam criptografados
-- pelo backend usando MERCADOPAGO_MARKETPLACE_ENCRYPTION_KEY.

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'not_started',
  ADD COLUMN IF NOT EXISTS payment_provider text,
  ADD COLUMN IF NOT EXISTS payment_reference text,
  ADD COLUMN IF NOT EXISTS payment_confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_reserved_until timestamptz;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.orders'::regclass
      AND conname = 'orders_payment_method_check'
  ) THEN
    ALTER TABLE public.orders DROP CONSTRAINT orders_payment_method_check;
  END IF;
END $$;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_method_check
  CHECK (payment_method IN ('pix_avista', 'parcelado', 'mercadopago_card'));

ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_status_check
  CHECK (payment_status IN ('not_started', 'pending', 'approved', 'rejected', 'cancelled', 'expired', 'refunded', 'charged_back'));

CREATE TABLE IF NOT EXISTS public.mercadopago_store_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL UNIQUE REFERENCES public.stores(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'mercadopago',
  merchant_user_id text NOT NULL,
  merchant_nickname text,
  access_token_ciphertext text,
  refresh_token_ciphertext text,
  expires_at timestamptz,
  scopes text,
  status text NOT NULL DEFAULT 'connected',
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mercadopago_store_connections_provider_check CHECK (provider = 'mercadopago'),
  CONSTRAINT mercadopago_store_connections_status_check CHECK (status IN ('connected', 'revoked', 'expired', 'error', 'disconnected'))
);

CREATE TABLE IF NOT EXISTS public.mercadopago_oauth_states (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  state_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mercadopago_oauth_states_expiry_idx
  ON public.mercadopago_oauth_states (expires_at, consumed_at);

CREATE TABLE IF NOT EXISTS public.mercadopago_storefront_checkouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'mercadopago',
  preference_id text,
  external_reference text NOT NULL UNIQUE,
  idempotency_key text NOT NULL UNIQUE,
  checkout_url text,
  provider_payment_id text,
  amount numeric NOT NULL,
  currency text NOT NULL DEFAULT 'BRL',
  status text NOT NULL DEFAULT 'pending',
  reserved_until timestamptz,
  approved_at timestamptz,
  refunded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mercadopago_storefront_checkouts_provider_check CHECK (provider = 'mercadopago'),
  CONSTRAINT mercadopago_storefront_checkouts_status_check CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled', 'expired', 'refunded', 'charged_back')),
  CONSTRAINT mercadopago_storefront_checkouts_amount_check CHECK (amount >= 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS mercadopago_storefront_checkouts_payment_idx
  ON public.mercadopago_storefront_checkouts (provider, provider_payment_id)
  WHERE provider_payment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS mercadopago_storefront_checkouts_store_idx
  ON public.mercadopago_storefront_checkouts (store_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.mercadopago_storefront_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id text NOT NULL UNIQUE,
  event_type text NOT NULL,
  resource_id text NOT NULL,
  checkout_id uuid REFERENCES public.mercadopago_storefront_checkouts(id) ON DELETE SET NULL,
  payload_hash text NOT NULL,
  status text NOT NULL DEFAULT 'received',
  error_message text,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  CONSTRAINT mercadopago_storefront_events_status_check CHECK (status IN ('received', 'processed', 'error'))
);

DROP TRIGGER IF EXISTS mercadopago_store_connections_updated ON public.mercadopago_store_connections;
CREATE TRIGGER mercadopago_store_connections_updated BEFORE UPDATE ON public.mercadopago_store_connections
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS mercadopago_storefront_checkouts_updated ON public.mercadopago_storefront_checkouts;
CREATE TRIGGER mercadopago_storefront_checkouts_updated BEFORE UPDATE ON public.mercadopago_storefront_checkouts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

REVOKE ALL ON public.mercadopago_store_connections FROM anon, authenticated;
REVOKE ALL ON public.mercadopago_oauth_states FROM anon, authenticated;
REVOKE ALL ON public.mercadopago_storefront_events FROM anon, authenticated;
GRANT ALL ON public.mercadopago_store_connections, public.mercadopago_oauth_states,
  public.mercadopago_storefront_checkouts, public.mercadopago_storefront_events TO service_role;

ALTER TABLE public.mercadopago_store_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mercadopago_oauth_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mercadopago_storefront_checkouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mercadopago_storefront_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owner reads marketplace connection metadata" ON public.mercadopago_store_connections;
CREATE POLICY "owner reads marketplace connection metadata" ON public.mercadopago_store_connections
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.stores s WHERE s.id = store_id AND s.owner_id = auth.uid()));

DROP POLICY IF EXISTS "owner reads marketplace checkouts" ON public.mercadopago_storefront_checkouts;
CREATE POLICY "owner reads marketplace checkouts" ON public.mercadopago_storefront_checkouts
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.stores s WHERE s.id = store_id AND s.owner_id = auth.uid()));

-- BLOQUEIO OBRIGATÓRIO ANTES DA ATIVAÇÃO:
-- 1. A RPC existente create_storefront_order_atomic deve aceitar mercadopago_card,
--    persistir payment_status='pending' e reservar estoque com idempotência.
-- 2. Deve existir uma operação server-side de expiração/cancelamento que libere o estoque.
-- 3. A criação do pedido e da preferência Mercado Pago não é transação distribuída.
-- 4. Validar grants, RLS, colunas e a RPC contra staging antes de remover o bloqueio
--    MERCADOPAGO_MARKETPLACE_RPC_VERIFIED=false.
