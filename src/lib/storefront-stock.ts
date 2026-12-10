export type StorefrontStockStatus =
  "unavailable" | "sold_out" | "sold_out_with_order" | "last" | "ok";

export type StorefrontStockProduct = {
  stock: number;
  track_stock: boolean;
  is_available: boolean;
  manual_sold_out?: boolean;
  has_variants: boolean;
  order_enabled?: boolean;
  variants?: readonly { stock: number; is_available?: boolean | null }[];
};

function nonNegativeStock(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

/** Retorna o estoque vendável; Infinity representa estoque não controlado. */
export function stockOfProduct(product: StorefrontStockProduct): number {
  if (product.manual_sold_out) return 0;
  if (!product.is_available) return 0;

  if (product.has_variants) {
    const availableVariants = (product.variants ?? []).filter(
      (variant) => variant.is_available !== false,
    );
    if (!availableVariants.length) return 0;
    if (!product.track_stock) return Number.POSITIVE_INFINITY;
    return availableVariants.reduce((total, variant) => total + nonNegativeStock(variant.stock), 0);
  }

  return product.track_stock ? nonNegativeStock(product.stock) : Number.POSITIVE_INFINITY;
}

export function getStorefrontStockStatus(product: StorefrontStockProduct): StorefrontStockStatus {
  if (product.manual_sold_out) return "sold_out";
  if (!product.is_available) return "unavailable";
  if (product.has_variants && !(product.variants ?? []).some((v) => v.is_available !== false)) {
    return "unavailable";
  }

  const stock = stockOfProduct(product);
  if (stock <= 0) return product.order_enabled ? "sold_out_with_order" : "sold_out";
  if (stock === 1) return "last";
  return "ok";
}
