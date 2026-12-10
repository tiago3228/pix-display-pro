import assert from "node:assert/strict";
import { test } from "node:test";
import { getStorefrontStockStatus, stockOfProduct } from "./storefront-stock.ts";

const simpleProduct = {
  stock: 0,
  track_stock: true,
  is_available: true,
  has_variants: false,
};

test("marca produto simples com estoque controlado zerado como esgotado", () => {
  assert.equal(stockOfProduct(simpleProduct), 0);
  assert.equal(getStorefrontStockStatus(simpleProduct), "sold_out");
});

test("estoque numérico não bloqueia produtos sem controle de estoque", () => {
  assert.equal(stockOfProduct({ ...simpleProduct, stock: 0, track_stock: false }), Infinity);
  assert.equal(getStorefrontStockStatus({ ...simpleProduct, track_stock: false }), "ok");
});

test("agrega apenas estoque de variantes disponíveis e ignora o estoque do produto pai", () => {
  const product = {
    ...simpleProduct,
    stock: 0,
    has_variants: true,
    variants: [
      { stock: 2, is_available: true },
      { stock: 50, is_available: false },
    ],
  };
  assert.equal(stockOfProduct(product), 2);
  assert.equal(getStorefrontStockStatus(product), "ok");
});

test("todas as variantes disponíveis com estoque zero deixam o produto esgotado", () => {
  const product = {
    ...simpleProduct,
    has_variants: true,
    order_enabled: true,
    variants: [
      { stock: 0, is_available: true },
      { stock: 0, is_available: true },
    ],
  };
  assert.equal(stockOfProduct(product), 0);
  assert.equal(getStorefrontStockStatus(product), "sold_out_with_order");
});

test("variantes todas indisponíveis não viram estoque infinito nem produto esgotado", () => {
  const product = {
    ...simpleProduct,
    track_stock: false,
    has_variants: true,
    variants: [{ stock: 10, is_available: false }],
  };
  assert.equal(stockOfProduct(product), 0);
  assert.equal(getStorefrontStockStatus(product), "unavailable");
});

test("produto indisponível manualmente não é confundido com estoque zerado", () => {
  const product = { ...simpleProduct, is_available: false, stock: 10 };
  assert.equal(stockOfProduct(product), 0);
  assert.equal(getStorefrontStockStatus(product), "unavailable");
});

test("esgotamento manual mostra Esgotado sem alterar o estoque cadastrado", () => {
  const product = {
    ...simpleProduct,
    stock: 12,
    track_stock: false,
    manual_sold_out: true,
  };
  assert.equal(stockOfProduct(product), 0);
  assert.equal(getStorefrontStockStatus(product), "sold_out");
  assert.equal(product.stock, 12);
  assert.equal(product.track_stock, false);
});

test("uma unidade restante usa o estado de estoque baixo já existente na vitrine", () => {
  assert.equal(getStorefrontStockStatus({ ...simpleProduct, stock: 1 }), "last");
});
