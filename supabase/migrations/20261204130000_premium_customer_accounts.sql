-- Contas de clientes da vitrine Premium.
-- O checkout anônimo permanece suportado; o vínculo com auth é opcional.

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS auth_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS marketing_opt_in boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS marketing_opt_in_at timestamptz,
  ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS privacy_accepted_at timestamptz;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS customer_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS customer_email text;

CREATE UNIQUE INDEX IF NOT EXISTS customers_store_auth_user_uidx
  ON public.customers (store_id, auth_user_id)
  WHERE auth_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS customers_store_email_idx ON public.customers (store_id, lower(email));
CREATE INDEX IF NOT EXISTS orders_customer_user_idx ON public.orders (customer_user_id, created_at DESC);

-- Mantém o acesso administrativo existente e acrescenta somente o acesso do próprio cliente.
DROP POLICY IF EXISTS "customers read own account" ON public.customers;
CREATE POLICY "customers read own account" ON public.customers
  FOR SELECT TO authenticated
  USING (auth_user_id = auth.uid());

DROP POLICY IF EXISTS "customers update own marketing preference" ON public.customers;
CREATE POLICY "customers update own marketing preference" ON public.customers
  FOR UPDATE TO authenticated
  USING (auth_user_id = auth.uid())
  WITH CHECK (auth_user_id = auth.uid());

DROP POLICY IF EXISTS "customers read own orders" ON public.orders;
CREATE POLICY "customers read own orders" ON public.orders
  FOR SELECT TO authenticated
  USING (customer_user_id = auth.uid());

DROP POLICY IF EXISTS "customers read own order items" ON public.order_items;
CREATE POLICY "customers read own order items" ON public.order_items
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = order_id AND o.customer_user_id = auth.uid()
  ));

-- Cadastro/atualização feito pelo próprio cliente após o OTP.
CREATE OR REPLACE FUNCTION public.upsert_storefront_customer(
  p_store_id uuid,
  p_name text,
  p_whatsapp text,
  p_marketing_opt_in boolean,
  p_terms_accepted boolean DEFAULT true,
  p_privacy_accepted boolean DEFAULT true
)
RETURNS public.customers
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_email text := lower(trim(coalesce((SELECT email FROM auth.users WHERE id = v_user_id), '')));
  v_customer public.customers;
  v_whatsapp text := regexp_replace(coalesce(p_whatsapp, ''), '[^0-9]', '', 'g');
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF left(v_whatsapp, 2) = '55' AND length(v_whatsapp) > 11 THEN
    v_whatsapp := substr(v_whatsapp, 3);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.stores WHERE id = p_store_id AND is_active = true) THEN
    RAISE EXCEPTION 'store_not_found';
  END IF;
  IF length(v_whatsapp) < 10 OR length(v_whatsapp) > 13 THEN RAISE EXCEPTION 'invalid_whatsapp'; END IF;

  SELECT * INTO v_customer
  FROM public.customers
  WHERE store_id = p_store_id AND (auth_user_id = v_user_id OR whatsapp = v_whatsapp)
  ORDER BY (auth_user_id = v_user_id) DESC
  LIMIT 1;

  IF v_customer.id IS NULL THEN
    INSERT INTO public.customers (store_id, name, whatsapp, email, auth_user_id, marketing_opt_in,
      marketing_opt_in_at, terms_accepted_at, privacy_accepted_at)
    VALUES (p_store_id, trim(coalesce(p_name, '')), v_whatsapp, nullif(v_email, ''), v_user_id,
      coalesce(p_marketing_opt_in, false), CASE WHEN p_marketing_opt_in THEN now() END,
      CASE WHEN p_terms_accepted THEN now() END, CASE WHEN p_privacy_accepted THEN now() END)
    RETURNING * INTO v_customer;
  ELSE
    UPDATE public.customers SET
      name = COALESCE(NULLIF(trim(p_name), ''), name),
      whatsapp = v_whatsapp,
      email = COALESCE(NULLIF(v_email, ''), email),
      auth_user_id = v_user_id,
      marketing_opt_in = coalesce(p_marketing_opt_in, false),
      marketing_opt_in_at = CASE WHEN p_marketing_opt_in THEN COALESCE(marketing_opt_in_at, now()) ELSE NULL END,
      terms_accepted_at = CASE WHEN p_terms_accepted THEN COALESCE(terms_accepted_at, now()) ELSE terms_accepted_at END,
      privacy_accepted_at = CASE WHEN p_privacy_accepted THEN COALESCE(privacy_accepted_at, now()) ELSE privacy_accepted_at END
    WHERE id = v_customer.id
    RETURNING * INTO v_customer;
  END IF;
  RETURN v_customer;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_storefront_orders(p_store_id uuid)
RETURNS TABLE (
  id uuid, number bigint, total numeric, status text, created_at timestamptz,
  customer_name text, customer_whatsapp text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT o.id, o.number, o.total, o.status, o.created_at, o.customer_name, o.customer_whatsapp
  FROM public.orders o
  WHERE o.store_id = p_store_id AND o.customer_user_id = auth.uid()
  ORDER BY o.created_at DESC;
$$;

CREATE OR REPLACE FUNCTION public.claim_my_storefront_orders(p_store_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  UPDATE public.orders o
  SET customer_user_id = auth.uid()
  WHERE o.store_id = p_store_id
    AND o.customer_user_id IS NULL
    AND EXISTS (
      SELECT 1 FROM public.customers c
      WHERE c.id = o.customer_id AND c.store_id = p_store_id AND c.auth_user_id = auth.uid()
    );
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_storefront_customer(uuid, text, text, boolean, boolean, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_storefront_customer(uuid, text, text, boolean, boolean, boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.get_my_storefront_orders(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_storefront_orders(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.claim_my_storefront_orders(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_my_storefront_orders(uuid) TO authenticated;
