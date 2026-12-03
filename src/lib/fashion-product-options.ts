export const FASHION_SIZE_PRESETS = ["P", "M", "G", "GG"] as const;
export const FASHION_SIZE_SUGGESTIONS = [
  "PP",
  "P",
  "M",
  "G",
  "GG",
  "XGG",
  "34",
  "36",
  "38",
  "40",
  "42",
  "44",
  "46",
  "48",
  "50",
  "52",
] as const;
export const FASHION_COLOR_PRESETS = [
  "Preto",
  "Branco",
  "Vermelho",
  "Azul",
  "Amarelo",
  "Rosa",
] as const;
export const FASHION_COLOR_SUGGESTIONS = [
  "Preto",
  "Branco",
  "Cinza",
  "Azul",
  "Azul-marinho",
  "Vermelho",
  "Verde",
  "Amarelo",
  "Laranja",
  "Rosa",
  "Roxo",
  "Marrom",
  "Dourado",
  "Bege",
  "Nude",
  "Off-white",
  "Estampado",
  "Multicolorido",
] as const;
export const FASHION_COLLECTION_SUGGESTIONS = [
  "Nova coleção",
  "Verão",
  "Inverno",
  "Primavera",
  "Outono",
  "Casual",
  "Social",
  "Streetwear",
  "Fitness",
  "Praia",
  "Feminina",
  "Masculina",
  "Infantil",
  "Lançamentos",
  "Básicos",
  "Outlet",
] as const;
export const FASHION_BRAND_SUGGESTIONS = [
  "Nike",
  "adidas",
  "Puma",
  "Vans",
  "New Balance",
  "Under Armour",
  "Fila",
  "Reebok",
  "Hering",
  "Renner",
  "C&A",
  "Sem marca",
] as const;

export function mergeFashionSuggestions(
  defaults: readonly string[],
  customValues: readonly string[] | null | undefined,
): string[] {
  const merged = new Map<string, string>();
  for (const rawValue of [...defaults, ...(customValues ?? [])]) {
    const value = rawValue.trim();
    const normalized = value.toLocaleLowerCase("pt-BR");
    if (value && !merged.has(normalized)) merged.set(normalized, value);
  }
  return [...merged.values()];
}

export type ProductOptionDraft = { name: string; values: string[] };

export function isFashionProductModule(module: string) {
  return ["roupas", "roupas_esportivas", "roupas_treino"].includes(module);
}

export function getDefaultFashionOptionGroups(): ProductOptionDraft[] {
  return [
    { name: "Cor", values: [...FASHION_COLOR_PRESETS] },
    { name: "Tamanho", values: [...FASHION_SIZE_PRESETS] },
  ];
}

export function getFashionEditOptionGroups(
  savedOptions: ProductOptionDraft[] | null | undefined,
): ProductOptionDraft[] {
  if (savedOptions?.length) {
    return savedOptions.map((option) => ({ name: option.name, values: [...option.values] }));
  }
  return [
    { name: "Cor", values: [] },
    { name: "Tamanho", values: [] },
  ];
}

export function getProductOptionVariantLabels(options: ProductOptionDraft[]) {
  const activeOptions = options.filter((option) => option.values.length > 0);
  if (!activeOptions.length) return [];

  return activeOptions.reduce<string[]>(
    (labels, option) =>
      labels.length === 0
        ? [...option.values]
        : labels.flatMap((label) => option.values.map((value) => `${label} / ${value}`)),
    [],
  );
}

export function toggleProductOptionValue(
  options: ProductOptionDraft[],
  optionName: string,
  value: string,
): ProductOptionDraft[] {
  return options.map((option) => {
    if (option.name !== optionName) return option;
    const selected = new Set(option.values);
    if (selected.has(value)) {
      selected.delete(value);
      return { ...option, values: option.values.filter((item) => selected.has(item)) };
    }
    return { ...option, values: [...option.values, value] };
  });
}

export function setProductOptionValues(
  options: ProductOptionDraft[],
  optionName: string,
  values: string[],
): ProductOptionDraft[] {
  return options.map((option) =>
    option.name === optionName ? { ...option, values: [...new Set(values)] } : option,
  );
}
