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
