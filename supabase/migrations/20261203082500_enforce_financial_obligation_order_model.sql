-- Install the Stage 1A order-model guard on databases where
-- financial_obligations already exists (the original create-table migration
-- must not be replayed). Apply as one transaction.
BEGIN;

-- Wait for in-flight writes, then keep new writes out until validation,
-- backfill, and trigger installation are complete.
LOCK TABLE public.financial_obligations IN SHARE ROW EXCLUSIVE MODE;

-- Never choose a model silently if legacy rows already mix both modalities.
DO $check_existing_models$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.financial_obligations
    GROUP BY store_id, order_id
    HAVING bool_or(installment_id IS NULL)
       AND bool_or(installment_id IS NOT NULL)
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'cannot install financial obligation model guard: existing orders mix cash and installment obligations';
  END IF;
END;
$check_existing_models$;

CREATE TABLE IF NOT EXISTS public.financial_obligation_order_models (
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

DO $check_existing_discriminators$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.financial_obligation_order_models AS model
    JOIN (
      SELECT store_id, order_id,
             CASE WHEN bool_or(installment_id IS NULL) THEN 'cash' ELSE 'installment' END AS expected_model
      FROM public.financial_obligations
      GROUP BY store_id, order_id
    ) AS expected USING (store_id, order_id)
    WHERE model.model <> expected.expected_model
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'cannot install financial obligation model guard: an existing order discriminator conflicts with its obligations';
  END IF;
END;
$check_existing_discriminators$;

ALTER TABLE public.financial_obligation_order_models ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.financial_obligation_order_models
  FROM PUBLIC, anon, authenticated, service_role;

-- Seed one discriminator for every order with existing obligations. The
-- validation above guarantees exactly one model per order.
INSERT INTO public.financial_obligation_order_models (store_id, order_id, model)
SELECT
  store_id,
  order_id,
  CASE
    WHEN bool_or(installment_id IS NULL) THEN 'cash'
    ELSE 'installment'
  END
FROM public.financial_obligations
GROUP BY store_id, order_id
ON CONFLICT (store_id, order_id) DO NOTHING;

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

DROP TRIGGER IF EXISTS financial_obligations_enforce_order_model
  ON public.financial_obligations;

CREATE TRIGGER financial_obligations_enforce_order_model
  BEFORE INSERT OR UPDATE OF store_id, order_id, installment_id
  ON public.financial_obligations
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_financial_obligation_order_model();

COMMIT;
