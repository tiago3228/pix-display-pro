-- Stage 1D: transactional operations over the approved 1A/1B/1C ledgers.
-- This is a manual, owner-confirmed receipt API only. It is not called from
-- checkout and does not treat a customer's Pix declaration as payment proof.
-- effective_at is an instant (timestamptz); callers must send ISO-8601 with an
-- explicit offset. Existing DATE due_dates are not generated or modified here.
BEGIN;

-- Private operation-level idempotency records. Ledger rows remain the financial
-- source of truth; this table only maps an operation key/payload to its result.
CREATE TABLE public.financial_operation_idempotency (
  store_id uuid NOT NULL,
  idempotency_key text NOT NULL,
  operation_type text NOT NULL,
  request_payload jsonb NOT NULL,
  result_payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  CONSTRAINT financial_operation_idempotency_type_check
    CHECK (operation_type IN (
      'record_receipt',
      'allocate_receipt',
      'reverse_allocation',
      'reverse_receipt'
    )),
  CONSTRAINT financial_operation_idempotency_key_nonblank
    CHECK (length(btrim(idempotency_key)) BETWEEN 1 AND 200),
  CONSTRAINT financial_operation_idempotency_store_fk
    FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE RESTRICT,
  PRIMARY KEY (store_id, idempotency_key)
);

CREATE UNIQUE INDEX financial_operation_idempotency_normalized_key_uq
  ON public.financial_operation_idempotency (store_id, btrim(idempotency_key));

ALTER TABLE public.financial_operation_idempotency ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.financial_operation_idempotency
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.reject_financial_operation_idempotency_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
BEGIN
  RAISE EXCEPTION USING
    ERRCODE = '55000',
    MESSAGE = 'financial operation idempotency records are immutable';
END;
$function$;

REVOKE ALL ON FUNCTION public.reject_financial_operation_idempotency_mutation()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER financial_operation_idempotency_immutable_rows
  BEFORE UPDATE OR DELETE ON public.financial_operation_idempotency
  FOR EACH ROW
  EXECUTE FUNCTION public.reject_financial_operation_idempotency_mutation();

CREATE TRIGGER financial_operation_idempotency_immutable_truncate
  BEFORE TRUNCATE ON public.financial_operation_idempotency
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.reject_financial_operation_idempotency_mutation();

-- Only store owners can enter the transactional API. Public RPCs call this
-- private helper before accessing or changing any ledger rows.
CREATE OR REPLACE FUNCTION public.assert_financial_store_owner(p_store_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  actor_id uuid := auth.uid();
BEGIN
  IF actor_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.stores AS s
    WHERE s.id = p_store_id AND s.owner_id = actor_id
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'the authenticated user is not the owner of this store';
  END IF;
  RETURN actor_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.assert_financial_store_owner(uuid)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.assert_financial_event_input(
  p_amount numeric,
  p_effective_at timestamptz,
  p_idempotency_key text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
  normalized_key text := btrim(p_idempotency_key);
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 9999999999.99
     OR p_amount <> round(p_amount, 2) THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'amount must be positive and have at most two decimal places';
  END IF;
  IF p_effective_at IS NULL OR p_effective_at > statement_timestamp() THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'effective_at must be a non-future instant';
  END IF;
  IF normalized_key IS NULL OR length(normalized_key) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'idempotency_key must contain 1 to 200 nonblank characters';
  END IF;
  RETURN normalized_key;
END;
$function$;

REVOKE ALL ON FUNCTION public.assert_financial_event_input(numeric, timestamptz, text)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.normalize_financial_allocation_requests(p_requests jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
  normalized jsonb;
BEGIN
  IF p_requests IS NULL OR jsonb_typeof(p_requests) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'allocations must be a JSON array';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_requests) AS item(value)
    WHERE jsonb_typeof(item.value) IS DISTINCT FROM 'object'
       OR jsonb_typeof(item.value->'obligation_id') IS DISTINCT FROM 'string'
       OR (item.value->>'obligation_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR jsonb_typeof(item.value->'amount') IS DISTINCT FROM 'number'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'each allocation must contain a UUID obligation_id and numeric amount';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_requests) AS item(value)
    WHERE (item.value->>'amount')::numeric <= 0
       OR (item.value->>'amount')::numeric <> round((item.value->>'amount')::numeric, 2)
       OR (item.value->>'amount')::numeric > 9999999999.99
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'allocation amounts must be positive and have at most two decimal places';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object('obligation_id', grouped.obligation_id, 'amount', grouped.amount)
      ORDER BY grouped.obligation_id
    ),
    '[]'::jsonb
  )
  INTO normalized
  FROM (
    SELECT (item.value->>'obligation_id')::uuid AS obligation_id,
           sum((item.value->>'amount')::numeric) AS amount
    FROM jsonb_array_elements(p_requests) AS item(value)
    GROUP BY (item.value->>'obligation_id')::uuid
  ) AS grouped;
  RETURN normalized;
END;
$function$;

REVOKE ALL ON FUNCTION public.normalize_financial_allocation_requests(jsonb)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.normalize_financial_allocation_reversals(p_requests jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
DECLARE
  normalized jsonb;
BEGIN
  IF p_requests IS NULL OR jsonb_typeof(p_requests) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'allocation_reversals must be a JSON array';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_requests) AS item(value)
    WHERE jsonb_typeof(item.value) IS DISTINCT FROM 'object'
       OR jsonb_typeof(item.value->'allocation_id') IS DISTINCT FROM 'string'
       OR (item.value->>'allocation_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR jsonb_typeof(item.value->'amount') IS DISTINCT FROM 'number'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'each allocation reversal must contain a UUID allocation_id and numeric amount';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_requests) AS item(value)
    WHERE (item.value->>'amount')::numeric <= 0
       OR (item.value->>'amount')::numeric <> round((item.value->>'amount')::numeric, 2)
       OR (item.value->>'amount')::numeric > 9999999999.99
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'allocation reversal amounts must be positive and have at most two decimal places';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object('allocation_id', grouped.allocation_id, 'amount', grouped.amount)
      ORDER BY grouped.allocation_id
    ),
    '[]'::jsonb
  )
  INTO normalized
  FROM (
    SELECT (item.value->>'allocation_id')::uuid AS allocation_id,
           sum((item.value->>'amount')::numeric) AS amount
    FROM jsonb_array_elements(p_requests) AS item(value)
    GROUP BY (item.value->>'allocation_id')::uuid
  ) AS grouped;
  RETURN normalized;
END;
$function$;

REVOKE ALL ON FUNCTION public.normalize_financial_allocation_reversals(jsonb)
  FROM PUBLIC, anon, authenticated, service_role;

-- Serialize a store-scoped idempotency key and return a previously committed
-- result only when both operation type and canonical request match exactly.
CREATE OR REPLACE FUNCTION public.claim_financial_operation(
  p_store_id uuid,
  p_idempotency_key text,
  p_operation_type text,
  p_request_payload jsonb,
  p_result_payload jsonb,
  p_actor_id uuid
)
RETURNS TABLE(result_payload jsonb, is_duplicate boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  existing_type text;
  existing_request jsonb;
  existing_result jsonb;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext(p_store_id::text),
    pg_catalog.hashtext(p_idempotency_key)
  );

  SELECT operation.operation_type, operation.request_payload, operation.result_payload
    INTO existing_type, existing_request, existing_result
  FROM public.financial_operation_idempotency AS operation
  WHERE operation.store_id = p_store_id
    AND operation.idempotency_key = p_idempotency_key;

  IF FOUND THEN
    IF existing_type <> p_operation_type OR existing_request <> p_request_payload THEN
      RAISE EXCEPTION USING
        ERRCODE = '23505',
        MESSAGE = 'idempotency key was already used with a different financial operation or payload';
    END IF;
    RETURN QUERY SELECT existing_result, true;
    RETURN;
  END IF;

  INSERT INTO public.financial_operation_idempotency
    (store_id, idempotency_key, operation_type, request_payload, result_payload, created_by)
  VALUES
    (p_store_id, p_idempotency_key, p_operation_type, p_request_payload, p_result_payload, p_actor_id);

  RETURN QUERY SELECT p_result_payload, false;
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_financial_operation(uuid, text, text, jsonb, jsonb, uuid)
  FROM PUBLIC, anon, authenticated, service_role;

-- Record one owner-confirmed real receipt and its initial allocations atomically.
CREATE OR REPLACE FUNCTION public.record_customer_payment_receipt(
  p_store_id uuid,
  p_customer_id uuid,
  p_amount numeric,
  p_effective_at timestamptz,
  p_payment_method text,
  p_idempotency_key text,
  p_allocations jsonb DEFAULT '[]'::jsonb,
  p_reference text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  actor_id uuid;
  normalized_key text;
  normalized_method text := btrim(p_payment_method);
  normalized_reference text := NULLIF(btrim(p_reference), '');
  allocations jsonb;
  allocation_plan jsonb;
  request_data jsonb;
  planned_result jsonb;
  response jsonb;
  is_duplicate boolean;
  payment_id uuid := gen_random_uuid();
  expected_count integer;
  valid_count integer;
  allocation_total numeric;
  item record;
BEGIN
  actor_id := public.assert_financial_store_owner(p_store_id);
  normalized_key := public.assert_financial_event_input(p_amount, p_effective_at, p_idempotency_key);
  IF normalized_method IS NULL OR length(normalized_method) > 80 THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'payment_method must contain 1 to 80 nonblank characters';
  END IF;
  allocations := public.normalize_financial_allocation_requests(p_allocations);

  SELECT count(*), COALESCE(sum(requested.amount), 0)
    INTO expected_count, allocation_total
  FROM jsonb_to_recordset(allocations) AS requested(obligation_id uuid, amount numeric);
  IF allocation_total > p_amount THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'allocation total cannot exceed the receipt amount';
  END IF;

  request_data := jsonb_build_object(
    'customer_id', p_customer_id,
    'amount', p_amount,
    'effective_at', p_effective_at,
    'payment_method', normalized_method,
    'reference', normalized_reference,
    'allocations', allocations
  );
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', gen_random_uuid(),
        'obligation_id', requested.obligation_id,
        'amount', requested.amount
      ) ORDER BY requested.obligation_id
    ),
    '[]'::jsonb
  ) INTO allocation_plan
  FROM jsonb_to_recordset(allocations) AS requested(obligation_id uuid, amount numeric);
  SELECT COALESCE(jsonb_agg(value->'id' ORDER BY ordinal), '[]'::jsonb)
    INTO planned_result
  FROM jsonb_array_elements(allocation_plan) WITH ORDINALITY AS plan(value, ordinal);
  planned_result := jsonb_build_object('payment_entry_id', payment_id, 'allocation_ids', planned_result);

  SELECT claim.result_payload, claim.is_duplicate
    INTO response, is_duplicate
  FROM public.claim_financial_operation(
    p_store_id, normalized_key, 'record_receipt', request_data, planned_result, actor_id
  ) AS claim;
  IF is_duplicate THEN
    RETURN response || jsonb_build_object('duplicate', true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.customers AS c
    WHERE c.store_id = p_store_id AND c.id = p_customer_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'customer does not belong to the specified store';
  END IF;

  SELECT count(*) INTO valid_count
  FROM jsonb_to_recordset(allocations) AS requested(obligation_id uuid, amount numeric)
  JOIN public.financial_obligations AS obligation
    ON obligation.id = requested.obligation_id
   AND obligation.store_id = p_store_id
   AND obligation.customer_id = p_customer_id;
  IF valid_count <> expected_count THEN
    RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'every allocation must reference an obligation for the same store and customer';
  END IF;

  INSERT INTO public.customer_payment_entries
    (id, store_id, customer_id, entry_type, amount, effective_at, recorded_by,
     payment_method, reference, idempotency_key)
  VALUES
    (payment_id, p_store_id, p_customer_id, 'receipt', p_amount, p_effective_at,
     actor_id, normalized_method, normalized_reference, normalized_key);

  FOR item IN
    SELECT (plan.value->>'id')::uuid AS allocation_id,
           (plan.value->>'obligation_id')::uuid AS obligation_id,
           (plan.value->>'amount')::numeric AS amount
    FROM jsonb_array_elements(allocation_plan) AS plan(value)
    ORDER BY (plan.value->>'obligation_id')::uuid
  LOOP
    INSERT INTO public.customer_payment_allocations
      (id, store_id, customer_id, payment_entry_id, financial_obligation_id,
       entry_type, amount, created_by)
    VALUES
      (item.allocation_id, p_store_id, p_customer_id, payment_id, item.obligation_id,
       'allocation', item.amount, actor_id);
  END LOOP;

  RETURN response || jsonb_build_object('duplicate', false);
END;
$function$;

REVOKE ALL ON FUNCTION public.record_customer_payment_receipt(uuid, uuid, numeric, timestamptz, text, text, jsonb, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_customer_payment_receipt(uuid, uuid, numeric, timestamptz, text, text, jsonb, text)
  TO authenticated;

-- Allocate an existing original receipt later, without creating another receipt.
CREATE OR REPLACE FUNCTION public.allocate_customer_payment_receipt(
  p_store_id uuid,
  p_payment_entry_id uuid,
  p_allocations jsonb,
  p_idempotency_key text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  actor_id uuid;
  normalized_key text;
  allocations jsonb;
  allocation_plan jsonb;
  request_data jsonb;
  planned_result jsonb;
  response jsonb;
  is_duplicate boolean;
  v_customer_id uuid;
  expected_count integer;
  valid_count integer;
  allocation_total numeric;
  item record;
BEGIN
  actor_id := public.assert_financial_store_owner(p_store_id);
  normalized_key := btrim(p_idempotency_key);
  IF normalized_key IS NULL OR length(normalized_key) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'idempotency_key must contain 1 to 200 nonblank characters';
  END IF;
  allocations := public.normalize_financial_allocation_requests(p_allocations);
  SELECT count(*), COALESCE(sum(requested.amount), 0)
    INTO expected_count, allocation_total
  FROM jsonb_to_recordset(allocations) AS requested(obligation_id uuid, amount numeric);
  IF expected_count = 0 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'at least one allocation is required';
  END IF;

  request_data := jsonb_build_object('payment_entry_id', p_payment_entry_id, 'allocations', allocations);
  SELECT COALESCE(
    jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'obligation_id', requested.obligation_id, 'amount', requested.amount)
      ORDER BY requested.obligation_id),
    '[]'::jsonb
  ) INTO allocation_plan
  FROM jsonb_to_recordset(allocations) AS requested(obligation_id uuid, amount numeric);
  SELECT COALESCE(jsonb_agg(value->'id' ORDER BY ordinal), '[]'::jsonb)
    INTO planned_result
  FROM jsonb_array_elements(allocation_plan) WITH ORDINALITY AS plan(value, ordinal);
  planned_result := jsonb_build_object('payment_entry_id', p_payment_entry_id, 'allocation_ids', planned_result);

  SELECT claim.result_payload, claim.is_duplicate
    INTO response, is_duplicate
  FROM public.claim_financial_operation(p_store_id, normalized_key, 'allocate_receipt', request_data, planned_result, actor_id) AS claim;
  IF is_duplicate THEN
    RETURN response || jsonb_build_object('duplicate', true);
  END IF;

  SELECT payment.customer_id
    INTO v_customer_id
  FROM public.customer_payment_entries AS payment
  WHERE payment.id = p_payment_entry_id
    AND payment.store_id = p_store_id
    AND payment.entry_type = 'receipt';
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'payment_entry_id must identify an original receipt in this store';
  END IF;

  SELECT count(*) INTO valid_count
  FROM jsonb_to_recordset(allocations) AS requested(obligation_id uuid, amount numeric)
  JOIN public.financial_obligations AS obligation
    ON obligation.id = requested.obligation_id
   AND obligation.store_id = p_store_id
   AND obligation.customer_id = v_customer_id;
  IF valid_count <> expected_count THEN
    RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'every allocation must reference an obligation for the receipt customer and store';
  END IF;

  FOR item IN
    SELECT (plan.value->>'id')::uuid AS allocation_id,
           (plan.value->>'obligation_id')::uuid AS obligation_id,
           (plan.value->>'amount')::numeric AS amount
    FROM jsonb_array_elements(allocation_plan) AS plan(value)
    ORDER BY (plan.value->>'obligation_id')::uuid
  LOOP
    INSERT INTO public.customer_payment_allocations
      (id, store_id, customer_id, payment_entry_id, financial_obligation_id,
       entry_type, amount, created_by)
    VALUES
      (item.allocation_id, p_store_id, v_customer_id, p_payment_entry_id, item.obligation_id,
       'allocation', item.amount, actor_id);
  END LOOP;

  RETURN response || jsonb_build_object('duplicate', false);
END;
$function$;

REVOKE ALL ON FUNCTION public.allocate_customer_payment_receipt(uuid, uuid, jsonb, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.allocate_customer_payment_receipt(uuid, uuid, jsonb, text)
  TO authenticated;

-- Reverse part/all of one allocation as an append-only compensating event.
CREATE OR REPLACE FUNCTION public.reverse_customer_payment_allocation(
  p_store_id uuid,
  p_allocation_entry_id uuid,
  p_amount numeric,
  p_idempotency_key text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  actor_id uuid;
  normalized_key text;
  original public.customer_payment_allocations%ROWTYPE;
  request_data jsonb;
  planned_result jsonb;
  response jsonb;
  is_duplicate boolean;
  reversal_id uuid := gen_random_uuid();
BEGIN
  actor_id := public.assert_financial_store_owner(p_store_id);
  normalized_key := public.assert_financial_event_input(p_amount, statement_timestamp(), p_idempotency_key);
  SELECT * INTO original
  FROM public.customer_payment_allocations AS allocation
  WHERE allocation.id = p_allocation_entry_id
    AND allocation.store_id = p_store_id
    AND allocation.entry_type = 'allocation';
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'allocation_entry_id must identify an original allocation in this store';
  END IF;

  request_data := jsonb_build_object('allocation_entry_id', p_allocation_entry_id, 'amount', p_amount);
  planned_result := jsonb_build_object('allocation_reversal_id', reversal_id);
  SELECT claim.result_payload, claim.is_duplicate
    INTO response, is_duplicate
  FROM public.claim_financial_operation(p_store_id, normalized_key, 'reverse_allocation', request_data, planned_result, actor_id) AS claim;
  IF is_duplicate THEN
    RETURN response || jsonb_build_object('duplicate', true);
  END IF;

  INSERT INTO public.customer_payment_allocations
    (id, store_id, customer_id, payment_entry_id, financial_obligation_id,
     entry_type, amount, created_by, reverses_allocation_id)
  VALUES
    (reversal_id, original.store_id, original.customer_id, original.payment_entry_id,
     original.financial_obligation_id, 'reversal', p_amount, actor_id, original.id);

  RETURN response || jsonb_build_object('duplicate', false);
END;
$function$;

REVOKE ALL ON FUNCTION public.reverse_customer_payment_allocation(uuid, uuid, numeric, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reverse_customer_payment_allocation(uuid, uuid, numeric, text)
  TO authenticated;

-- Reverse a real receipt and, when necessary, reverse its allocations in the
-- same transaction. Any failure rolls all compensating events/counters back.
CREATE OR REPLACE FUNCTION public.reverse_customer_payment_receipt(
  p_store_id uuid,
  p_payment_entry_id uuid,
  p_amount numeric,
  p_effective_at timestamptz,
  p_idempotency_key text,
  p_allocation_reversals jsonb DEFAULT '[]'::jsonb,
  p_reference text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  actor_id uuid;
  normalized_key text;
  normalized_reference text := NULLIF(btrim(p_reference), '');
  original public.customer_payment_entries%ROWTYPE;
  allocation_reversals jsonb;
  reversal_plan jsonb;
  request_data jsonb;
  planned_result jsonb;
  response jsonb;
  is_duplicate boolean;
  expected_count integer;
  valid_count integer;
  payment_reversal_id uuid := gen_random_uuid();
  item record;
BEGIN
  actor_id := public.assert_financial_store_owner(p_store_id);
  normalized_key := public.assert_financial_event_input(p_amount, p_effective_at, p_idempotency_key);
  allocation_reversals := public.normalize_financial_allocation_reversals(p_allocation_reversals);

  SELECT * INTO original
  FROM public.customer_payment_entries AS payment
  WHERE payment.id = p_payment_entry_id
    AND payment.store_id = p_store_id
    AND payment.entry_type = 'receipt';
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'payment_entry_id must identify an original receipt in this store';
  END IF;

  SELECT count(*) INTO expected_count
  FROM jsonb_to_recordset(allocation_reversals) AS item(allocation_id uuid, amount numeric);
  SELECT count(*) INTO valid_count
  FROM jsonb_to_recordset(allocation_reversals) AS requested(allocation_id uuid, amount numeric)
  JOIN public.customer_payment_allocations AS allocation
    ON allocation.id = requested.allocation_id
   AND allocation.store_id = p_store_id
   AND allocation.customer_id = original.customer_id
   AND allocation.payment_entry_id = p_payment_entry_id
   AND allocation.entry_type = 'allocation';
  IF valid_count <> expected_count THEN
    RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'each allocation reversal must reference an original allocation of this receipt';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', gen_random_uuid(),
        'allocation_id', allocation.id,
        'obligation_id', allocation.financial_obligation_id,
        'amount', requested.amount
      ) ORDER BY allocation.financial_obligation_id, allocation.id
    ),
    '[]'::jsonb
  ) INTO reversal_plan
  FROM jsonb_to_recordset(allocation_reversals) AS requested(allocation_id uuid, amount numeric)
  JOIN public.customer_payment_allocations AS allocation
    ON allocation.id = requested.allocation_id
   AND allocation.store_id = p_store_id
   AND allocation.customer_id = original.customer_id
   AND allocation.payment_entry_id = p_payment_entry_id
   AND allocation.entry_type = 'allocation';

  request_data := jsonb_build_object(
    'payment_entry_id', p_payment_entry_id,
    'customer_id', original.customer_id,
    'amount', p_amount,
    'effective_at', p_effective_at,
    'reference', normalized_reference,
    'allocation_reversals', allocation_reversals
  );
  SELECT COALESCE(jsonb_agg(value->'id' ORDER BY ordinal), '[]'::jsonb)
    INTO planned_result
  FROM jsonb_array_elements(reversal_plan) WITH ORDINALITY AS plan(value, ordinal);
  planned_result := jsonb_build_object(
    'payment_reversal_id', payment_reversal_id,
    'allocation_reversal_ids', planned_result
  );

  SELECT claim.result_payload, claim.is_duplicate
    INTO response, is_duplicate
  FROM public.claim_financial_operation(p_store_id, normalized_key, 'reverse_receipt', request_data, planned_result, actor_id) AS claim;
  IF is_duplicate THEN
    RETURN response || jsonb_build_object('duplicate', true);
  END IF;

  FOR item IN
    SELECT (plan.value->>'id')::uuid AS reversal_id,
           (plan.value->>'allocation_id')::uuid AS allocation_id,
           (plan.value->>'obligation_id')::uuid AS obligation_id,
           (plan.value->>'amount')::numeric AS amount
    FROM jsonb_array_elements(reversal_plan) AS plan(value)
    ORDER BY (plan.value->>'obligation_id')::uuid, (plan.value->>'allocation_id')::uuid
  LOOP
    INSERT INTO public.customer_payment_allocations
      (id, store_id, customer_id, payment_entry_id, financial_obligation_id,
       entry_type, amount, created_by, reverses_allocation_id)
    VALUES
      (item.reversal_id, p_store_id, original.customer_id, p_payment_entry_id,
       item.obligation_id, 'reversal', item.amount, actor_id, item.allocation_id);
  END LOOP;

  INSERT INTO public.customer_payment_entries
    (id, store_id, customer_id, entry_type, amount, effective_at, recorded_by,
     payment_method, reference, idempotency_key, reverses_entry_id)
  VALUES
    (payment_reversal_id, p_store_id, original.customer_id, 'reversal', p_amount,
     p_effective_at, actor_id, original.payment_method, normalized_reference,
     normalized_key, p_payment_entry_id);

  RETURN response || jsonb_build_object('duplicate', false);
END;
$function$;

REVOKE ALL ON FUNCTION public.reverse_customer_payment_receipt(uuid, uuid, numeric, timestamptz, text, jsonb, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reverse_customer_payment_receipt(uuid, uuid, numeric, timestamptz, text, jsonb, text)
  TO authenticated;

COMMIT;
