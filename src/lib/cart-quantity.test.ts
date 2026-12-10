import assert from "node:assert/strict";
import test from "node:test";
import {
  capCartQuantity,
  mergeCartQuantity,
  reconcileCartStockLimits,
} from "./cart-quantity.ts";

test("limita a quantidade inicial ao estoque disponível", () => {
  assert.equal(capCartQuantity(4, 1), 1);
});

test("não permite que uma adição repetida ultrapasse o estoque restante", () => {
  assert.equal(mergeCartQuantity(1, 1, 1), 1);
});

test("mantém quantidades maiores quando o controle de estoque está desativado", () => {
  assert.equal(capCartQuantity(12, null), 12);
});

test("normaliza quantidades negativas e não inteiras", () => {
  assert.equal(capCartQuantity(-3, 4), 0);
  assert.equal(capCartQuantity(2.8, 4), 2);
});

test("reconcilia itens persistidos com o estoque atual", () => {
  const items = [
    { key: "product-1", quantity: 3, maxQuantity: null, name: "Produto" },
    { key: "product-2", quantity: 2, maxQuantity: 4, name: "Outro" },
  ];
  const stockLimits = new Map<string, number | null>([["product-1", 1]]);

  assert.deepEqual(reconcileCartStockLimits(items, stockLimits), [
    { key: "product-1", quantity: 1, maxQuantity: 1, name: "Produto" },
    { key: "product-2", quantity: 2, maxQuantity: 4, name: "Outro" },
  ]);
});

test("remove do carrinho sincronizado um item sem estoque", () => {
  const items = [{ key: "product-1", quantity: 1, maxQuantity: 1 }];
  assert.deepEqual(
    reconcileCartStockLimits(items, new Map([["product-1", 0]])),
    [],
  );
});
