import assert from "node:assert/strict";
import test from "node:test";
import type { DigitalProductView } from "./digital-products.functions";
import type { Storefront } from "./storefront.functions";
import { createPublicStorefrontLoader } from "./storefront-page-loader.ts";

function storefront(slug: string, isPremium = false): Storefront {
  return { store: { slug, is_premium: isPremium } } as unknown as Storefront;
}

test("inclui os softwares publicados nos dados da vitrine de Informática", async () => {
  const product = { id: "software-1", product_type: "software" } as DigitalProductView;
  let catalogRequests = 0;
  const loadStorefront = createPublicStorefrontLoader({
    getStorefront: async () => storefront("ti"),
    listPublicDigitalProducts: async () => {
      catalogRequests += 1;
      return [product];
    },
  });

  const result = await loadStorefront("ti");

  assert.equal(catalogRequests, 1);
  assert.deepEqual(result?.digitalProducts, [product]);
});

test("vitrines de outros segmentos recebem uma lista vazia sem consultar o catálogo digital", async () => {
  let catalogRequests = 0;
  const loadStorefront = createPublicStorefrontLoader({
    getStorefront: async () => storefront("camisas"),
    listPublicDigitalProducts: async () => {
      catalogRequests += 1;
      return [];
    },
  });

  const result = await loadStorefront("camisas");

  assert.equal(catalogRequests, 0);
  assert.deepEqual(result?.digitalProducts, []);
});

test("mantém a vitrine acessível se a consulta do catálogo falhar", async () => {
  const originalConsoleError = console.error;
  console.error = () => undefined;
  try {
    const loadStorefront = createPublicStorefrontLoader({
      getStorefront: async () => storefront("ti"),
      listPublicDigitalProducts: async () => {
        throw new Error("catalog unavailable");
      },
    });

    const result = await loadStorefront("ti");

    assert.deepEqual(result?.digitalProducts, []);
  } finally {
    console.error = originalConsoleError;
  }
});

test("carrega seções públicas em uma vitrine Premium", async () => {
  const sections = [{ key: "portfolio", sortOrder: 1, content: { title: "Projetos" } }];
  let requestedSlug = "";
  const loadStorefront = createPublicStorefrontLoader({
    getStorefront: async () => storefront("moda", true),
    listPublicDigitalProducts: async () => [],
    getPremiumSections: async (slug) => {
      requestedSlug = slug;
      return sections;
    },
  });

  const result = await loadStorefront("moda");

  assert.equal(requestedSlug, "moda");
  assert.deepEqual(result?.premiumSections, sections);
});

test("mantém a vitrine Premium acessível se a consulta de seções falhar", async () => {
  const originalConsoleError = console.error;
  console.error = () => undefined;
  try {
    const loadStorefront = createPublicStorefrontLoader({
      getStorefront: async () => storefront("doces-ti", true),
      listPublicDigitalProducts: async () => [],
      getPremiumSections: async () => {
        throw new Error("optional sections unavailable");
      },
    });

    const result = await loadStorefront("doces-ti");

    assert.equal(result?.store.slug, "doces-ti");
    assert.deepEqual(result?.premiumSections, []);
  } finally {
    console.error = originalConsoleError;
  }
});

test("não consulta seções Premium em uma vitrine Básica", async () => {
  let sectionRequests = 0;
  const loadStorefront = createPublicStorefrontLoader({
    getStorefront: async () => storefront("camisas"),
    listPublicDigitalProducts: async () => [],
    getPremiumSections: async () => {
      sectionRequests += 1;
      return [];
    },
  });

  const result = await loadStorefront("camisas");

  assert.equal(sectionRequests, 0);
  assert.deepEqual(result?.premiumSections, []);
});
