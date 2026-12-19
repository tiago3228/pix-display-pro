export type ExpenseAmountInput = {
  quantity?: number | null;
  unitAmount?: number | null;
  totalAmount?: number | null;
};

export type NormalizedExpenseAmounts = {
  quantity: number;
  unitAmount: number;
  totalAmount: number;
};

export type ExpenseAmountMode = "unit" | "total";

const MAX_QUANTITY = 10_000;
const MAX_UNIT_CENTS = 999_999_999_999;
const MAX_TOTAL_CENTS = 9_999_999_999_990_000;

function toCents(value: number, field: string, maxCents: number) {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${field} deve ser maior que zero.`);
  }

  const cents = Math.round(value * 100 + Number.EPSILON);
  if (!Number.isSafeInteger(cents) || cents <= 0 || cents > maxCents) {
    throw new Error(`${field} está fora do limite permitido.`);
  }
  return cents;
}

/**
 * Normaliza valores em centavos. Se os dois forem enviados, o total é autoritativo;
 * o valor unitário é então derivado e arredondado para centavos.
 */
export function normalizeExpenseAmounts(input: ExpenseAmountInput): NormalizedExpenseAmounts {
  const quantity = input.quantity == null ? 1 : input.quantity;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    throw new Error("A quantidade deve ser um número inteiro entre 1 e 10.000.");
  }

  const hasTotal = input.totalAmount != null;
  const hasUnit = input.unitAmount != null;
  if (!hasTotal && !hasUnit) {
    throw new Error("Informe o valor por peça ou o valor total da compra.");
  }

  if (hasTotal) {
    const totalCents = toCents(input.totalAmount!, "O valor total", MAX_TOTAL_CENTS);
    const unitCents = Math.round(totalCents / quantity);
    return {
      quantity,
      unitAmount: unitCents / 100,
      totalAmount: totalCents / 100,
    };
  }

  const unitCents = toCents(input.unitAmount!, "O valor por peça", MAX_UNIT_CENTS);
  const totalCents = unitCents * quantity;
  if (!Number.isSafeInteger(totalCents) || totalCents > MAX_TOTAL_CENTS) {
    throw new Error("O valor total calculado está fora do limite permitido.");
  }

  return {
    quantity,
    unitAmount: unitCents / 100,
    totalAmount: totalCents / 100,
  };
}

/** Aceita formatos brasileiros como 123,45 e 1.234,56, além de 123.45. */
export function parseBrazilianMoney(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed || !/^[\d.,]+$/.test(trimmed)) return null;

  const normalized = trimmed.includes(",") ? trimmed.replace(/\./g, "").replace(",", ".") : trimmed;
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;

  const amount = Number(normalized);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

export function todayInSaoPaulo(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
