import { getStorefrontStockStatus } from "./storefront-stock.ts";

export type InventoryVariant = {
  id: string;
  label: string;
  sku: string | null;
  stock: number;
  is_available: boolean | null;
};

export type InventoryOption = {
  name: string;
  product_option_values: { value: string }[];
};

export type InventoryProduct = {
  id: string;
  name: string;
  description?: string;
  module: string;
  sku: string | null;
  price: number;
  stock: number;
  track_stock: boolean;
  is_available: boolean;
  is_hidden: boolean;
  manual_sold_out: boolean;
  has_variants: boolean;
  image_url: string | null;
  product_variants: InventoryVariant[];
  product_options: InventoryOption[];
};

export type InventoryFilter = "all" | "available" | "low_stock" | "out_of_stock" | "unavailable";

export function totalInventoryUnits(
  product: Pick<InventoryProduct, "has_variants" | "stock" | "product_variants">,
) {
  if (product.has_variants) {
    return product.product_variants.reduce(
      (total, variant) => total + (Number.isFinite(variant.stock) ? Math.max(0, variant.stock) : 0),
      0,
    );
  }
  return Number.isFinite(product.stock) ? Math.max(0, product.stock) : 0;
}

export function inventorySaleStatus(
  product: Pick<
    InventoryProduct,
    | "is_available"
    | "is_hidden"
    | "manual_sold_out"
    | "track_stock"
    | "has_variants"
    | "stock"
    | "product_variants"
  >,
) {
  if (product.is_hidden || product.manual_sold_out) return "unavailable" as const;
  const status = getStorefrontStockStatus({
    ...product,
    variants: product.product_variants,
  });
  return status === "ok" || status === "last" ? ("available" as const) : ("unavailable" as const);
}

function normalizeSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR");
}

export function matchesInventorySearch(product: InventoryProduct, search: string) {
  const query = normalizeSearch(search.trim());
  if (!query) return true;
  const searchable = [
    product.name,
    product.sku ?? "",
    product.module,
    ...product.product_variants.flatMap((variant) => [variant.label, variant.sku ?? ""]),
    ...product.product_options.flatMap((option) => [
      option.name,
      ...option.product_option_values.map((value) => value.value),
    ]),
  ]
    .map(normalizeSearch)
    .join(" ");
  return searchable.includes(query);
}

export function filterInventoryProducts(
  products: readonly InventoryProduct[],
  filter: InventoryFilter,
  lowStockThreshold = 5,
) {
  if (filter === "all") return [...products];
  return products.filter((product) => {
    const units = totalInventoryUnits(product);
    if (filter === "available") return inventorySaleStatus(product) === "available";
    if (filter === "low_stock") {
      return product.track_stock && units > 0 && units <= lowStockThreshold;
    }
    if (filter === "out_of_stock") return product.track_stock && units === 0;
    return inventorySaleStatus(product) === "unavailable";
  });
}

export function searchAndFilterInventory(
  products: readonly InventoryProduct[],
  search: string,
  filter: InventoryFilter,
  lowStockThreshold = 5,
) {
  return filterInventoryProducts(products, filter, lowStockThreshold).filter((product) =>
    matchesInventorySearch(product, search),
  );
}
