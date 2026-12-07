/** Returns "ou até 3x R$ 100,00" when a product allows more than one installment. */
export function installmentLabel(
  price: number,
  maxInstallments: number | null | undefined,
): string | null {
  const n = Math.floor(Number(maxInstallments ?? 1));
  if (!Number.isFinite(price) || price <= 0 || n < 2) return null;
  const each = Math.round((price / n) * 100) / 100;
  return `ou até ${n}x ${each.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`;
}
