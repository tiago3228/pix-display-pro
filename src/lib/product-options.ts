export type ProductOption = { name: string };

type VariantWithLabel = { label: string };

function normalizeOptionValue(value: string) {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
}

function variantLabelParts(label: string) {
  return label
    .split(/\s*(?:\/|·|\|)\s*/u)
    .map(normalizeOptionValue)
    .filter(Boolean);
}

/** Resolve variantes mesmo quando rótulos legados usam outra ordem ou separador. */
export function findVariantForChoices<T extends VariantWithLabel>(
  variants: readonly T[],
  options: readonly ProductOption[],
  choices: Record<string, string>,
): T | null {
  const selectedValues = options
    .map((option) => choices[option.name])
    .filter((value): value is string => Boolean(value))
    .map(normalizeOptionValue);
  if (selectedValues.length !== options.length) return null;

  const orderedLabel = selectedValues.join(" / ");
  const exact = variants.find((variant) => normalizeOptionValue(variant.label) === orderedLabel);
  if (exact) return exact;

  return (
    variants.find((variant) => {
      const parts = variantLabelParts(variant.label);
      if (parts.length !== selectedValues.length) return false;
      const remaining = [...parts];
      return selectedValues.every((value) => {
        const index = remaining.indexOf(value);
        if (index < 0) return false;
        remaining.splice(index, 1);
        return true;
      });
    }) ?? null
  );
}

export function toggleOptionChoice(
  choices: Record<string, string>,
  optionName: string,
  value: string,
): Record<string, string> {
  if (choices[optionName] !== value) return { ...choices, [optionName]: value };
  const next = { ...choices };
  delete next[optionName];
  return next;
}

export function missingOptionsMessage(
  options: ProductOption[],
  choices: Record<string, string>,
): string | null {
  const missing = options
    .filter((option) => !choices[option.name])
    .map((option) =>
      option.name.trim().replace(/^./u, (letter) => letter.toLocaleLowerCase("pt-BR")),
    );
  if (missing.length === 0) return null;

  const names =
    missing.length < 2
      ? (missing[0] ?? "")
      : `${missing.slice(0, -1).join(", ")} e ${missing[missing.length - 1]}`;

  return missing.length === 1
    ? `Selecione uma opção de ${names} antes de adicionar o produto ao carrinho.`
    : `Selecione as opções de ${names} antes de adicionar o produto ao carrinho.`;
}
