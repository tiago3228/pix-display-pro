import type { StoreModule } from "./store-niche.ts";

export const CLOTHING_MODULE_CATEGORIES: Partial<Record<StoreModule, string[]>> = {
  roupas: [
    "Blusas",
    "Camisas",
    "Calças",
    "Vestidos",
    "Shorts",
    "Saias",
    "Vestido longo",
    "Vestido curto",
    "Conjuntos",
    "Moda Praia",
    "Íntimos",
    "Pijamas",
    "Jaquetas e Casacos",
    "Acessórios",
    "Óculos",
    "Bolsas",
    "Sapatos",
  ],
  roupas_esportivas: [
    "Camisetas",
    "Camisas",
    "Uniformes",
    "Calças",
    "Shorts",
    "Vestido longo",
    "Vestido curto",
    "Jaquetas",
    "Conjuntos",
    "Futebol",
    "Basquete",
    "Vôlei",
    "Corrida",
    "Clubes",
    "Seleções",
    "Retrô",
    "Acessórios",
    "Óculos",
    "Bolsas",
    "Sapatos",
  ],
  roupas_treino: [
    "Camisetas",
    "Dry Fit",
    "Regatas",
    "Tops",
    "Leggings",
    "Calças",
    "Shorts",
    "Vestido longo",
    "Vestido curto",
    "Conjuntos",
    "Jaquetas",
    "Fitness",
    "Corrida",
    "Acessórios",
    "Óculos",
    "Bolsas",
    "Sapatos",
  ],
};

export function getDefaultClothingCategories(module: string): string[] {
  return [...(CLOTHING_MODULE_CATEGORIES[module as StoreModule] ?? [])];
}

export function getMissingClothingCategories(
  module: string,
  existingNames: readonly string[],
): string[] {
  const knownNames = new Set(existingNames.map((name) => name.trim().toLocaleLowerCase("pt-BR")));
  return getDefaultClothingCategories(module).filter(
    (name) => !knownNames.has(name.trim().toLocaleLowerCase("pt-BR")),
  );
}
