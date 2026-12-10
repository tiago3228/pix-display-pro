import assert from "node:assert/strict";
import { test } from "node:test";
import {
  filterFashionStorefrontProducts,
  getFashionStorefrontFilterOptions,
  type FashionFilterProduct,
} from "./fashion-storefront-filters.ts";

function product(overrides: Partial<FashionFilterProduct> = {}): FashionFilterProduct {
  return {
    price: 100,
    priceVisible: true,
    sportsOfferActive: false,
    sportsOfferPrice: null,
    options: [],
    is_available: true,
    manual_sold_out: false,
    track_stock: false,
    stock: 0,
    has_variants: false,
    variants: [],
    ...overrides,
  };
}

test("deriva tamanhos e cores dos nomes de opções cadastradas, sem adivinhar rótulos", () => {
  const products = [
    product({
      has_variants: true,
      options: [
        { id: "size-1", name: "Tamanho", values: ["M", "P", "M", "GG"] },
        { id: "color-1", name: "Cor", values: ["Azul-marinho", "Preto", "Verde"] },
        { id: "style-1", name: "Estilo", values: ["Casual"] },
      ],
      variants: [
        {
          id: "m-azul",
          label: "M / Azul-marinho / Casual",
          price: null,
          stock: 1,
          is_available: true,
          sku: null,
          image: null,
        },
        {
          id: "p-preto",
          label: "P / Preto / Casual",
          price: null,
          stock: 1,
          is_available: true,
          sku: null,
          image: null,
        },
      ],
    }),
    product({
      has_variants: true,
      options: [{ id: "size-2", name: "SIZE", values: ["G"] }],
      variants: [
        { id: "g", label: "G", price: null, stock: 1, is_available: true, sku: null, image: null },
      ],
    }),
  ];

  const options = getFashionStorefrontFilterOptions(products, false);
  assert.deepEqual(options.sizes, ["G", "M", "P"]);
  assert.deepEqual(options.colors, ["Azul-marinho", "Preto"]);
  assert.equal(options.priceRange, null);
  assert.equal(options.hasAvailabilityFilter, false);
});

test("deriva e filtra opções legadas com ordem e separadores aceitos pelo detalhe", () => {
  const item = product({
    has_variants: true,
    options: [
      { id: "color", name: "Cor", values: ["Preto", "Azul", "Verde"] },
      { id: "size", name: "Tamanho", values: ["M", "P", "G"] },
    ],
    variants: [
      {
        id: "m-preto",
        label: "M / Preto",
        price: null,
        stock: 1,
        is_available: true,
        sku: null,
        image: null,
      },
      {
        id: "p-azul",
        label: "P · Azul",
        price: null,
        stock: 1,
        is_available: true,
        sku: null,
        image: null,
      },
      {
        id: "g-verde",
        label: "G | Verde",
        price: null,
        stock: 1,
        is_available: true,
        sku: null,
        image: null,
      },
    ],
  });

  const options = getFashionStorefrontFilterOptions([item], false);
  assert.deepEqual(options.sizes, ["G", "M", "P"]);
  assert.deepEqual(options.colors, ["Azul", "Preto", "Verde"]);
  assert.deepEqual(
    filterFashionStorefrontProducts([item], { size: "M", color: "Preto" }, false),
    [item],
  );
  assert.deepEqual(
    filterFashionStorefrontProducts([item], { size: "M", color: "Azul" }, false),
    [],
  );
});

test("não mostra opções de tamanho ou cor sem variantes correspondentes", () => {
  const optionsOnly = product({
    options: [
      { id: "size", name: "Tamanho", values: ["P", "M"] },
      { id: "color", name: "Cor", values: ["Azul", "Preto"] },
    ],
  });

  const options = getFashionStorefrontFilterOptions([optionsOnly], false);
  assert.deepEqual(options.sizes, []);
  assert.deepEqual(options.colors, []);
});

test("deriva preço público efetivo e não expõe preços ocultos de lojas Premium", () => {
  const products = [
    product({ price: 120, sportsOfferActive: true, sportsOfferPrice: 90 }),
    product({ price: 150 }),
    product({ price: 12, priceVisible: false }),
  ];

  assert.deepEqual(getFashionStorefrontFilterOptions(products, true).priceRange, {
    min: 90,
    max: 150,
  });
  assert.deepEqual(getFashionStorefrontFilterOptions(products, false).priceRange, {
    min: 12,
    max: 150,
  });
});

test("não oferece filtro de preço sem variação real entre preços visíveis", () => {
  assert.equal(
    getFashionStorefrontFilterOptions([product({ price: 50 }), product({ price: 50 })], false)
      .priceRange,
    null,
  );
  assert.equal(
    getFashionStorefrontFilterOptions([product({ price: 50, priceVisible: false })], true)
      .priceRange,
    null,
  );
});

test("só oferece filtro de disponibilidade quando há produtos nos dois estados", () => {
  const products = [
    product({ track_stock: true, stock: 2 }),
    product({ track_stock: true, stock: 0 }),
  ];
  assert.equal(getFashionStorefrontFilterOptions(products, false).hasAvailabilityFilter, true);
  assert.equal(
    getFashionStorefrontFilterOptions([products[0]!], false).hasAvailabilityFilter,
    false,
  );
});

test("filtro de disponibilidade trata produto marcado manualmente como esgotado", () => {
  const manuallySoldOut = product({ manual_sold_out: true });
  assert.deepEqual(
    filterFashionStorefrontProducts([manuallySoldOut], { availability: "unavailable" }, false),
    [manuallySoldOut],
  );
  assert.deepEqual(
    filterFashionStorefrontProducts([manuallySoldOut], { availability: "available" }, false),
    [],
  );
});

test("respeita variantes ativas com estoque não rastreado e a disponibilidade da combinação filtrada", () => {
  const untrackedVariant = product({
    track_stock: false,
    has_variants: true,
    options: [
      { id: "size", name: "Tamanho", values: ["M"] },
      { id: "color", name: "Cor", values: ["Azul"] },
    ],
    variants: [
      {
        id: "m-azul",
        label: "M / Azul",
        price: null,
        stock: 0,
        is_available: true,
        sku: null,
        image: null,
      },
    ],
  });
  const trackedVariants = product({
    track_stock: true,
    has_variants: true,
    options: [
      { id: "size", name: "Tamanho", values: ["M", "G"] },
      { id: "color", name: "Cor", values: ["Azul"] },
    ],
    variants: [
      {
        id: "m-azul",
        label: "M / Azul",
        price: null,
        stock: 0,
        is_available: true,
        sku: null,
        image: null,
      },
      {
        id: "g-azul",
        label: "G / Azul",
        price: null,
        stock: 2,
        is_available: true,
        sku: null,
        image: null,
      },
    ],
  });

  assert.deepEqual(
    filterFashionStorefrontProducts([untrackedVariant], { availability: "available" }, false),
    [untrackedVariant],
  );
  assert.deepEqual(
    filterFashionStorefrontProducts(
      [trackedVariants],
      { size: "M", color: "Azul", availability: "available" },
      false,
    ),
    [],
  );
  assert.deepEqual(
    filterFashionStorefrontProducts(
      [trackedVariants],
      { size: "M", color: "Azul", availability: "unavailable" },
      false,
    ),
    [trackedVariants],
  );
});

test("combina filtros por tamanho, cor, intervalo de preço e disponibilidade", () => {
  const blueMedium = product({
    price: 90,
    has_variants: true,
    options: [
      { id: "size", name: "Tamanho", values: ["M"] },
      { id: "color", name: "Cor", values: ["Azul"] },
    ],
    track_stock: true,
    stock: 3,
    variants: [
      {
        id: "m-azul",
        label: "M / Azul",
        price: null,
        stock: 3,
        is_available: true,
        sku: null,
        image: null,
      },
    ],
  });
  const blackMedium = product({
    price: 110,
    has_variants: true,
    options: [
      { id: "size", name: "Tamanho", values: ["M"] },
      { id: "color", name: "Cor", values: ["Preto"] },
    ],
    track_stock: true,
    stock: 0,
    variants: [
      {
        id: "m-preto",
        label: "M / Preto",
        price: null,
        stock: 0,
        is_available: true,
        sku: null,
        image: null,
      },
    ],
  });
  const blueLarge = product({
    price: 130,
    has_variants: true,
    options: [
      { id: "size", name: "Tamanho", values: ["G"] },
      { id: "color", name: "Cor", values: ["Azul"] },
    ],
    variants: [
      {
        id: "g-azul",
        label: "G / Azul",
        price: null,
        stock: 2,
        is_available: true,
        sku: null,
        image: null,
      },
    ],
  });

  assert.deepEqual(
    filterFashionStorefrontProducts(
      [blueMedium, blackMedium, blueLarge],
      { size: "m", color: "azul", minPrice: "80", maxPrice: "100", availability: "available" },
      false,
    ),
    [blueMedium],
  );
  assert.deepEqual(
    filterFashionStorefrontProducts([blueMedium, blackMedium, blueLarge], { size: "M" }, false),
    [blueMedium, blackMedium],
  );
});

test("usa estoque agregado das variantes e mantém item Premium de preço oculto no filtro de preço", () => {
  const inStockVariant = product({
    has_variants: true,
    track_stock: true,
    variants: [
      { id: "v1", label: "M", price: null, stock: 2, is_available: true, sku: null, image: null },
      { id: "v2", label: "P", price: null, stock: 0, is_available: true, sku: null, image: null },
    ],
  });
  const hiddenPremium = product({ price: 500, priceVisible: false });
  const visible = product({ price: 100 });

  assert.deepEqual(
    filterFashionStorefrontProducts(
      [inStockVariant, hiddenPremium, visible],
      { availability: "available", minPrice: "90", maxPrice: "120" },
      true,
    ),
    [inStockVariant, hiddenPremium, visible],
  );
  assert.deepEqual(
    filterFashionStorefrontProducts([inStockVariant], { availability: "unavailable" }, false),
    [],
  );
});

test("não trata variante com estoque mas desativada como disponível", () => {
  const products = [
    product({
      has_variants: true,
      variants: [
        {
          id: "v1",
          label: "P",
          price: null,
          stock: 4,
          is_available: false,
          sku: null,
          image: null,
        },
      ],
    }),
    product({
      has_variants: true,
      variants: [
        { id: "v2", label: "M", price: null, stock: 2, is_available: true, sku: null, image: null },
      ],
    }),
  ];

  assert.equal(getFashionStorefrontFilterOptions(products, false).hasAvailabilityFilter, true);
  assert.deepEqual(
    filterFashionStorefrontProducts(products, { availability: "available" }, false),
    [products[1]],
  );
});

test("não lista produto para uma combinação de tamanho e cor sem variante cadastrada", () => {
  const item = product({
    has_variants: true,
    options: [
      { id: "size", name: "Tamanho", values: ["P", "M"] },
      { id: "color", name: "Cor", values: ["Azul", "Preto"] },
    ],
    variants: [
      {
        id: "p-preto",
        label: "P / Preto",
        price: null,
        stock: 3,
        is_available: true,
        sku: null,
        image: null,
      },
      {
        id: "m-azul",
        label: "M / Azul",
        price: null,
        stock: 2,
        is_available: true,
        sku: null,
        image: null,
      },
    ],
  });

  assert.deepEqual(
    filterFashionStorefrontProducts([item], { size: "P", color: "Azul" }, false),
    [],
  );
  assert.deepEqual(filterFashionStorefrontProducts([item], { size: "P", color: "Preto" }, false), [
    item,
  ]);
});
