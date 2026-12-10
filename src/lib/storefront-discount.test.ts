import assert from "node:assert/strict";
import { test } from "node:test";
import {
  filterStorefrontProductsOnOffer,
  getStorefrontDiscount,
  type StorefrontDiscountProduct,
} from "./storefront-discount.ts";

function product(
  overrides: Partial<StorefrontDiscountProduct> = {},
): StorefrontDiscountProduct {
  return {
    module: "roupas",
    price: 200,
    originalPrice: null,
    sportsOfferActive: false,
    sportsOriginalPrice: null,
    sportsOfferPrice: null,
    jewelryOfferActive: false,
    jewelryOriginalPrice: null,
    jewelryOfferPrice: null,
    jewelryOfferExpiresAt: null,
    ...overrides,
  };
}

test("calcula o percentual para uma oferta genérica usando os preços cadastrados", () => {
  assert.deepEqual(
    getStorefrontDiscount(product({ price: 200, originalPrice: 250 })),
    { originalPrice: 250, salePrice: 200, percentOff: 20 },
  );
});

test("calcula oferta esportiva a partir do preço original e do preço promocional", () => {
  assert.deepEqual(
    getStorefrontDiscount(
      product({
        module: "roupas_esportivas",
        price: 1000,
        sportsOfferActive: true,
        sportsOriginalPrice: 1000,
        sportsOfferPrice: 750,
      }),
    ),
    { originalPrice: 1000, salePrice: 750, percentOff: 25 },
  );
});

test("usa oferta vigente de joias e respeita a data de validade", () => {
  const jewelry = product({
    module: "joias",
    price: 500,
    jewelryOfferActive: true,
    jewelryOriginalPrice: 500,
    jewelryOfferPrice: 400,
    jewelryOfferExpiresAt: "2026-12-10",
  });

  assert.deepEqual(getStorefrontDiscount(jewelry, "2026-12-10"), {
    originalPrice: 500,
    salePrice: 400,
    percentOff: 20,
  });
  assert.equal(getStorefrontDiscount(jewelry, "2026-12-11"), null);
});

test("não cria desconto para preços iguais, superiores ou inválidos", () => {
  assert.equal(getStorefrontDiscount(product({ price: 100, originalPrice: 100 })), null);
  assert.equal(getStorefrontDiscount(product({ price: 110, originalPrice: 100 })), null);
  assert.deepEqual(getStorefrontDiscount(product({ price: 0, originalPrice: 100 })), {
    originalPrice: 100,
    salePrice: 0,
    percentOff: 100,
  });
  assert.equal(getStorefrontDiscount(product({ price: -1, originalPrice: 100 })), null);
  assert.equal(getStorefrontDiscount(product({ price: 100, originalPrice: 0 })), null);
});

test("mantém o desconto real mesmo quando o percentual arredondado é zero", () => {
  assert.deepEqual(
    getStorefrontDiscount(product({ price: 999.5, originalPrice: 1000 })),
    { originalPrice: 1000, salePrice: 999.5, percentOff: 0 },
  );
});

test("preserva a lista original quando o filtro de ofertas está desligado", () => {
  const products = [
    { ...product(), priceVisible: true },
    { ...product({ price: 150, originalPrice: 200 }), priceVisible: true },
  ];

  assert.equal(filterStorefrontProductsOnOffer(products, false), products);
});

test("filtra descontos reais vigentes com preço público e exclui preço oculto ou oferta expirada", () => {
  const regular = { ...product(), priceVisible: true };
  const genericOffer = {
    ...product({ price: 150, originalPrice: 200 }),
    priceVisible: true,
  };
  const hiddenOffer = {
    ...product({ price: 100, originalPrice: 200 }),
    priceVisible: false,
  };
  const currentJewelryOffer = {
    ...product({
      module: "joias",
      jewelryOriginalPrice: 500,
      jewelryOfferActive: true,
      jewelryOfferPrice: 400,
      jewelryOfferExpiresAt: "2026-12-10",
    }),
    priceVisible: true,
  };
  const expiredJewelryOffer = {
    ...product({
      module: "joias",
      jewelryOriginalPrice: 500,
      jewelryOfferActive: true,
      jewelryOfferPrice: 400,
      jewelryOfferExpiresAt: "2026-12-09",
    }),
    priceVisible: true,
  };
  const products = [regular, genericOffer, hiddenOffer, currentJewelryOffer, expiredJewelryOffer];

  assert.deepEqual(filterStorefrontProductsOnOffer(products, true, "2026-12-10"), [
    genericOffer,
    currentJewelryOffer,
  ]);
});
