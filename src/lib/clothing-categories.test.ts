import assert from "node:assert/strict";
import test from "node:test";
import {
  getDefaultClothingCategories,
  getMissingClothingCategories,
} from "./clothing-categories.ts";

test("oferece pelo menos dez categorias principais para cada módulo de vestuário", () => {
  for (const module of ["roupas", "roupas_esportivas", "roupas_treino"]) {
    assert.ok(getDefaultClothingCategories(module).length >= 10, module);
  }
});

test("categorias padrão incluem as principais peças de roupa", () => {
  const categories = getDefaultClothingCategories("roupas");
  for (const name of ["Blusas", "Camisas", "Calças", "Vestidos", "Shorts", "Saias", "Acessórios"]) {
    assert.ok(categories.includes(name), name);
  }
});

test("preserva categorias existentes ignorando caixa e espaços externos", () => {
  assert.deepEqual(getMissingClothingCategories("roupas", ["  blusas ", "VESTIDOS", "Íntimos"]), [
    "Camisas",
    "Calças",
    "Shorts",
    "Saias",
    "Conjuntos",
    "Moda Praia",
    "Pijamas",
    "Jaquetas e Casacos",
    "Acessórios",
  ]);
});

test("não sugere categorias de vestuário para outro módulo", () => {
  assert.deepEqual(getDefaultClothingCategories("cafeteria"), []);
  assert.deepEqual(getMissingClothingCategories("cafeteria", []), []);
});
