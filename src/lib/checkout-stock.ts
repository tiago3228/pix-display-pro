export type CheckoutStockLine = {
  productId: string;
  productName: string;
  trackStock: boolean;
  hasVariants: boolean;
  productStock: number;
  variantId: string | null;
  variantStock: number | null;
  quantity: number;
};

export type CheckoutStockAdjustment = {
  table: "products" | "product_variants";
  id: string;
  quantity: number;
};

export function buildCheckoutStockAdjustments(
  lines: readonly CheckoutStockLine[],
): CheckoutStockAdjustment[] {
  const stockByRow = new Map<
    string,
    CheckoutStockAdjustment & { available: number; productName: string }
  >();

  for (const line of lines) {
    if (!line.trackStock) continue;
    if (line.hasVariants && !line.variantId) {
      throw new Error(`Selecione uma variação para "${line.productName}".`);
    }

    const table = line.variantId ? "product_variants" : "products";
    const id = line.variantId ?? line.productId;
    const key = `${table}:${id}`;
    const previous = stockByRow.get(key);
    const available = Math.max(
      0,
      Number(line.variantId ? (line.variantStock ?? 0) : line.productStock),
    );
    const quantity = (previous?.quantity ?? 0) + line.quantity;

    if (available < quantity) {
      throw new Error(`Estoque insuficiente para "${line.productName}".`);
    }

    stockByRow.set(key, { table, id, quantity, available, productName: line.productName });
  }

  return [...stockByRow.values()].map(({ table, id, quantity }) => ({ table, id, quantity }));
}
