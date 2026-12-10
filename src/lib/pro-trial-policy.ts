export const PRO_ACCOUNT_TRIAL_DAYS = 30;
export const DEFAULT_PROMO_PRO_PRICE = 19.9;
export const PRO_RECURRING_CONSENT_VERSION = "pro-trial-card-2026-12";

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

function toValidDate(value: string | Date): Date | null {
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function getAccountTrialEnd(createdAt: string | Date): string | null {
  const createdAtDate = toValidDate(createdAt);
  if (!createdAtDate) return null;

  return new Date(
    createdAtDate.getTime() + PRO_ACCOUNT_TRIAL_DAYS * MILLISECONDS_PER_DAY,
  ).toISOString();
}

export function getRemainingTrialDays(
  trialEndsAt: string | Date | null,
  now: Date = new Date(),
): number {
  if (trialEndsAt === null) return 0;

  const endDate = toValidDate(trialEndsAt);
  const currentDate = toValidDate(now);
  if (!endDate || !currentDate) return 0;

  const remainingMilliseconds = endDate.getTime() - currentDate.getTime();
  if (remainingMilliseconds <= 0) return 0;

  return Math.ceil(remainingMilliseconds / MILLISECONDS_PER_DAY);
}

export function getAccountLockedProPrice(
  createdAt: string | Date,
  pricing: {
    basePrice: number;
    price: number;
    promoPrice: number | null;
    promoActive: boolean;
    promoStartsAt: string | null;
    promoEndsAt: string | null;
  },
): number {
  const accountCreatedAt = toValidDate(createdAt);
  if (!accountCreatedAt) return pricing.basePrice;

  const hasExplicitWindow =
    pricing.promoStartsAt !== null || pricing.promoEndsAt !== null;

  if (hasExplicitWindow) {
    if (pricing.promoStartsAt === null || pricing.promoEndsAt === null) {
      return pricing.basePrice;
    }

    const promoStartsAt = toValidDate(pricing.promoStartsAt);
    const promoEndsAt = toValidDate(pricing.promoEndsAt);
    if (!promoStartsAt || !promoEndsAt) return pricing.basePrice;

    const createdAtTime = accountCreatedAt.getTime();
    if (
      createdAtTime >= promoStartsAt.getTime() &&
      createdAtTime <= promoEndsAt.getTime()
    ) {
      return DEFAULT_PROMO_PRO_PRICE;
    }

    return pricing.basePrice;
  }

  if (pricing.promoActive && pricing.promoPrice === DEFAULT_PROMO_PRO_PRICE) {
    return DEFAULT_PROMO_PRO_PRICE;
  }

  return pricing.basePrice;
}
