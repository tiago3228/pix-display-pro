ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS stock_low_threshold integer NOT NULL DEFAULT 5;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.stores'::regclass
      AND conname = 'stores_stock_low_threshold_range_check'
  ) THEN
    ALTER TABLE public.stores
      ADD CONSTRAINT stores_stock_low_threshold_range_check
      CHECK (stock_low_threshold BETWEEN 1 AND 10000);
  END IF;
END;
$$;
