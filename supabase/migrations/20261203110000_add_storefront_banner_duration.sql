-- Per-banner carousel timing. Existing banners retain the former 5-second behavior.
ALTER TABLE public.storefront_banners
  ADD COLUMN IF NOT EXISTS duration_seconds integer NOT NULL DEFAULT 5;

ALTER TABLE public.storefront_banners
  DROP CONSTRAINT IF EXISTS storefront_banners_duration_seconds_check;

ALTER TABLE public.storefront_banners
  ADD CONSTRAINT storefront_banners_duration_seconds_check
  CHECK (duration_seconds BETWEEN 2 AND 60);
