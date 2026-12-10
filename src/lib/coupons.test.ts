import assert from "node:assert/strict";
import { test } from "node:test";
import {
  COUPON_DISCOUNT_PRESETS,
  applyCouponToUnitPrice,
  applyGenericOfferToVariantPrice,
  calculateCouponLineDiscount,
  hasCouponPremiumAccess,
  isMissingStorewideCouponColumn,
  isProductEligibleForCoupon,
  isValidCouponCode,
  normalizeCouponCode,
} from "./coupons.ts";

test("oferece todos os percentuais pré-cadastrados de 10% a 95%", () => {
  assert.deepEqual(
    COUPON_DISCOUNT_PRESETS,
    [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95],
  );
});

test("normaliza código manual para maiúsculas e formato seguro", () => {
  assert.equal(normalizeCouponCode("  verão 10  "), "VERAO-10");
  assert.equal(isValidCouponCode(normalizeCouponCode("  verão 10  ")), true);
  assert.equal(isValidCouponCode("A!"), false);
  assert.equal(isValidCouponCode("X".repeat(33)), false);
});

test("somente PRO e avaliação PRO vigente têm acesso aos cupons", () => {
  const now = Date.parse("2026-12-04T12:00:00.000Z");
  assert.equal(hasCouponPremiumAccess("pro", null, now), true);
  assert.equal(hasCouponPremiumAccess("free", "2026-12-04T13:00:00.000Z", now), true);
  assert.equal(hasCouponPremiumAccess("free", "2026-12-04T11:00:00.000Z", now), false);
  assert.equal(hasCouponPremiumAccess("free", null, now), false);
});

test("mantém a elegibilidade seletiva dos cupons antigos", () => {
  assert.equal(isProductEligibleForCoupon({}, { couponEnabled: true }), true);
  assert.equal(isProductEligibleForCoupon({}, { couponEnabled: false }), false);
});

test("cupom de loja inteira inclui produtos por padrão e respeita exclusões explícitas", () => {
  const storewideCoupon = { appliesToAllProducts: true };
  assert.equal(isProductEligibleForCoupon(storewideCoupon, {}), true);
  assert.equal(
    isProductEligibleForCoupon(storewideCoupon, { excludeFromStorewideCoupons: false }),
    true,
  );
  assert.equal(
    isProductEligibleForCoupon(storewideCoupon, { excludeFromStorewideCoupons: true }),
    false,
  );
});

test("elegibilidade antiga do produto não altera o escopo global", () => {
  assert.equal(
    isProductEligibleForCoupon(
      { appliesToAllProducts: true },
      { couponEnabled: false, excludeFromStorewideCoupons: false },
    ),
    true,
  );
});

test("reconhece somente erros de coluna de escopo ausente para fallback de schema", () => {
  assert.equal(
    isMissingStorewideCouponColumn({
      code: "PGRST204",
      message: "Could not find the 'applies_to_all_products' column in the schema cache",
    }),
    true,
  );
  assert.equal(
    isMissingStorewideCouponColumn({ code: "42501", message: "permission denied" }),
    false,
  );
});

test("calcula desconto unitário e total da linha com arredondamento em centavos", () => {
  assert.equal(applyCouponToUnitPrice(100, 15), 85);
  assert.equal(calculateCouponLineDiscount(100, 2, 15), 30);
  assert.equal(applyCouponToUnitPrice(10, 95), 0.5);
});

test("aplica oferta genérica proporcionalmente às variações", () => {
  assert.equal(applyGenericOfferToVariantPrice(150, 100, 80), 120);
  assert.equal(applyGenericOfferToVariantPrice(150, 100, 100), 150);
});
