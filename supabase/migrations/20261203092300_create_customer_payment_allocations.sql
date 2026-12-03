-- Stage 1C: immutable allocation events between actual customer receipts
-- and financial obligations. No payment automation, installment mutation,
-- write API, or historical allocation backfill is introduced.
BEGIN;

-- Serialize initial counter seeding against any owner-level/manual inserts.
LOCK TABLE public.customer_payment_entries, public.financial_obligations
  IN SHARE ROW EXCLUSIVE MODE;

DO $check_stage_1b_reversal_state$
BEGIN
  IF to_regclass('public.customer_payment_reversal_balances') IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '42P01',
      MESSAGE = 'Stage 1C requires the Stage 1B customer_payment_reversal_balances table';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.customer_payment_entries AS receipt
    LEFT JOIN public.customer_payment_reversal_balances AS balance
      ON balance.receipt_entry_id = receipt.id
     AND balance.store_id = receipt.store_id
     AND balance.customer_id = receipt.customer_id
    LEFT JOIN LATERAL (
      SELECT COALESCE(sum(reversal.amount), 0)::numeric(12, 2) AS ledger_reversed
      FROM public.customer_payment_entries AS reversal
      WHERE reversal.entry_type = 'reversal'
        AND reversal.reverses_entry_id = receipt.id
        AND reversal.store_id = receipt.store_id
        AND reversal.customer_id = receipt.customer_id
    ) AS totals ON true
    WHERE receipt.entry_type = 'receipt'
      AND (
        balance.receipt_entry_id IS NULL
        OR balance.original_amount <> receipt.amount
        OR balance.reversed_amount <> totals.ledger_reversed
      )
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'Stage 1B reversal balances are missing or inconsistent with the immutable payment ledger';
  END IF;
END;
$check_stage_1b_reversal_state$;

-- Candidate key needed for tenant/customer-composite allocation references.
CREATE UNIQUE INDEX IF NOT EXISTS financial_obligations_store_customer_id_uq
  ON public.financial_obligations (store_id, customer_id, id);

CREATE TABLE public.customer_payment_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  payment_entry_id uuid NOT NULL,
  financial_obligation_id uuid NOT NULL,
  entry_type text NOT NULL,
  amount numeric(12, 2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  reverses_allocation_id uuid,

  CONSTRAINT customer_payment_allocations_type_check
    CHECK (entry_type IN ('allocation', 'reversal')),
  CONSTRAINT customer_payment_allocations_amount_positive
    CHECK (amount > 0),
  CONSTRAINT customer_payment_allocations_entry_shape
    CHECK (
      (entry_type = 'allocation' AND reverses_allocation_id IS NULL)
      OR (entry_type = 'reversal' AND reverses_allocation_id IS NOT NULL)
    ),
  CONSTRAINT customer_payment_allocations_not_self_reversal
    CHECK (reverses_allocation_id IS NULL OR reverses_allocation_id <> id),

  CONSTRAINT customer_payment_allocations_store_fk
    FOREIGN KEY (store_id)
    REFERENCES public.stores (id)
    ON DELETE RESTRICT,
  CONSTRAINT customer_payment_allocations_payment_customer_fk
    FOREIGN KEY (store_id, customer_id, payment_entry_id)
    REFERENCES public.customer_payment_entries (store_id, customer_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT customer_payment_allocations_obligation_customer_fk
    FOREIGN KEY (store_id, customer_id, financial_obligation_id)
    REFERENCES public.financial_obligations (store_id, customer_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT customer_payment_allocations_store_customer_id_uq
    UNIQUE (store_id, customer_id, id),
  CONSTRAINT customer_payment_allocations_reversal_target_fk
    FOREIGN KEY (store_id, customer_id, reverses_allocation_id)
    REFERENCES public.customer_payment_allocations (store_id, customer_id, id)
    ON DELETE RESTRICT
);

-- Per-receipt guard: payment reversals and allocation events update this same
-- row, so they serialize and cannot race past each other's available-balance check.
CREATE TABLE public.customer_payment_allocation_receipt_balances (
  payment_entry_id uuid PRIMARY KEY,
  store_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  receipt_amount numeric(12, 2) NOT NULL CHECK (receipt_amount > 0),
  reversed_amount numeric(12, 2) NOT NULL DEFAULT 0,
  net_allocated_amount numeric(12, 2) NOT NULL DEFAULT 0,
  CONSTRAINT customer_payment_allocation_receipt_reversed_nonnegative
    CHECK (reversed_amount >= 0),
  CONSTRAINT customer_payment_allocation_receipt_allocated_nonnegative
    CHECK (net_allocated_amount >= 0),
  CONSTRAINT customer_payment_allocation_receipt_not_overdrawn
    CHECK (reversed_amount + net_allocated_amount <= receipt_amount),
  CONSTRAINT customer_payment_allocation_receipt_fk
    FOREIGN KEY (store_id, customer_id, payment_entry_id)
    REFERENCES public.customer_payment_entries (store_id, customer_id, id)
    ON DELETE RESTRICT
);

-- Per-obligation guard serializes competing allocations across different receipts.
CREATE TABLE public.financial_obligation_allocation_balances (
  financial_obligation_id uuid PRIMARY KEY,
  store_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  obligation_amount numeric(12, 2) NOT NULL CHECK (obligation_amount > 0),
  net_allocated_amount numeric(12, 2) NOT NULL DEFAULT 0,
  CONSTRAINT financial_obligation_allocation_nonnegative
    CHECK (net_allocated_amount >= 0),
  CONSTRAINT financial_obligation_allocation_not_overdrawn
    CHECK (net_allocated_amount <= obligation_amount),
  CONSTRAINT financial_obligation_allocation_obligation_fk
    FOREIGN KEY (store_id, customer_id, financial_obligation_id)
    REFERENCES public.financial_obligations (store_id, customer_id, id)
    ON DELETE RESTRICT
);

-- Per-original-allocation guard limits how much may be reversed over time.
CREATE TABLE public.customer_payment_allocation_entry_balances (
  allocation_entry_id uuid PRIMARY KEY,
  store_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  original_amount numeric(12, 2) NOT NULL CHECK (original_amount > 0),
  reversed_amount numeric(12, 2) NOT NULL DEFAULT 0,
  CONSTRAINT customer_payment_allocation_entry_reversed_nonnegative
    CHECK (reversed_amount >= 0),
  CONSTRAINT customer_payment_allocation_entry_not_overreversed
    CHECK (reversed_amount <= original_amount),
  CONSTRAINT customer_payment_allocation_entry_fk
    FOREIGN KEY (store_id, customer_id, allocation_entry_id)
    REFERENCES public.customer_payment_allocations (store_id, customer_id, id)
    ON DELETE RESTRICT
);

ALTER TABLE public.customer_payment_allocation_receipt_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_obligation_allocation_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_payment_allocation_entry_balances ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.customer_payment_allocation_receipt_balances,
  public.financial_obligation_allocation_balances,
  public.customer_payment_allocation_entry_balances
  FROM PUBLIC, anon, authenticated, service_role;

-- Seed aggregate state only; the allocation ledger itself is new and receives
-- no backfill. Receipt reversals are sourced from the checked Stage 1B counter.
INSERT INTO public.customer_payment_allocation_receipt_balances
  (payment_entry_id, store_id, customer_id, receipt_amount, reversed_amount, net_allocated_amount)
SELECT
  receipt.id,
  receipt.store_id,
  receipt.customer_id,
  receipt.amount,
  reversal_balance.reversed_amount,
  0
FROM public.customer_payment_entries AS receipt
JOIN public.customer_payment_reversal_balances AS reversal_balance
  ON reversal_balance.receipt_entry_id = receipt.id
 AND reversal_balance.store_id = receipt.store_id
 AND reversal_balance.customer_id = receipt.customer_id
WHERE receipt.entry_type = 'receipt';

INSERT INTO public.financial_obligation_allocation_balances
  (financial_obligation_id, store_id, customer_id, obligation_amount, net_allocated_amount)
SELECT id, store_id, customer_id, amount, 0
FROM public.financial_obligations;

-- Query indexes for owner views and event history.
CREATE INDEX customer_payment_allocations_store_customer_created_idx
  ON public.customer_payment_allocations (store_id, customer_id, created_at DESC);
CREATE INDEX customer_payment_allocations_payment_idx
  ON public.customer_payment_allocations (store_id, payment_entry_id, created_at);
CREATE INDEX customer_payment_allocations_obligation_idx
  ON public.customer_payment_allocations (store_id, financial_obligation_id, created_at);
CREATE INDEX customer_payment_allocations_reversal_target_idx
  ON public.customer_payment_allocations (store_id, reverses_allocation_id)
  WHERE reverses_allocation_id IS NOT NULL;

ALTER TABLE public.customer_payment_allocations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.customer_payment_allocations
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.customer_payment_allocations TO authenticated;

CREATE POLICY "owners read customer payment allocations"
  ON public.customer_payment_allocations
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.stores AS s
      WHERE s.id = customer_payment_allocations.store_id
        AND s.owner_id = auth.uid()
    )
  );

-- Initialize per-receipt state for receipts inserted after this migration.
CREATE OR REPLACE FUNCTION public.initialize_customer_payment_allocation_receipt_balance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
  IF NEW.entry_type = 'receipt' THEN
    INSERT INTO public.customer_payment_allocation_receipt_balances
      (payment_entry_id, store_id, customer_id, receipt_amount, reversed_amount, net_allocated_amount)
    VALUES (NEW.id, NEW.store_id, NEW.customer_id, NEW.amount, 0, 0);
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.initialize_customer_payment_allocation_receipt_balance()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER customer_payment_entries_initialize_allocation_receipt_balance
  AFTER INSERT ON public.customer_payment_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.initialize_customer_payment_allocation_receipt_balance();

-- Initialize per-obligation state for obligations inserted after this migration.
CREATE OR REPLACE FUNCTION public.initialize_financial_obligation_allocation_balance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
  INSERT INTO public.financial_obligation_allocation_balances
    (financial_obligation_id, store_id, customer_id, obligation_amount, net_allocated_amount)
  VALUES (NEW.id, NEW.store_id, NEW.customer_id, NEW.amount, 0);
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.initialize_financial_obligation_allocation_balance()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER financial_obligations_initialize_allocation_balance
  AFTER INSERT ON public.financial_obligations
  FOR EACH ROW
  EXECUTE FUNCTION public.initialize_financial_obligation_allocation_balance();

-- A payment reversal must not reduce the actual payment below net allocations.
-- The Stage 1B trigger runs first (name ordering); any failure here rolls both
-- counter updates back in the same transaction. Reverse allocation events first.
CREATE OR REPLACE FUNCTION public.guard_payment_reversal_against_allocations()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  updated_payment_id uuid;
BEGIN
  IF NEW.entry_type = 'reversal' THEN
    PERFORM 1
    FROM public.customer_payment_allocation_receipt_balances AS balance
    WHERE balance.payment_entry_id = NEW.reverses_entry_id
      AND balance.store_id = NEW.store_id
      AND balance.customer_id = NEW.customer_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION USING
        ERRCODE = '23514',
        MESSAGE = 'payment reversal has no matching allocation balance';
    END IF;

    UPDATE public.customer_payment_allocation_receipt_balances AS balance
       SET reversed_amount = balance.reversed_amount + NEW.amount
     WHERE balance.payment_entry_id = NEW.reverses_entry_id
       AND balance.store_id = NEW.store_id
       AND balance.customer_id = NEW.customer_id
       AND balance.reversed_amount + NEW.amount + balance.net_allocated_amount <= balance.receipt_amount
    RETURNING balance.payment_entry_id INTO updated_payment_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION USING
        ERRCODE = '23514',
        MESSAGE = 'reverse related allocations first; payment reversal would exceed the unallocated receipt balance';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.guard_payment_reversal_against_allocations()
  FROM PUBLIC, anon, authenticated, service_role;

-- PostgreSQL fires same-event triggers alphabetically; z places this after the
-- existing Stage 1B validate_customer_payment_reversal trigger.
CREATE TRIGGER customer_payment_entries_zz_guard_reversal_allocations
  BEFORE INSERT ON public.customer_payment_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_payment_reversal_against_allocations();

-- Apply/reverse an allocation with atomic conditional counter updates. The
-- receipt row is always locked before the obligation and original-event rows.
CREATE OR REPLACE FUNCTION public.validate_customer_payment_allocation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  original_allocation public.customer_payment_allocations%ROWTYPE;
  updated_id uuid;
BEGIN
  IF NEW.entry_type = 'allocation' THEN
    IF NEW.reverses_allocation_id IS NOT NULL OR NOT EXISTS (
      SELECT 1
      FROM public.customer_payment_entries AS payment
      WHERE payment.id = NEW.payment_entry_id
        AND payment.store_id = NEW.store_id
        AND payment.customer_id = NEW.customer_id
        AND payment.entry_type = 'receipt'
    ) THEN
      RAISE EXCEPTION USING
        ERRCODE = '23514',
        MESSAGE = 'an allocation must reference an original receipt for the same store and customer';
    END IF;

    PERFORM 1
    FROM public.customer_payment_allocation_receipt_balances AS balance
    WHERE balance.payment_entry_id = NEW.payment_entry_id
      AND balance.store_id = NEW.store_id
      AND balance.customer_id = NEW.customer_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION USING
        ERRCODE = '23514',
        MESSAGE = 'allocation amount exceeds the receipt amount available after reversals';
    END IF;

    UPDATE public.customer_payment_allocation_receipt_balances AS balance
       SET net_allocated_amount = balance.net_allocated_amount + NEW.amount
     WHERE balance.payment_entry_id = NEW.payment_entry_id
       AND balance.store_id = NEW.store_id
       AND balance.customer_id = NEW.customer_id
       AND balance.reversed_amount + balance.net_allocated_amount + NEW.amount <= balance.receipt_amount
    RETURNING balance.payment_entry_id INTO updated_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION USING
        ERRCODE = '23514',
        MESSAGE = 'allocation amount exceeds the receipt amount available after reversals';
    END IF;

    PERFORM 1
    FROM public.financial_obligation_allocation_balances AS balance
    WHERE balance.financial_obligation_id = NEW.financial_obligation_id
      AND balance.store_id = NEW.store_id
      AND balance.customer_id = NEW.customer_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION USING
        ERRCODE = '23514',
        MESSAGE = 'allocation amount exceeds the obligation balance';
    END IF;

    UPDATE public.financial_obligation_allocation_balances AS balance
       SET net_allocated_amount = balance.net_allocated_amount + NEW.amount
     WHERE balance.financial_obligation_id = NEW.financial_obligation_id
       AND balance.store_id = NEW.store_id
       AND balance.customer_id = NEW.customer_id
       AND balance.net_allocated_amount + NEW.amount <= balance.obligation_amount
    RETURNING balance.financial_obligation_id INTO updated_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION USING
        ERRCODE = '23514',
        MESSAGE = 'allocation amount exceeds the obligation balance';
    END IF;

  ELSIF NEW.entry_type = 'reversal' THEN
    SELECT * INTO original_allocation
    FROM public.customer_payment_allocations AS original
    WHERE original.id = NEW.reverses_allocation_id
      AND original.store_id = NEW.store_id
      AND original.customer_id = NEW.customer_id
      AND original.payment_entry_id = NEW.payment_entry_id
      AND original.financial_obligation_id = NEW.financial_obligation_id
      AND original.entry_type = 'allocation';

    IF NOT FOUND THEN
      RAISE EXCEPTION USING
        ERRCODE = '23514',
        MESSAGE = 'an allocation reversal must reference an original allocation for the same receipt and obligation';
    END IF;

    PERFORM 1
    FROM public.customer_payment_allocation_receipt_balances AS balance
    WHERE balance.payment_entry_id = NEW.payment_entry_id
      AND balance.store_id = NEW.store_id
      AND balance.customer_id = NEW.customer_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION USING
        ERRCODE = '23514',
        MESSAGE = 'allocation reversal exceeds the receipt net allocations';
    END IF;

    UPDATE public.customer_payment_allocation_receipt_balances AS balance
       SET net_allocated_amount = balance.net_allocated_amount - NEW.amount
     WHERE balance.payment_entry_id = NEW.payment_entry_id
       AND balance.store_id = NEW.store_id
       AND balance.customer_id = NEW.customer_id
       AND balance.net_allocated_amount >= NEW.amount
    RETURNING balance.payment_entry_id INTO updated_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION USING
        ERRCODE = '23514',
        MESSAGE = 'allocation reversal exceeds the receipt net allocations';
    END IF;

    PERFORM 1
    FROM public.financial_obligation_allocation_balances AS balance
    WHERE balance.financial_obligation_id = NEW.financial_obligation_id
      AND balance.store_id = NEW.store_id
      AND balance.customer_id = NEW.customer_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION USING
        ERRCODE = '23514',
        MESSAGE = 'allocation reversal exceeds the obligation net allocations';
    END IF;

    UPDATE public.financial_obligation_allocation_balances AS balance
       SET net_allocated_amount = balance.net_allocated_amount - NEW.amount
     WHERE balance.financial_obligation_id = NEW.financial_obligation_id
       AND balance.store_id = NEW.store_id
       AND balance.customer_id = NEW.customer_id
       AND balance.net_allocated_amount >= NEW.amount
    RETURNING balance.financial_obligation_id INTO updated_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION USING
        ERRCODE = '23514',
        MESSAGE = 'allocation reversal exceeds the obligation net allocations';
    END IF;

    UPDATE public.customer_payment_allocation_entry_balances AS balance
       SET reversed_amount = balance.reversed_amount + NEW.amount
     WHERE balance.allocation_entry_id = NEW.reverses_allocation_id
       AND balance.store_id = NEW.store_id
       AND balance.customer_id = NEW.customer_id
       AND balance.reversed_amount + NEW.amount <= balance.original_amount
    RETURNING balance.allocation_entry_id INTO updated_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION USING
        ERRCODE = '23514',
        MESSAGE = 'allocation reversal exceeds the original allocation remaining amount';
    END IF;

  ELSE
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'unsupported customer payment allocation event type';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.validate_customer_payment_allocation()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER customer_payment_allocations_validate_event
  BEFORE INSERT ON public.customer_payment_allocations
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_customer_payment_allocation();

-- Track each original allocation so cumulative allocation reversals cannot
-- exceed that allocation; this helper is transactional with ledger insertion.
CREATE OR REPLACE FUNCTION public.initialize_customer_payment_allocation_entry_balance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
  IF NEW.entry_type = 'allocation' THEN
    INSERT INTO public.customer_payment_allocation_entry_balances
      (allocation_entry_id, store_id, customer_id, original_amount, reversed_amount)
    VALUES (NEW.id, NEW.store_id, NEW.customer_id, NEW.amount, 0);
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.initialize_customer_payment_allocation_entry_balance()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER customer_payment_allocations_initialize_entry_balance
  AFTER INSERT ON public.customer_payment_allocations
  FOR EACH ROW
  EXECUTE FUNCTION public.initialize_customer_payment_allocation_entry_balance();

-- Append-only event history, with SQL permissions as well as trigger protection.
CREATE OR REPLACE FUNCTION public.reject_customer_payment_allocation_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
BEGIN
  RAISE EXCEPTION USING
    ERRCODE = '55000',
    MESSAGE = 'customer payment allocations are immutable';
END;
$function$;

REVOKE ALL ON FUNCTION public.reject_customer_payment_allocation_mutation()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER customer_payment_allocations_immutable_rows
  BEFORE UPDATE OR DELETE ON public.customer_payment_allocations
  FOR EACH ROW
  EXECUTE FUNCTION public.reject_customer_payment_allocation_mutation();

CREATE TRIGGER customer_payment_allocations_immutable_truncate
  BEFORE TRUNCATE ON public.customer_payment_allocations
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.reject_customer_payment_allocation_mutation();

COMMIT;
