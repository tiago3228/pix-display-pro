import assert from "node:assert/strict";
import test from "node:test";
import {
  FASHION_COLOR_PRESETS,
  FASHION_COLOR_SUGGESTIONS,
  FASHION_COLLECTION_SUGGESTIONS,
  FASHION_SIZE_PRESETS,
  FASHION_SIZE_SUGGESTIONS,
  getDefaultFashionOptionGroups,
  getFashionEditOptionGroups,
  getProductOptionVariantLabels,
  isFashionProductModule,
  mergeFashionSuggestions,
  setProductOptionValues,
  toggleProductOptionValue,
} from "./fashion-product-options.ts";

test("preselects the requested apparel colors and sizes", () => {
  const options = getDefaultFashionOptionGroups();
  assert.deepEqual(
    options.map((option) => option.name),
    ["Cor", "Tamanho"],
  );
  assert.deepEqual(options[0]?.values, [...FASHION_COLOR_PRESETS]);
  assert.deepEqual(options[1]?.values, [...FASHION_SIZE_PRESETS]);
  assert.equal(options.flatMap((option) => option.values).includes("PP"), false);
  assert.equal(options[0]?.values.length, 6);
  assert.equal(options[1]?.values.length, 4);
  assert.equal(FASHION_SIZE_SUGGESTIONS.includes("PP"), true);
  assert.equal(FASHION_SIZE_SUGGESTIONS.includes("52"), true);
  assert.equal(FASHION_COLOR_SUGGESTIONS.includes("Preto"), true);
  assert.equal(FASHION_COLOR_SUGGESTIONS.includes("Off-white"), true);
  assert.equal(FASHION_COLOR_SUGGESTIONS.includes("Dourado"), true);
  assert.equal(FASHION_COLLECTION_SUGGESTIONS.includes("Fitness"), true);
});

test("oferece as novas cores e padrões de moda como sugestões pré-cadastradas", () => {
  for (const value of [
    "Vinho",
    "Bordô",
    "Caramelo",
    "Rosa bebê",
    "Azul bebê",
    "Areia",
    "Terra Cota",
    "Poá",
    "Jeans",
    "Listrado",
    "Xadrez",
    "Bicolor",
    "Florido",
    "Bordado",
    "Tricô",
  ]) {
    assert.equal((FASHION_COLOR_SUGGESTIONS as readonly string[]).includes(value), true, value);
  }
});

test("keeps saved apparel option selections when editing and exposes empty controls for legacy products", () => {
  const savedOptions = [
    { name: "Cor", values: ["Dourado"] },
    { name: "Tamanho", values: ["M", "G"] },
  ];
  assert.deepEqual(getFashionEditOptionGroups(savedOptions), savedOptions);
  assert.deepEqual(getFashionEditOptionGroups([]), [
    { name: "Cor", values: [] },
    { name: "Tamanho", values: [] },
  ]);
});

test("infers preselected sizes from legacy variant labels without changing their order", () => {
  assert.deepEqual(getFashionEditOptionGroups([], ["P", "M", "G"]), [
    { name: "Cor", values: [] },
    { name: "Tamanho", values: ["P", "M", "G"] },
  ]);
});

test("infers legacy color and size combinations when every label is recognized", () => {
  assert.deepEqual(getFashionEditOptionGroups([], ["Preto / P", "Preto / M"]), [
    { name: "Cor", values: ["Preto"] },
    { name: "Tamanho", values: ["P", "M"] },
  ]);
});

test("does not guess option selections for unknown or ambiguous legacy labels", () => {
  assert.deepEqual(getFashionEditOptionGroups([], ["P", "Sob medida"]), [
    { name: "Cor", values: [] },
    { name: "Tamanho", values: [] },
  ]);
});

test("creates one variant for every selected color and size pair", () => {
  const labels = getProductOptionVariantLabels(getDefaultFashionOptionGroups());
  assert.equal(labels.length, 24);
  assert.equal(labels[0], "Preto / P");
  assert.equal(labels.at(-1), "Rosa / GG");
});

test("removing a color drops its combinations without changing other options", () => {
  const options = toggleProductOptionValue(getDefaultFashionOptionGroups(), "Cor", "Branco");
  const labels = getProductOptionVariantLabels(options);
  assert.equal(labels.length, 20);
  assert.equal(
    labels.some((label) => label.startsWith("Branco /")),
    false,
  );
  assert.deepEqual(options[1]?.values, [...FASHION_SIZE_PRESETS]);
});

test("allows reselecting an option value after it was removed", () => {
  const withoutWhite = toggleProductOptionValue(getDefaultFashionOptionGroups(), "Cor", "Branco");
  const restored = toggleProductOptionValue(withoutWhite, "Cor", "Branco");
  assert.equal(getProductOptionVariantLabels(restored).length, 24);
  assert.equal(restored[0]?.values.includes("Branco"), true);
});

test("selects one predefined color or leaves color optional without affecting sizes", () => {
  const withRed = setProductOptionValues(getDefaultFashionOptionGroups(), "Cor", ["Vermelho"]);
  assert.equal(getProductOptionVariantLabels(withRed).length, 4);
  assert.equal(getProductOptionVariantLabels(withRed)[0], "Vermelho / P");

  const withoutColor = setProductOptionValues(withRed, "Cor", []);
  assert.deepEqual(getProductOptionVariantLabels(withoutColor), ["P", "M", "G", "GG"]);
  assert.deepEqual(withoutColor.find((option) => option.name === "Tamanho")?.values, [
    "P",
    "M",
    "G",
    "GG",
  ]);
});

test("provides apparel defaults only for apparel modules", () => {
  assert.equal(isFashionProductModule("roupas"), true);
  assert.equal(isFashionProductModule("roupas_esportivas"), true);
  assert.equal(isFashionProductModule("roupas_treino"), true);
  assert.equal(isFashionProductModule("calcados"), false);
});

test("merges saved store suggestions without blanks or case-insensitive duplicates", () => {
  assert.deepEqual(mergeFashionSuggestions(["P", "M"], ["  G  ", "p", "", "   ", "Especial"]), [
    "P",
    "M",
    "G",
    "Especial",
  ]);
});
