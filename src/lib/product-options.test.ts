import assert from "node:assert/strict";
import test from "node:test";
import {
  findVariantForChoices,
  missingOptionsMessage,
  toggleOptionChoice,
} from "./product-options.ts";

const options = [{ name: "Tamanho" }, { name: "Cor" }, { name: "Modelo" }];

test("pede para escolher a opção que está faltando", () => {
  assert.equal(
    missingOptionsMessage([options[0]!], {}),
    "Selecione uma opção de tamanho antes de adicionar o produto ao carrinho.",
  );
});

test("nomeia todas as opções que ainda faltam", () => {
  assert.equal(
    missingOptionsMessage(options, {}),
    "Selecione as opções de tamanho, cor e modelo antes de adicionar o produto ao carrinho.",
  );
});

test("informa somente a opção ausente após uma seleção parcial", () => {
  assert.equal(
    missingOptionsMessage(options, { Tamanho: "M", Modelo: "Clássico" }),
    "Selecione uma opção de cor antes de adicionar o produto ao carrinho.",
  );
});

test("não mostra mensagem quando todas as opções foram selecionadas", () => {
  assert.equal(
    missingOptionsMessage(options, { Tamanho: "M", Cor: "Azul", Modelo: "Clássico" }),
    null,
  );
});

test("resolve variante legada quando o rótulo está em ordem diferente das opções exibidas", () => {
  const variant = { id: "preto-m", label: "M / Preto" };
  assert.equal(
    findVariantForChoices([variant], [{ name: "Cor" }, { name: "Tamanho" }], {
      Cor: "Preto",
      Tamanho: "M",
    }),
    variant,
  );
});

test("resolve variante com separador legado e não resolve seleção incompleta", () => {
  const variant = { id: "preto-m", label: "Preto · M" };
  const options = [{ name: "Cor" }, { name: "Tamanho" }];
  assert.equal(findVariantForChoices([variant], options, { Cor: "Preto" }), null);
  assert.equal(
    findVariantForChoices([variant], options, { Cor: " preto ", Tamanho: " M " }),
    variant,
  );
});

test("permite selecionar, trocar e remover uma opção clicando novamente", () => {
  const selected = toggleOptionChoice({}, "Cor", "Preto");
  assert.deepEqual(selected, { Cor: "Preto" });
  assert.deepEqual(toggleOptionChoice(selected, "Cor", "Branco"), { Cor: "Branco" });
  assert.deepEqual(toggleOptionChoice(selected, "Cor", "Preto"), {});
});
