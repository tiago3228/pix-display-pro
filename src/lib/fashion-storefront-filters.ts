import type { StorefrontProduct } from "./storefront.functions";

export type FashionFilterProduct = Pick<
  StorefrontProduct,
  | "price"
  | "priceVisible"
  | "sportsOfferActive"
  | "sportsOfferPrice"
  | "options"
  | "is_available"
  | "manual_sold_out"
  | "track_stock"
  | "stock"
  | "has_variants"
  | "variants"
>;

export type FashionStorefrontFilterOptions = {
  sizes: string[];
  colors: string[];
  priceRange: { min: number; max: number } | null;
  hasAvailabilityFilter: boolean;
};

export type FashionStorefrontFilterSelection = {
  size?: string | null;
  color?: string | null;
  minPrice?: string;
  maxPrice?: string;
  availability?: "all" | "available" | "unavailable";
};

function normalized(value: string): string {
  return value
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR");
}

function optionKind(name: string): "size" | "color" | null {
  const words = normalized(name)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const hasSize = words.some((word) => ["tamanho", "tamanhos", "size", "sizes"].includes(word));
  const hasColor = words.some((word) =>
    ["cor", "cores", "color", "colors", "colour", "colours"].includes(word),
  );
  if (hasSize === hasColor) return null;
  return hasSize ? "size" : "color";
}

function variantOptionValues(
  product: FashionFilterProduct,
  label: string,
): (string | null)[] {
  const parts = label
    .split(/\s*(?:\/|·|\|)\s*/u)
    .map((part) => part.trim())
    .filter(Boolean);
  const values: (string | null)[] = Array(product.options.length).fill(null);
  const assigned = new Set<number>();

  for (const [partIndex, part] of parts.entries()) {
    const key = normalized(part);
    const matchingOptions = product.options.flatMap((option, index) =>
      option.values.some((value) => normalized(value) === key) ? [index] : [],
    );
    let optionIndex = matchingOptions.length === 1 ? matchingOptions[0] : undefined;

    if (optionIndex === undefined || assigned.has(optionIndex)) {
      const positionalOption = product.options[partIndex];
      const matchesPosition = positionalOption?.values.some(
        (value) => normalized(value) === key,
      );
      if (!matchesPosition || assigned.has(partIndex)) continue;
      optionIndex = partIndex;
    }

    values[optionIndex] = part;
    assigned.add(optionIndex);
  }

  return values;
}

function uniqueOptionValues(products: readonly FashionFilterProduct[], kind: "size" | "color") {
  const values = new Map<string, string>();
  for (const product of products) {
    if (!product.has_variants || !product.variants.length) continue;
    const variantValues = product.variants.map((variant) =>
      variantOptionValues(product, variant.label),
    );
    for (const [index, option] of product.options.entries()) {
      if (optionKind(option.name) !== kind) continue;
      const registeredValues = new Set(
        variantValues.map((parts) => normalized(parts[index] ?? "")).filter(Boolean),
      );
      for (const rawValue of option.values) {
        const value = rawValue.trim();
        const key = normalized(value);
        if (key && registeredValues.has(key) && !values.has(key)) values.set(key, value);
      }
    }
  }
  return [...values.values()].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

function displayPrice(product: FashionFilterProduct): number {
  return product.sportsOfferActive && product.sportsOfferPrice !== null
    ? product.sportsOfferPrice
    : product.price;
}

function matchingVariants(
  product: FashionFilterProduct,
  size: string | null | undefined,
  color: string | null | undefined,
) {
  const selectedOptions = product.options.flatMap((option, index) => {
    const kind = optionKind(option.name);
    const selected = kind === "size" ? size : kind === "color" ? color : null;
    return selected ? [{ index, value: selected }] : [];
  });
  if (!product.has_variants || !product.variants.length) return [];

  return product.variants.filter((variant) => {
    const values = variantOptionValues(product, variant.label);
    return selectedOptions.every(
      ({ index, value }) => normalized(values[index] ?? "") === normalized(value),
    );
  });
}

function isAvailable(
  product: FashionFilterProduct,
  size?: string | null,
  color?: string | null,
): boolean {
  if (product.manual_sold_out) return false;
  if (!product.is_available) return false;
  if (product.has_variants) {
    return matchingVariants(product, size, color).some(
      (variant) => variant.is_available && (!product.track_stock || variant.stock > 0),
    );
  }
  return !product.track_stock || product.stock > 0;
}

function parsePrice(value: string | undefined): number | null {
  if (!value?.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function matchesOption(
  product: FashionFilterProduct,
  kind: "size" | "color",
  selected: string,
): boolean {
  const selectedValue = normalized(selected);
  return product.options.some(
    (option) =>
      optionKind(option.name) === kind &&
      option.values.some((value) => normalized(value) === selectedValue),
  );
}

function matchesVariantFacets(
  product: FashionFilterProduct,
  size: string | null | undefined,
  color: string | null | undefined,
): boolean {
  if (!size && !color) return true;
  return matchingVariants(product, size, color).length > 0;
}

/** Deriva apenas facetas que têm variedade real nos dados públicos da loja. */
export function getFashionStorefrontFilterOptions(
  products: readonly FashionFilterProduct[],
  isPremium: boolean,
): FashionStorefrontFilterOptions {
  const visiblePrices = products
    .filter((product) => !isPremium || product.priceVisible)
    .map(displayPrice)
    .filter((price) => Number.isFinite(price) && price >= 0);
  const distinctPrices = [...new Set(visiblePrices)].sort((a, b) => a - b);
  const availabilityStates = new Set(products.map((product) => isAvailable(product)));

  return {
    sizes: uniqueOptionValues(products, "size"),
    colors: uniqueOptionValues(products, "color"),
    priceRange:
      distinctPrices.length > 1
        ? { min: distinctPrices[0]!, max: distinctPrices[distinctPrices.length - 1]! }
        : null,
    hasAvailabilityFilter: availabilityStates.size > 1,
  };
}

/** Aplica somente facetas selecionadas e não consulta nem altera dados da loja. */
export function filterFashionStorefrontProducts<T extends FashionFilterProduct>(
  products: readonly T[],
  filters: FashionStorefrontFilterSelection,
  isPremium: boolean,
): T[] {
  const minPrice = parsePrice(filters.minPrice);
  const maxPrice = parsePrice(filters.maxPrice);
  const availability = filters.availability ?? "all";

  if (
    !filters.size &&
    !filters.color &&
    minPrice === null &&
    maxPrice === null &&
    availability === "all"
  ) {
    return [...products];
  }

  return products.filter((product) => {
    if (filters.size && !matchesOption(product, "size", filters.size)) return false;
    if (filters.color && !matchesOption(product, "color", filters.color)) return false;
    if (!matchesVariantFacets(product, filters.size, filters.color)) return false;
    if (
      availability !== "all" &&
      isAvailable(product, filters.size, filters.color) !== (availability === "available")
    ) {
      return false;
    }

    // Produtos Premium com preço oculto permanecem no catálogo sem revelar ou inferir seu valor.
    if (!isPremium || product.priceVisible) {
      const price = displayPrice(product);
      if (minPrice !== null && price < minPrice) return false;
      if (maxPrice !== null && price > maxPrice) return false;
    }
    return true;
  });
}
