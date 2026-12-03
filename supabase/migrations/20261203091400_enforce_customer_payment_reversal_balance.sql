-- Stage 1B corrective migration for databases where
-- public.customer_payment_entries already exists.
-- Does not recreate or update/delete any ledger entry.
BEGIN;

-- Exclude concurrent ledger inserts while validating existing data, seeding the
-- private balance table, and installing both triggers.
LOCK TABLE public.customer_payment_entries IN SHARE ROW EXCLUSIVE MODE;

-- Existing entries must be representable without silently accepting an
-- over-reversed receipt or semantically duplicate idempotency keys.
DO $validate_existing_entries$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.customer_payment_entries AS receipt
    JOIN public.customer_payment_entries AS reversal
      ON reversal.reverses_entry_id = receipt.id
     AND reversal.store_id = receipt.store_id
     AND reversal.customer_id = receipt.customer_id
     AND reversal.entry_type = 'reversal'
    WHERE receipt.entry_type = 'receipt'
    GROUP BY receipt.id, receipt.amount
    HAVING sum(reversal.amount) > receipt.amount
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'cannot install reversal balance guard: existing reversals exceed an original receipt';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.customer_payment_entries
    WHERE idempotency_key IS NOT NULL
    GROUP BY store_id, btrim(idempotency_key)
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '23505',
      MESSAGE = 'cannot normalize idempotency keys: existing keys collide after trimming';
  END IF;
END;
$validate_existing_entries$;

-- Private mutable concurrency guard; the customer ledger stays append-only.
CREATE TABLE public.customer_payment_reversal_balances (
  receipt_entry_id uuid PRIMARY KEY,
  store_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  original_amount numeric(12, 2) NOT NULL CHECK (original_amount > 0),
  reversed_amount numeric(12, 2) NOT NULL DEFAULT 0,
  CONSTRAINT customer_payment_reversal_balances_nonnegative
    CHECK (reversed_amount >= 0),
  CONSTRAINT customer_payment_reversal_balances_not_overpaid
    CHECK (reversed_amount <= original_amount),
  CONSTRAINT customer_payment_reversal_balances_receipt_fk
    FOREIGN KEY (store_id, customer_id, receipt_entry_id)
    REFERENCES public.customer_payment_entries (store_id, customer_id, id)
    ON DELETE RESTRICT
);

ALTER TABLE public.customer_payment_reversal_balances ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.customer_payment_reversal_balances
  FROM PUBLIC, anon, authenticated, service_role;

-- Derive guard state from the immutable ledger already present; no ledger row
-- is updated, deleted, or reclassified.
INSERT INTO public.customer_payment_reversal_balances
  (receipt_entry_id, store_id, customer_id, original_amount, reversed_amount)
SELECT
  receipt.id,
  receipt.store_id,
  receipt.customer_id,
  receipt.amount,
  COALESCE(sum(reversal.amount), 0)::numeric(12, 2)
FROM public.customer_payment_entries AS receipt
LEFT JOIN public.customer_payment_entries AS reversal
  ON reversal.reverses_entry_id = receipt.id
 AND reversal.store_id = receipt.store_id
 AND reversal.customer_id = receipt.customer_id
 AND reversal.entry_type = 'reversal'
WHERE receipt.entry_type = 'receipt'
GROUP BY receipt.id, receipt.store_id, receipt.customer_id, receipt.amount;

-- Canonicalize keys in the existing BEFORE INSERT trigger and enforce trimmed
-- uniqueness even if another authorized SQL path bypasses that trigger.
DROP INDEX public.customer_payment_entries_store_idempotency_uq;
CREATE UNIQUE INDEX customer_payment_entries_store_idempotency_uq
  ON public.customer_payment_entries (store_id, btrim(idempotency_key))
  WHERE idempotency_key IS NOT NULL;

CREATE OR REPLACE FUNCTION public.initialize_customer_payment_reversal_balance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
  IF NEW.entry_type = 'receipt' THEN
    INSERT INTO public.customer_payment_reversal_balances
      (receipt_entry_id, store_id, customer_id, original_amount, reversed_amount)
    VALUES (NEW.id, NEW.store_id, NEW.customer_id, NEW.amount, 0);
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.initialize_customer_payment_reversal_balance()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER customer_payment_entries_initialize_reversal_balance
  AFTER INSERT ON public.customer_payment_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.initialize_customer_payment_reversal_balance();

-- Replace the existing validator function; its existing BEFORE INSERT trigger
-- keeps its name and now trims keys and atomically reserves reversal balance.
CREATE OR REPLACE FUNCTION public.validate_customer_payment_reversal()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  updated_receipt_id uuid;
BEGIN
  IF NEW.idempotency_key IS NOT NULL THEN
    NEW.idempotency_key := btrim(NEW.idempotency_key);
  END IF;

  IF NEW.entry_type = 'reversal' THEN
    IF NOT EXISTS (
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

    UPDATE public.customer_payment_reversal_balances AS balance
       SET reversed_amount = balance.reversed_amount + NEW.amount
     WHERE balance.receipt_entry_id = NEW.reverses_entry_id
       AND balance.store_id = NEW.store_id
       AND balance.customer_id = NEW.customer_id
       AND balance.reversed_amount + NEW.amount <= balance.original_amount
    RETURNING balance.receipt_entry_id INTO updated_receipt_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION USING
        ERRCODE = '23514',
        MESSAGE = 'reversal amount exceeds the remaining receipt balance';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.validate_customer_payment_reversal()
  FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
