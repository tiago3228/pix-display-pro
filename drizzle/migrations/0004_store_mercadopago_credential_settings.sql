ALTER TABLE public.mercadopago_store_connections
  ADD COLUMN IF NOT EXISTS connection_method text NOT NULL DEFAULT 'oauth' CHECK (connection_method IN ('oauth', 'credentials')),
  ADD COLUMN IF NOT EXISTS payments_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS setup_complete boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS webhook_secret_ciphertext text,
  ADD COLUMN IF NOT EXISTS validated_at timestamptz;
REVOKE ALL ON public.mercadopago_store_connections FROM anon, authenticated;
GRANT ALL ON public.mercadopago_store_connections TO service_role;
ALTER TABLE public.mercadopago_store_connections ENABLE ROW LEVEL SECURITY;
COMMENT ON COLUMN public.mercadopago_store_connections.payments_enabled IS 'Owner-controlled switch; public checkout still requires platform activation and store eligibility.';
COMMENT ON COLUMN public.mercadopago_store_connections.webhook_secret_ciphertext IS 'AES-256-GCM encrypted seller webhook signing secret; never exposed to client queries.';