-- Stage 1A: future financial obligations.
-- This migration intentionally does not backfill historical orders, alter installments,
-- change existing RLS policies, or create checkout/financial write operations.

-- Candidate keys used by tenant-scoped composite foreign keys below. These are
-- additive indexes over existing primary-keyed rows; no existing data is rewritten.
CREATE UNIQUE INDEX IF NOT EXISTS customers_store_id_id_uq
  ON public.customers (store_id, id);

CREATE UNIQUE INDEX IF NOT EXISTS orders_store_id_id_uq
  ON public.orders (store_id, id);

CREATE UNIQUE INDEX IF NOT EXISTS orders_store_id_id_customer_id_uq
  ON public.orders (store_id, id, customer_id);

CREATE UNIQUE INDEX IF NOT EXISTS installments_store_id_order_id_id_uq
  ON public.installments (store_id, order_id, id);

CREATE UNIQUE INDEX IF NOT EXISTS installments_store_order_customer_id_uq
  ON public.installments (store_id, order_id, customer_id, id);

CREATE TABLE public.financial_obligations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  order_id uuid NOT NULL,
  installment_id uuid,
  amount numeric(10, 2) NOT NULL,
  due_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,

  CONSTRAINT financial_obligations_amount_positive
    CHECK (amount > 0),

  CONSTRAINT financial_obligations_store_fk
    FOREIGN KEY (store_id)
    REFERENCES public.stores (id)
    ON DELETE RESTRICT,

  CONSTRAINT financial_obligations_customer_store_fk
    FOREIGN KEY (store_id, customer_id)
    REFERENCES public.customers (store_id, id)
    ON DELETE RESTRICT,

  -- This composite reference makes the obligation's customer match the order's
  -- customer, and the separate order FK below also enforces the same store/order.
  CONSTRAINT financial_obligations_order_customer_fk
    FOREIGN KEY (store_id, order_id, customer_id)
    REFERENCES public.orders (store_id, id, customer_id)
    ON DELETE RESTRICT,

  CONSTRAINT financial_obligations_order_store_fk
    FOREIGN KEY (store_id, order_id)
    REFERENCES public.orders (store_id, id)
    ON DELETE RESTRICT,

  -- NULL installment_id means a single cash/one-shot obligation. When present,
  -- the installment must belong to this same store, order, and customer.
  CONSTRAINT financial_obligations_installment_order_fk
    FOREIGN KEY (store_id, order_id, customer_id, installment_id)
    REFERENCES public.installments (store_id, order_id, customer_id, id)
    ON DELETE RESTRICT
);

-- Transactional discriminator: the primary key serializes competing inserts
-- for one order, and the stored model prevents cash/installment mixing.
CREATE TABLE public.financial_obligation_order_models (
  store_id uuid NOT NULL,
  order_id uuid NOT NULL,
  model text NOT NULL CHECK (model IN ('cash', 'installment')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (store_id, order_id),
  CONSTRAINT financial_obligation_order_models_order_fk
    FOREIGN KEY (store_id, order_id)
    REFERENCES public.orders (store_id, id)
    ON DELETE RESTRICT
);

ALTER TABLE public.financial_obligation_order_models ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.financial_obligation_order_models
  FROM PUBLIC, anon, authenticated, service_role;

-- One cash obligation per order; one obligation per installment.
CREATE UNIQUE INDEX financial_obligations_one_cash_per_order_uq
  ON public.financial_obligations (store_id, order_id)
  WHERE installment_id IS NULL;

CREATE UNIQUE INDEX financial_obligations_one_per_installment_uq
  ON public.financial_obligations (store_id, installment_id)
  WHERE installment_id IS NOT NULL;

-- Supports owner views by customer and due date, plus lookups from order history.
CREATE INDEX financial_obligations_store_customer_due_idx
  ON public.financial_obligations (store_id, customer_id, due_date);

CREATE INDEX financial_obligations_store_order_idx
  ON public.financial_obligations (store_id, order_id);

ALTER TABLE public.financial_obligations ENABLE ROW LEVEL SECURITY;

-- The phase establishes read access only. No INSERT/UPDATE/DELETE policy exists,
-- and the grants below deny all writes until a later reviewed migration.
REVOKE ALL ON TABLE public.financial_obligations FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.financial_obligations TO authenticated;

CREATE POLICY "owners read financial obligations"
  ON public.financial_obligations
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.stores AS s
      WHERE s.id = financial_obligations.store_id
        AND s.owner_id = auth.uid()
    )
  );

-- An atomic upsert into the unique per-order row is the concurrency gate. A
-- conflicting transaction waits on the primary-key conflict; it can proceed
-- only if its model matches. A failed later FK/check rolls this row back too.
CREATE OR REPLACE FUNCTION public.enforce_financial_obligation_order_model()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  requested_model text;
BEGIN
  requested_model := CASE
    WHEN NEW.installment_id IS NULL THEN 'cash'
    ELSE 'installment'
  END;

  INSERT INTO public.financial_obligation_order_models (store_id, order_id, model)
  VALUES (NEW.store_id, NEW.order_id, requested_model)
  ON CONFLICT (store_id, order_id)
  DO UPDATE
    SET model = EXCLUDED.model
    WHERE public.financial_obligation_order_models.model = EXCLUDED.model;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'an order cannot mix cash and installment financial obligations';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.enforce_financial_obligation_order_model()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER financial_obligations_enforce_order_model
  BEFORE INSERT OR UPDATE OF store_id, order_id, installment_id
  ON public.financial_obligations
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_financial_obligation_order_model();
