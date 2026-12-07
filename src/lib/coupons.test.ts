import assert from "node:assert/strict";
import { test } from "node:test";
import {
  COUPON_DISCOUNT_PRESETS,
  applyCouponToUnitPrice,
  applyGenericOfferToVariantPrice,
  calculateCouponLineDiscount,
  hasCouponPremiumAccess,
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

test("calcula desconto unitário e total da linha com arredondamento em centavos", () => {
  assert.equal(applyCouponToUnitPrice(100, 15), 85);
  assert.equal(calculateCouponLineDiscount(100, 2, 15), 30);
  assert.equal(applyCouponToUnitPrice(10, 95), 0.5);
});

test("aplica oferta genérica proporcionalmente às variações", () => {
  assert.equal(applyGenericOfferToVariantPrice(150, 100, 80), 120);
  assert.equal(applyGenericOfferToVariantPrice(150, 100, 100), 150);
});
