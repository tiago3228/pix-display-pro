CREATE TABLE IF NOT EXISTS public.store_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  item_name text,
  quantity integer NOT NULL DEFAULT 1,
  color text,
  size text,
  unit_amount numeric(12, 2) NOT NULL CHECK (unit_amount >= 0),
  total_amount numeric(18, 2) NOT NULL CHECK (total_amount > 0),
  purchased_at timestamptz NOT NULL DEFAULT now(),
  note text,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_expenses_quantity_positive CHECK (quantity BETWEEN 1 AND 10000),
  CONSTRAINT store_expenses_item_name_length CHECK (item_name IS NULL OR char_length(item_name) <= 160),
  CONSTRAINT store_expenses_color_length CHECK (color IS NULL OR char_length(color) <= 100),
  CONSTRAINT store_expenses_size_length CHECK (size IS NULL OR char_length(size) <= 100),
  CONSTRAINT store_expenses_note_length CHECK (note IS NULL OR char_length(note) <= 1000)
);

CREATE INDEX IF NOT EXISTS store_expenses_store_purchased_at_idx
  ON public.store_expenses (store_id, purchased_at DESC);

ALTER TABLE public.store_expenses ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.store_expenses FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.store_expenses TO authenticated;
GRANT ALL ON TABLE public.store_expenses TO service_role;

DROP POLICY IF EXISTS store_expenses_select_owner ON public.store_expenses;
CREATE POLICY store_expenses_select_owner
  ON public.store_expenses
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.stores AS s
      WHERE s.id = store_expenses.store_id
        AND s.owner_id = auth.uid()
    )
  );

-- All writes go through authenticated server functions after owner and PRO checks.
-- Remove any prior permissive insert policy if this review migration is rerun.
DROP POLICY IF EXISTS store_expenses_insert_owner ON public.store_expenses;
