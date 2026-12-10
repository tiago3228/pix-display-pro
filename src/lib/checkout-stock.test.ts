import assert from "node:assert/strict";
import test from "node:test";
import { buildCheckoutStockAdjustments, type CheckoutStockLine } from "./checkout-stock.ts";

const line = (overrides: Partial<CheckoutStockLine> = {}): CheckoutStockLine => ({
  productId: "product-1",
  productName: "Produto de teste",
  trackStock: true,
  hasVariants: false,
  productStock: 1,
  variantId: null,
  variantStock: null,
  quantity: 1,
  ...overrides,
});

test("rejeita checkout acima do estoque de um produto simples", () => {
  assert.throws(() => buildCheckoutStockAdjustments([line({ quantity: 2 })]), /Estoque insuficiente/);
});

test("permite comprar exatamente a unidade disponível", () => {
  assert.deepEqual(buildCheckoutStockAdjustments([line({ quantity: 1 })]), [
    { table: "products", id: "product-1", quantity: 1 },
  ]);
});

test("agrega linhas repetidas antes de comparar com o estoque", () => {
  assert.throws(
    () => buildCheckoutStockAdjustments([line(), line({ quantity: 1 })]),
    /Estoque insuficiente/,
  );
});

test("mantém estoques separados por variação", () => {
  const adjustments = buildCheckoutStockAdjustments([
    line({ hasVariants: true, variantId: "variant-a", variantStock: 1 }),
    line({ hasVariants: true, variantId: "variant-b", variantStock: 2 }),
  ]);
  assert.deepEqual(adjustments, [
    { table: "product_variants", id: "variant-a", quantity: 1 },
    { table: "product_variants", id: "variant-b", quantity: 1 },
  ]);
});

test("não limita compras quando o controle de estoque está desativado", () => {
  assert.deepEqual(
    buildCheckoutStockAdjustments([line({ trackStock: false, quantity: 4 })]),
    [],
  );
});

test("exige escolha de variação para produto com controle de estoque por variação", () => {
  assert.throws(
    () => buildCheckoutStockAdjustments([line({ hasVariants: true })]),
    /Selecione uma variação/,
  );
});
