import assert from "node:assert/strict";
import { test } from "node:test";
import { stripEmoji } from "./format.ts";
import {
  getFashionStoreDefaultBanner,
  getStoreModuleLabel,
  getStoreNicheModule,
  getStoreNicheLabel,
  resolveProductModuleForEdit,
  isConfectioneryStoreCategory,
  isFashionStoreCategory,
  isGuidedPremiumProductFlowEligible,
  isPremiumSportswearStore,
  isPizzeriaStoreCategory,
} from "./store-niche.ts";

test("Bolos no Pote & Doces usa o módulo cafeteria interno da loja", () => {
  assert.equal(getStoreNicheModule("Bolos no Pote & Doces"), "cafeteria");
  assert.equal(isConfectioneryStoreCategory("Bolos no Pote & Doces"), true);
  assert.equal(getStoreNicheModule("Doces"), "cafeteria");
  assert.equal(isConfectioneryStoreCategory("Doces"), true);
  assert.equal(isConfectioneryStoreCategory("Doces artesanais"), true);
  assert.equal(isConfectioneryStoreCategory("Informática & Tecnologia"), false);
});

test("o módulo cafeteria aparece com o rótulo Bolos no Pote & Doces na loja de confeitaria", () => {
  assert.equal(getStoreModuleLabel("Bolos no Pote & Doces", "cafeteria"), "Bolos no Pote & Doces");
  assert.equal(getStoreModuleLabel("Doces", "cafeteria"), "Bolos no Pote & Doces");
  assert.equal(getStoreNicheLabel("Confeitaria"), "Bolos no Pote & Doces");
});

test("produtos legados sem módulo usam o módulo da loja ao editar", () => {
  assert.equal(resolveProductModuleForEdit(null, getStoreNicheModule("Roupas")), "roupas");
  assert.equal(resolveProductModuleForEdit(undefined, getStoreNicheModule("Roupas")), "roupas");
  assert.equal(resolveProductModuleForEdit("roupas_esportivas", "roupas"), "roupas_esportivas");
});

test("Cafeteria mantém seu rótulo para lojas de cafeteria", () => {
  assert.equal(getStoreModuleLabel("Cafeteria", "cafeteria"), "Cafeteria");
});

test("rótulos públicos removem emojis sem apagar símbolos comuns", () => {
  assert.equal(getStoreNicheLabel("👕 Roupas"), "Roupas");
  assert.equal(stripEmoji("🏷️ 💎 Joias ©"), "Joias ©");
  assert.equal(stripEmoji("🧑‍🤝‍🧑 Loja"), "Loja");
});

test("o cadastro guiado está disponível em lojas PRO elegíveis", () => {
  assert.equal(isGuidedPremiumProductFlowEligible("pro", "Bolos no Pote & Doces"), true);
  assert.equal(isGuidedPremiumProductFlowEligible("pro", "Joias e Semijoias"), true);
  assert.equal(isGuidedPremiumProductFlowEligible("pro", "Roupas de Treino / Academia"), true);
  assert.equal(isGuidedPremiumProductFlowEligible("basic", "Bolos no Pote & Doces"), false);
  assert.equal(isGuidedPremiumProductFlowEligible(null, "Bolos no Pote & Doces"), false);
});

test("o cadastro guiado exclui os seis segmentos não abrangidos", () => {
  for (const category of [
    "Informática & Tecnologia",
    "Pizzaria",
    "Marmitaria",
    "Calçados",
    "Roupas",
    "Roupas Esportivas",
  ]) {
    assert.equal(isGuidedPremiumProductFlowEligible("pro", category), false, category);
  }
});

test("recursos esportivos ficam restritos a lojas PRO de Roupas Esportivas", () => {
  assert.equal(isPremiumSportswearStore("pro", "Roupas Esportivas"), true);
  assert.equal(isPremiumSportswearStore("pro", "Loja de Roupas Esportivas"), true);
  assert.equal(isPremiumSportswearStore("basic", "Roupas Esportivas"), false);
  assert.equal(isPremiumSportswearStore("pro", "Roupas"), false);
  assert.equal(isPremiumSportswearStore("pro", "Roupas de Treino / Academia"), false);
  assert.equal(isPremiumSportswearStore("pro", "Calçados"), false);
});

test("a vitrine de moda aceita somente as três categorias definidas", () => {
  assert.equal(isFashionStoreCategory("Roupas"), true);
  assert.equal(isFashionStoreCategory("Roupas Esportivas"), true);
  assert.equal(isFashionStoreCategory("Roupas de Treino / Academia"), true);
  assert.equal(isFashionStoreCategory("  ROUPAS DE TREINO/ACADEMIA  "), true);
});

test("cada categoria de moda recebe seu banner padrão exclusivo", () => {
  assert.equal(getFashionStoreDefaultBanner("Roupas"), "/assets/apparel/roupas-default.webp");
  assert.equal(
    getFashionStoreDefaultBanner("Roupas Esportivas"),
    "/assets/apparel/roupas-esportivas-default.webp",
  );
  assert.equal(
    getFashionStoreDefaultBanner("Roupas de Treino / Academia"),
    "/assets/apparel/roupas-treino-default.webp",
  );
  assert.equal(
    getFashionStoreDefaultBanner("ROUPAS DE TREINO/ACADEMIA"),
    "/assets/apparel/roupas-treino-default.webp",
  );
});

test("a vitrine de moda não usa o fallback de roupas para outras categorias", () => {
  for (const category of [
    "Calçados",
    "Informática & Tecnologia",
    "Cafeteria",
    "Pizzaria",
    "Marmitaria",
    "Joias e Semijoias",
    "Confeitaria",
    "Beleza",
    "Loja de Roupas",
    "Roupas infantis",
    "",
    null,
    undefined,
  ]) {
    assert.equal(isFashionStoreCategory(category), false, String(category));
    assert.equal(getFashionStoreDefaultBanner(category), null, String(category));
  }
  assert.equal(getStoreNicheModule("categoria desconhecida"), "roupas");
  assert.equal(isFashionStoreCategory("categoria desconhecida"), false);
  assert.equal(getFashionStoreDefaultBanner("categoria desconhecida"), null);
});

test("a classificação de pizzaria não se aplica às categorias de moda", () => {
  assert.equal(isPizzeriaStoreCategory("Pizzaria"), true);
  assert.equal(isPizzeriaStoreCategory("Pizzaria Artesanal"), true);
  for (const category of [
    "Roupas",
    "Roupas Esportivas",
    "Roupas de Treino / Academia",
    "Calçados",
    "Cafeteria",
    null,
  ]) {
    assert.equal(isPizzeriaStoreCategory(category), false, String(category));
  }
});
