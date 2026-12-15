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
  "Azul bebê",
  "Vermelho",
  "Vinho",
  "Bordô",
  "Verde",
  "Amarelo",
  "Laranja",
  "Rosa",
  "Rosa bebê",
  "Roxo",
  "Marrom",
  "Caramelo",
  "Areia",
  "Terra Cota",
  "Jeans",
  "Dourado",
  "Bege",
  "Nude",
  "Off-white",
  "Estampado",
  "Poá",
  "Listrado",
  "Xadrez",
  "Bicolor",
  "Florido",
  "Bordado",
  "Tricô",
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
  legacyVariantLabels: readonly string[] = [],
): ProductOptionDraft[] {
  if (savedOptions?.length) {
    return savedOptions.map((option) => ({ name: option.name, values: [...option.values] }));
  }
  const normalize = (value: string) => value.trim().toLocaleLowerCase("pt-BR");
  const colors = new Map(FASHION_COLOR_SUGGESTIONS.map((value) => [normalize(value), value]));
  const sizes = new Map(FASHION_SIZE_SUGGESTIONS.map((value) => [normalize(value), value]));
  const parsedVariants = legacyVariantLabels.map((label) => {
    const normalizedLabel = normalize(label);
    const size = sizes.get(normalizedLabel);
    if (size) return { kind: "size" as const, size };
    const color = colors.get(normalizedLabel);
    if (color) return { kind: "color" as const, color };

    const [rawColor, rawSize, ...extraParts] = label.split(/\s*\/\s*/);
    if (!rawColor || !rawSize || extraParts.length) return null;
    const combinationColor = colors.get(normalize(rawColor));
    const combinationSize = sizes.get(normalize(rawSize));
    return combinationColor && combinationSize
      ? { kind: "combination" as const, color: combinationColor, size: combinationSize }
      : null;
  });
  const validVariants = parsedVariants.filter(
    (variant): variant is NonNullable<typeof variant> => variant !== null,
  );
  const kinds = new Set(validVariants.map((variant) => variant.kind));
  if (validVariants.length === legacyVariantLabels.length && kinds.size === 1) {
    const kind = validVariants[0]?.kind;
    if (kind === "size") {
      return [
        { name: "Cor", values: [] },
        {
          name: "Tamanho",
          values: [...new Set(validVariants.map((variant) => variant.size))].filter(
            (v): v is NonNullable<typeof v> => v != null,
          ),
        },
      ];
    }
    if (kind === "color") {
      return [
        {
          name: "Cor",
          values: [...new Set(validVariants.map((variant) => variant.color))].filter(
            (v): v is NonNullable<typeof v> => v != null,
          ),
        },
        { name: "Tamanho", values: [] },
      ];
    }
    if (kind === "combination") {
      return [
        {
          name: "Cor",
          values: [...new Set(validVariants.map((variant) => variant.color))].filter(
            (v): v is NonNullable<typeof v> => v != null,
          ),
        },
        {
          name: "Tamanho",
          values: [...new Set(validVariants.map((variant) => variant.size))].filter(
            (v): v is NonNullable<typeof v> => v != null,
          ),
        },
      ];
    }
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
