-- Cupons de desconto são privados e podem ser gerenciados apenas pelo proprietário
-- de uma loja PRO (ou em período de avaliação PRO). A validação pública ocorre
-- exclusivamente no servidor; o navegador nunca consulta esta tabela diretamente.

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS coupon_enabled boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.products.coupon_enabled IS
  'Indica se este produto aceita cupons de desconto de loja.';

CREATE TABLE IF NOT EXISTS public.store_coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  code text NOT NULL CHECK (code ~ '^[A-Z0-9][A-Z0-9_-]{2,31}$'),
  discount_percent integer NOT NULL CHECK (discount_percent BETWEEN 1 AND 95),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_coupons_store_code_unique UNIQUE (store_id, code)
);

CREATE INDEX IF NOT EXISTS store_coupons_store_active_idx
  ON public.store_coupons (store_id, is_active);

ALTER TABLE public.store_coupons ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.store_coupons FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.store_coupons TO authenticated;
GRANT ALL ON TABLE public.store_coupons TO service_role;

CREATE POLICY "Premium owners manage store coupons"
  ON public.store_coupons
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = store_coupons.store_id
        AND s.owner_id = auth.uid()
        AND (s.plan = 'pro' OR (s.pro_trial_ends_at IS NOT NULL AND s.pro_trial_ends_at > now()))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = store_coupons.store_id
        AND s.owner_id = auth.uid()
        AND (s.plan = 'pro' OR (s.pro_trial_ends_at IS NOT NULL AND s.pro_trial_ends_at > now()))
    )
  );

CREATE TRIGGER store_coupons_updated_at
  BEFORE UPDATE ON public.store_coupons
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Impede que uma chamada direta ao Supabase marque produtos de lojas básicas
-- como elegíveis, mesmo que tente contornar a interface.
CREATE OR REPLACE FUNCTION public.enforce_product_coupon_premium_access()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.coupon_enabled AND NOT EXISTS (
    SELECT 1
    FROM public.stores s
    WHERE s.id = NEW.store_id
      AND (s.plan = 'pro' OR (s.pro_trial_ends_at IS NOT NULL AND s.pro_trial_ends_at > now()))
  ) THEN
    RAISE EXCEPTION 'Cupons de desconto são exclusivos de lojas PRO.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_product_coupon_premium_access() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS products_coupon_premium_access ON public.products;
CREATE TRIGGER products_coupon_premium_access
  BEFORE INSERT OR UPDATE OF coupon_enabled, store_id ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.enforce_product_coupon_premium_access();
