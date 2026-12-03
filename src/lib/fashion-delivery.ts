import { isFashionStoreCategory, isPizzeriaStoreCategory } from "./store-niche.ts";

const PRODUCT_DELIVERY_MODULES = new Set([
  "marmitaria",
  "roupas",
  "roupas_esportivas",
  "roupas_treino",
]);

export function canOwnerEnableProductDelivery(module: string | null | undefined): boolean {
  return PRODUCT_DELIVERY_MODULES.has(module ?? "");
}

export function canDeliverEveryItem(items: readonly { deliveryEnabled: boolean }[]): boolean {
  return items.length > 0 && items.every((item) => item.deliveryEnabled);
}

export function canUseManualPremiumDelivery(
  hasPremiumAccess: boolean,
  category: string | null | undefined,
): boolean {
  const normalizedCategory = (category ?? "").trim().toLocaleLowerCase("pt-BR");
  return (
    hasPremiumAccess &&
    !isFashionStoreCategory(category) &&
    !isPizzeriaStoreCategory(category) &&
    !normalizedCategory.includes("marmit")
  );
}
