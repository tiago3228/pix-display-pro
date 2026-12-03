-- Persist store-specific size, color, and collection suggestions for the
-- Premium clothing catalog. Existing products and defaults are unchanged.
BEGIN;

ALTER TABLE public.clothing_store_settings
  ADD COLUMN IF NOT EXISTS custom_sizes text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS custom_colors text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS custom_collections text[] NOT NULL DEFAULT '{}'::text[];

CREATE OR REPLACE FUNCTION public.add_clothing_catalog_option(
  p_store_id uuid,
  p_option_type text,
  p_value text
)
RETURNS TABLE(option_values text[], was_added boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  normalized_value text := btrim(p_value);
  current_values text[];
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.stores AS store
    WHERE store.id = p_store_id AND store.owner_id = auth.uid()
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'the authenticated user is not the owner of this store';
  END IF;

  IF p_option_type IS NULL OR p_option_type NOT IN ('size', 'color', 'collection') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'option type must be size, color, or collection';
  END IF;
  IF normalized_value IS NULL OR normalized_value = '' OR char_length(normalized_value) > 80 THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'option value must contain 1 to 80 characters';
  END IF;

  INSERT INTO public.clothing_store_settings (store_id)
  VALUES (p_store_id)
  ON CONFLICT (store_id) DO NOTHING;

  PERFORM 1
  FROM public.clothing_store_settings AS settings
  WHERE settings.store_id = p_store_id
  FOR UPDATE;

  IF p_option_type = 'size' THEN
    SELECT settings.custom_sizes INTO current_values
    FROM public.clothing_store_settings AS settings
    WHERE settings.store_id = p_store_id;
    IF EXISTS (SELECT 1 FROM unnest(current_values) AS item(value) WHERE lower(btrim(item.value)) = lower(normalized_value)) THEN
      RETURN QUERY SELECT current_values, false;
      RETURN;
    END IF;
    UPDATE public.clothing_store_settings AS settings
       SET custom_sizes = array_append(settings.custom_sizes, normalized_value), updated_at = now()
     WHERE settings.store_id = p_store_id
     RETURNING settings.custom_sizes INTO current_values;
  ELSIF p_option_type = 'color' THEN
    SELECT settings.custom_colors INTO current_values
    FROM public.clothing_store_settings AS settings
    WHERE settings.store_id = p_store_id;
    IF EXISTS (SELECT 1 FROM unnest(current_values) AS item(value) WHERE lower(btrim(item.value)) = lower(normalized_value)) THEN
      RETURN QUERY SELECT current_values, false;
      RETURN;
    END IF;
    UPDATE public.clothing_store_settings AS settings
       SET custom_colors = array_append(settings.custom_colors, normalized_value), updated_at = now()
     WHERE settings.store_id = p_store_id
     RETURNING settings.custom_colors INTO current_values;
  ELSE
    SELECT settings.custom_collections INTO current_values
    FROM public.clothing_store_settings AS settings
    WHERE settings.store_id = p_store_id;
    IF EXISTS (SELECT 1 FROM unnest(current_values) AS item(value) WHERE lower(btrim(item.value)) = lower(normalized_value)) THEN
      RETURN QUERY SELECT current_values, false;
      RETURN;
    END IF;
    UPDATE public.clothing_store_settings AS settings
       SET custom_collections = array_append(settings.custom_collections, normalized_value), updated_at = now()
     WHERE settings.store_id = p_store_id
     RETURNING settings.custom_collections INTO current_values;
  END IF;

  RETURN QUERY SELECT current_values, true;
END;
$function$;

REVOKE ALL ON FUNCTION public.add_clothing_catalog_option(uuid, text, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.add_clothing_catalog_option(uuid, text, text)
  TO authenticated;

COMMIT;
