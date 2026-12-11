import assert from "node:assert/strict";
import { test } from "node:test";
import { filterAndSortProductsByStock } from "./product-stock-filter.ts";

const product = (
  id: string,
  overrides: Partial<{
    stock: number;
    track_stock: boolean;
    is_available: boolean;
    manual_sold_out: boolean;
    has_variants: boolean;
    order_enabled: boolean;
    product_variants: { stock: number; is_available?: boolean | null }[];
  }> = {},
) => ({
  id,
  stock: 4,
  track_stock: true,
  is_available: true,
  manual_sold_out: false,
  has_variants: false,
  order_enabled: false,
  product_variants: [],
  ...overrides,
});

test("mantém primeiro produtos disponíveis e empurra os sem estoque para baixo", () => {
  const rows = [
    product("sold-out", { stock: 0 }),
    product("available", { stock: 8 }),
    product("unavailable", { is_available: false, stock: 10 }),
  ];

  assert.deepEqual(
    filterAndSortProductsByStock(rows, "all").map((row) => row.id),
    ["available", "sold-out", "unavailable"],
  );
});

test("filtra produtos disponíveis, indisponíveis e sem estoque separadamente", () => {
  const rows = [
    product("available", { stock: 2 }),
    product("last", { stock: 1 }),
    product("unavailable", { is_available: false }),
    product("sold-out", { stock: 0 }),
    product("manual-sold-out", { manual_sold_out: true, stock: 10 }),
  ];

  assert.deepEqual(
    filterAndSortProductsByStock(rows, "available").map((row) => row.id),
    ["available", "last"],
  );
  assert.deepEqual(
    filterAndSortProductsByStock(rows, "unavailable").map((row) => row.id),
    ["unavailable"],
  );
  assert.deepEqual(
    filterAndSortProductsByStock(rows, "sold_out").map((row) => row.id),
    ["sold-out", "manual-sold-out"],
  );
});

test("usa estoque disponível nas variantes, não o estoque do produto pai", () => {
  const rows = [
    product("variant-sold-out", {
      stock: 20,
      has_variants: true,
      product_variants: [{ stock: 0, is_available: true }],
    }),
    product("variant-available", {
      stock: 0,
      has_variants: true,
      product_variants: [
        { stock: 0, is_available: false },
        { stock: 3, is_available: true },
      ],
    }),
  ];

  assert.deepEqual(
    filterAndSortProductsByStock(rows, "all").map((row) => row.id),
    ["variant-available", "variant-sold-out"],
  );
});

test("preserva a ordem original dentro do mesmo grupo de disponibilidade", () => {
  const rows = [product("first", { stock: 3 }), product("second", { stock: 6 })];
  assert.deepEqual(
    filterAndSortProductsByStock(rows, "all").map((row) => row.id),
    ["first", "second"],
  );
});
