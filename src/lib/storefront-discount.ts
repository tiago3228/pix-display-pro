import type { StorefrontProduct } from "./storefront.functions";
import { isJewelryOfferCurrent } from "./jewelry.ts";

export type StorefrontDiscountProduct = Pick<
  StorefrontProduct,
  | "module"
  | "price"
  | "originalPrice"
  | "sportsOfferActive"
  | "sportsOriginalPrice"
  | "sportsOfferPrice"
  | "jewelryOfferActive"
  | "jewelryOriginalPrice"
  | "jewelryOfferPrice"
  | "jewelryOfferExpiresAt"
>;

export type StorefrontDiscount = {
  originalPrice: number;
  salePrice: number;
  percentOff: number;
};

export function filterStorefrontProductsOnOffer<
  T extends StorefrontDiscountProduct & { priceVisible: boolean },
>(
  products: T[],
  onlyOffers: boolean,
  today?: string,
): T[] {
  if (!onlyOffers) return products;
  return products.filter(
    (product) => product.priceVisible && getStorefrontDiscount(product, today) !== null,
  );
}

function createDiscount(
  originalPrice: number | null,
  salePrice: number | null,
): StorefrontDiscount | null {
  if (
    originalPrice === null ||
    salePrice === null ||
    !Number.isFinite(originalPrice) ||
    !Number.isFinite(salePrice) ||
    originalPrice <= 0 ||
    salePrice < 0 ||
    salePrice >= originalPrice
  ) {
    return null;
  }

  return {
    originalPrice,
    salePrice,
    percentOff: Math.round(((originalPrice - salePrice) / originalPrice) * 100),
  };
}

/** Retorna somente descontos reais que correspondem à precedência de preços da vitrine. */
export function getStorefrontDiscount(
  product: StorefrontDiscountProduct,
  today?: string,
): StorefrontDiscount | null {
  if (
    product.module === "joias" &&
    isJewelryOfferCurrent(product.jewelryOfferActive, product.jewelryOfferExpiresAt, today) &&
    product.jewelryOfferPrice !== null
  ) {
    return createDiscount(product.jewelryOriginalPrice ?? product.price, product.jewelryOfferPrice);
  }

  if (product.sportsOfferActive && product.sportsOfferPrice !== null) {
    return createDiscount(product.sportsOriginalPrice ?? product.price, product.sportsOfferPrice);
  }

  return createDiscount(product.originalPrice, product.price);
}
