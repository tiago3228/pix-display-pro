-- Stage 1B: immutable ledger structure for actual customer receipts and reversals.
-- No payment automation, installment mutation, allocation, backfill, or write API
-- is introduced in this stage.

CREATE TABLE public.customer_payment_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  entry_type text NOT NULL,
  amount numeric(12, 2) NOT NULL,
  effective_at timestamptz NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  recorded_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  payment_method text NOT NULL,
  reference text,
  idempotency_key text,
  reverses_entry_id uuid,

  CONSTRAINT customer_payment_entries_type_check
    CHECK (entry_type IN ('receipt', 'reversal')),
  CONSTRAINT customer_payment_entries_amount_positive
    CHECK (amount > 0),
  CONSTRAINT customer_payment_entries_method_nonblank
    CHECK (length(btrim(payment_method)) > 0),
  CONSTRAINT customer_payment_entries_idempotency_nonblank
    CHECK (idempotency_key IS NULL OR length(btrim(idempotency_key)) > 0),
  CONSTRAINT customer_payment_entries_reversal_shape
    CHECK (
      (entry_type = 'receipt' AND reverses_entry_id IS NULL)
      OR (entry_type = 'reversal' AND reverses_entry_id IS NOT NULL)
    ),
  CONSTRAINT customer_payment_entries_not_self_reversal
    CHECK (reverses_entry_id IS NULL OR reverses_entry_id <> id),

  CONSTRAINT customer_payment_entries_store_fk
    FOREIGN KEY (store_id)
    REFERENCES public.stores (id)
    ON DELETE RESTRICT,
  CONSTRAINT customer_payment_entries_customer_store_fk
    FOREIGN KEY (store_id, customer_id)
    REFERENCES public.customers (store_id, id)
    ON DELETE RESTRICT,

  -- Candidate key supports the same-store, same-customer self-reference below.
  CONSTRAINT customer_payment_entries_store_customer_id_uq
    UNIQUE (store_id, customer_id, id),
  CONSTRAINT customer_payment_entries_reversal_target_fk
    FOREIGN KEY (store_id, customer_id, reverses_entry_id)
    REFERENCES public.customer_payment_entries (store_id, customer_id, id)
    ON DELETE RESTRICT
);

-- A supplied key is unique within its store across receipts and reversals.
CREATE UNIQUE INDEX customer_payment_entries_store_idempotency_uq
  ON public.customer_payment_entries (store_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- Owner ledger views by customer and effective date, and store-wide date views.
CREATE INDEX customer_payment_entries_store_customer_effective_idx
  ON public.customer_payment_entries (store_id, customer_id, effective_at DESC);
CREATE INDEX customer_payment_entries_store_effective_idx
  ON public.customer_payment_entries (store_id, effective_at DESC);
CREATE INDEX customer_payment_entries_reverses_entry_idx
  ON public.customer_payment_entries (store_id, customer_id, reverses_entry_id)
  WHERE reverses_entry_id IS NOT NULL;

ALTER TABLE public.customer_payment_entries ENABLE ROW LEVEL SECURITY;

-- Read-only stage. service_role bypasses RLS in Supabase, so deny table writes
-- explicitly as well; no INSERT/UPDATE/DELETE/TRUNCATE grant is made here.
REVOKE ALL ON TABLE public.customer_payment_entries
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.customer_payment_entries TO authenticated;

CREATE POLICY "owners read customer payment entries"
  ON public.customer_payment_entries
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.stores AS s
      WHERE s.id = customer_payment_entries.store_id
        AND s.owner_id = auth.uid()
    )
  );

-- A reversal must point to an actual receipt, not to another reversal.
-- The composite FK enforces tenant/customer identity independently.
CREATE OR REPLACE FUNCTION public.validate_customer_payment_reversal()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
  IF NEW.entry_type = 'reversal' AND NOT EXISTS (
    SELECT 1
    FROM public.customer_payment_entries AS original
    WHERE original.id = NEW.reverses_entry_id
      AND original.store_id = NEW.store_id
      AND original.customer_id = NEW.customer_id
      AND original.entry_type = 'receipt'
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'a reversal must reference an existing receipt for the same store and customer';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.validate_customer_payment_reversal()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER customer_payment_entries_validate_reversal
  BEFORE INSERT ON public.customer_payment_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_customer_payment_reversal();

-- Deny mutations with a database trigger as defense in depth, including
-- service_role sessions that bypass RLS. SQL privileges below also deny writes.
CREATE OR REPLACE FUNCTION public.reject_customer_payment_entry_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
BEGIN
  RAISE EXCEPTION USING
    ERRCODE = '55000',
    MESSAGE = 'customer payment entries are immutable';
END;
$function$;

REVOKE ALL ON FUNCTION public.reject_customer_payment_entry_mutation()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER customer_payment_entries_immutable_rows
  BEFORE UPDATE OR DELETE ON public.customer_payment_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.reject_customer_payment_entry_mutation();

CREATE TRIGGER customer_payment_entries_immutable_truncate
  BEFORE TRUNCATE ON public.customer_payment_entries
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.reject_customer_payment_entry_mutation();
