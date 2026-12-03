export const FASHION_SIZE_PRESETS = ["P", "M", "G", "GG"] as const;
export const FASHION_COLOR_PRESETS = [
  "Preto",
  "Branco",
  "Vermelho",
  "Azul",
  "Amarelo",
  "Rosa",
] as const;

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
