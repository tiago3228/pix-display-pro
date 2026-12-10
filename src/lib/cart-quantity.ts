export function capCartQuantity(
  quantity: number,
  maxQuantity: number | null | undefined,
): number {
  const normalizedQuantity = Number.isFinite(quantity) ? Math.max(0, Math.floor(quantity)) : 0;
  if (maxQuantity == null || !Number.isFinite(maxQuantity)) return normalizedQuantity;

  const normalizedMaximum = Math.max(0, Math.floor(maxQuantity));
  return Math.min(normalizedQuantity, normalizedMaximum);
}

export function mergeCartQuantity(
  currentQuantity: number,
  addedQuantity: number,
  maxQuantity: number | null | undefined,
): number {
  return capCartQuantity(currentQuantity + addedQuantity, maxQuantity);
}

export function reconcileCartStockLimits<
  T extends { key: string; quantity: number; maxQuantity?: number | null },
>(items: readonly T[], stockLimits: ReadonlyMap<string, number | null>): T[] {
  return items
    .map((item) => {
      if (!stockLimits.has(item.key)) return item;
      const maxQuantity = stockLimits.get(item.key) ?? null;
      const quantity = capCartQuantity(item.quantity, maxQuantity);
      if ((item.maxQuantity ?? null) === maxQuantity && item.quantity === quantity) return item;
      return { ...item, maxQuantity, quantity } as T;
    })
    .filter((item) => item.quantity > 0);
}
