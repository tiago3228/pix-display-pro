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
