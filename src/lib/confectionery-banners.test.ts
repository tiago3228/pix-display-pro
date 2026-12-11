import assert from "node:assert/strict";
import { test } from "node:test";
import { getDefaultConfectioneryBanners } from "./confectionery-banners.ts";

test("oferece os dois banners apenas a confeitaria Premium sem personalização", () => {
  const banners = getDefaultConfectioneryBanners({
    isPremium: true,
    category: "Bolos no Pote & Doces",
    hasConfiguredBanners: false,
  });
  assert.equal(banners.length, 2);
  assert.ok(banners.every((banner) => banner.imageUrl.endsWith(".webp")));
});

test("não substitui banner personalizado já configurado", () => {
  assert.deepEqual(
    getDefaultConfectioneryBanners({
      isPremium: true,
      category: "Bolos no Pote & Doces",
      hasConfiguredBanners: true,
    }),
    [],
  );
});

test("não aplica os banners em lojas básicas ou de outros segmentos", () => {
  assert.deepEqual(
    getDefaultConfectioneryBanners({
      isPremium: false,
      category: "Bolos no Pote & Doces",
      hasConfiguredBanners: false,
    }),
    [],
  );
  assert.deepEqual(
    getDefaultConfectioneryBanners({
      isPremium: true,
      category: "Roupas",
      hasConfiguredBanners: false,
    }),
    [],
  );
});
