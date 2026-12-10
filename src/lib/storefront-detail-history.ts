export const STOREFRONT_PRODUCT_DETAIL_HISTORY_KEY = "__vitriniProductDetail";

export type StorefrontProductDetailHistoryEntry = {
  productId: string;
  scrollY: number;
};

type HistoryState = Record<string, unknown>;

function asHistoryState(value: unknown): HistoryState {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as HistoryState) : {};
}

export function readStorefrontProductDetailHistoryEntry(
  state: unknown,
): StorefrontProductDetailHistoryEntry | null {
  const value = asHistoryState(state)[STOREFRONT_PRODUCT_DETAIL_HISTORY_KEY];
  if (!value || typeof value !== "object") return null;
  const entry = value as Partial<StorefrontProductDetailHistoryEntry>;
  if (
    typeof entry.productId !== "string" ||
    !entry.productId ||
    typeof entry.scrollY !== "number" ||
    !Number.isFinite(entry.scrollY)
  ) {
    return null;
  }
  return { productId: entry.productId, scrollY: Math.max(0, entry.scrollY) };
}

export function openStorefrontProductDetailHistory(
  history: History,
  url: string,
  productId: string,
  scrollY: number,
): StorefrontProductDetailHistoryEntry {
  const existingEntry = readStorefrontProductDetailHistoryEntry(history.state);
  const entry = {
    productId,
    scrollY: existingEntry?.scrollY ?? Math.max(0, scrollY),
  };
  const nextState = {
    ...asHistoryState(history.state),
    [STOREFRONT_PRODUCT_DETAIL_HISTORY_KEY]: entry,
  };

  if (existingEntry) history.replaceState(nextState, "", url);
  else history.pushState(nextState, "", url);

  return entry;
}

export function closeStorefrontProductDetailHistory(history: History): boolean {
  if (!readStorefrontProductDetailHistoryEntry(history.state)) return false;
  history.back();
  return true;
}
