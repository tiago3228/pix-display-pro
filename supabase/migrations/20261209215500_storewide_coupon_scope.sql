-- Adds opt-in store-wide coupon behavior without changing legacy coupon eligibility.
-- Existing coupons and products keep their current selective behavior through FALSE defaults.
ALTER TABLE public.store_coupons
  ADD COLUMN IF NOT EXISTS applies_to_all_products boolean NOT NULL DEFAULT false;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS exclude_from_storewide_coupons boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.store_coupons.applies_to_all_products IS
  'When true, the coupon applies to all store products except products explicitly excluded from store-wide coupons.';

COMMENT ON COLUMN public.products.exclude_from_storewide_coupons IS
  'Excludes this product from store-wide coupons; does not affect selective legacy coupon eligibility.';
