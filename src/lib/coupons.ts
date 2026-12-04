export const COUPON_DISCOUNT_PRESETS = [
  10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95,
] as const;

export function normalizeCouponCode(value: string) {
  return value
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
}

export function isValidCouponCode(value: string) {
  return /^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(value);
}

export function hasCouponPremiumAccess(
  plan: string | null | undefined,
  proTrialEndsAt?: string | null,
  now = Date.now(),
) {
  return (
    plan === "pro" ||
    Boolean(
      proTrialEndsAt &&
      Number.isFinite(Date.parse(proTrialEndsAt)) &&
      Date.parse(proTrialEndsAt) > now,
    )
  );
}

export function applyCouponToUnitPrice(unitPrice: number, percent: number) {
  if (!Number.isFinite(unitPrice) || !Number.isFinite(percent) || unitPrice <= 0 || percent <= 0)
    return 0;
  const unitCents = Math.max(0, Math.round(unitPrice * 100));
  return Math.round((unitCents * (100 - percent)) / 100) / 100;
}

export function calculateCouponLineDiscount(unitPrice: number, quantity: number, percent: number) {
  if (
    !Number.isFinite(unitPrice) ||
    !Number.isFinite(quantity) ||
    !Number.isFinite(percent) ||
    unitPrice <= 0 ||
    quantity <= 0 ||
    percent <= 0
  )
    return 0;
  const baseCents = Math.max(0, Math.round(unitPrice * 100));
  const discountedCents = Math.round((baseCents * (100 - percent)) / 100);
  return ((baseCents - discountedCents) * Math.floor(quantity)) / 100;
}

export function applyGenericOfferToVariantPrice(
  variantBasePrice: number,
  regularProductPrice: number | null | undefined,
  currentProductPrice: number,
) {
  if (
    !Number.isFinite(variantBasePrice) ||
    !Number.isFinite(regularProductPrice) ||
    !Number.isFinite(currentProductPrice) ||
    !regularProductPrice ||
    regularProductPrice <= currentProductPrice
  ) {
    return variantBasePrice;
  }
  const ratio = currentProductPrice / regularProductPrice;
  return Math.round(variantBasePrice * ratio * 100) / 100;
}
