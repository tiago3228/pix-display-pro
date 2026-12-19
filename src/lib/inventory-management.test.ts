import assert from "node:assert/strict";
import test from "node:test";
import {
  filterInventoryProducts,
  inventorySaleStatus,
  matchesInventorySearch,
  searchAndFilterInventory,
  totalInventoryUnits,
  type InventoryProduct,
} from "./inventory-management.ts";

function product(overrides: Partial<InventoryProduct> = {}): InventoryProduct {
  return {
    id: "product-1",
    name: "Camiseta Básica",
    module: "roupas",
    sku: "CAM-01",
    price: 79.9,
    stock: 3,
    track_stock: true,
    is_available: true,
    is_hidden: false,
    manual_sold_out: false,
    has_variants: false,
    image_url: null,
    product_variants: [],
    product_options: [],
    ...overrides,
  };
}

test("soma unidades por variação em vez do saldo do produto-pai", () => {
  const item = product({
    has_variants: true,
    stock: 99,
    product_variants: [
      { id: "v1", label: "Azul / P", sku: "CAM-AZ-P", stock: 2, is_available: true },
      { id: "v2", label: "Azul / M", sku: "CAM-AZ-M", stock: 4, is_available: false },
    ],
  });
  assert.equal(totalInventoryUnits(item), 6);
});

test("pesquisa por nome, SKU, cor e tamanho ignora acentos e caixa", () => {
  const item = product({
    has_variants: true,
    product_variants: [
      { id: "v1", label: "Azul-marinho / G", sku: "CAM-01-AZ-G", stock: 2, is_available: true },
    ],
    product_options: [
      {
        name: "Cor",
        product_option_values: [{ value: "Azul-marinho" }],
      },
      { name: "Tamanho", product_option_values: [{ value: "G" }] },
    ],
  });
  assert.equal(matchesInventorySearch(item, "camiseta basica"), true);
  assert.equal(matchesInventorySearch(item, "cam-01-az-g"), true);
  assert.equal(matchesInventorySearch(item, "AZUL-MARINHO"), true);
  assert.equal(matchesInventorySearch(item, "tamanho g"), true);
  assert.equal(matchesInventorySearch(item, "vermelho"), false);
});

test("classifica estoque baixo, zerado e itens indisponíveis", () => {
  const available = product({ stock: 2 });
  const zero = product({ id: "zero", stock: 0 });
  const hidden = product({ id: "hidden", is_hidden: true, stock: 8 });
  assert.equal(inventorySaleStatus(available), "available");
  assert.equal(filterInventoryProducts([available, zero], "low_stock").length, 1);
  assert.deepEqual(filterInventoryProducts([available, zero], "out_of_stock"), [zero]);
  assert.deepEqual(filterInventoryProducts([available, hidden], "unavailable"), [hidden]);
});

test("aplica o limite configurado ao filtro de estoque baixo e mantém saldo zero separado", () => {
  const atThreshold = product({ id: "at-threshold", stock: 7 });
  const aboveThreshold = product({ id: "above-threshold", stock: 8 });
  const outOfStock = product({ id: "out-of-stock", stock: 0 });

  assert.deepEqual(
    filterInventoryProducts([atThreshold, aboveThreshold, outOfStock], "low_stock", 7),
    [atThreshold],
  );
  assert.deepEqual(searchAndFilterInventory([atThreshold, aboveThreshold], "", "low_stock", 8), [
    atThreshold,
    aboveThreshold,
  ]);
});

test("combina texto e filtro de estoque sem perder produtos correspondentes", () => {
  const blue = product({
    id: "blue",
    name: "Camiseta",
    stock: 4,
    product_options: [{ name: "Cor", product_option_values: [{ value: "Azul" }] }],
  });
  const red = product({
    id: "red",
    name: "Camiseta",
    stock: 0,
    product_options: [{ name: "Cor", product_option_values: [{ value: "Vermelha" }] }],
  });
  assert.deepEqual(searchAndFilterInventory([blue, red], "azul", "low_stock"), [blue]);
});
