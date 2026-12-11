import { getStorefrontStockStatus } from "./storefront-stock.ts";

export type ProductStockFilter = "all" | "available" | "unavailable" | "sold_out";

type ProductWithStock = {
  stock: number;
  track_stock: boolean;
  is_available: boolean;
  manual_sold_out?: boolean;
  has_variants: boolean;
  order_enabled?: boolean;
  product_variants: readonly { stock: number; is_available?: boolean | null }[];
};

function statusOf(product: ProductWithStock) {
  const { product_variants: variants, ...stockProduct } = product;
  return getStorefrontStockStatus({
    ...stockProduct,
    variants,
  });
}

export function filterAndSortProductsByStock<T extends ProductWithStock>(
  products: readonly T[],
  filter: ProductStockFilter,
): T[] {
  return products
    .map((product, index) => ({ product, index, status: statusOf(product) }))
    .filter(({ status }) => {
      if (filter === "available") return status === "ok" || status === "last";
      if (filter === "unavailable") return status === "unavailable";
      if (filter === "sold_out") return status === "sold_out" || status === "sold_out_with_order";
      return true;
    })
    .sort((left, right) => {
      const leftHasStock = left.status === "ok" || left.status === "last";
      const rightHasStock = right.status === "ok" || right.status === "last";
      return Number(rightHasStock) - Number(leftHasStock) || left.index - right.index;
    })
    .map(({ product }) => product);
}
