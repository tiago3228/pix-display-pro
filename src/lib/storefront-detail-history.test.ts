import assert from "node:assert/strict";
import { test } from "node:test";
import {
  closeStorefrontProductDetailHistory,
  openStorefrontProductDetailHistory,
  readStorefrontProductDetailHistoryEntry,
  STOREFRONT_PRODUCT_DETAIL_HISTORY_KEY,
} from "./storefront-detail-history.ts";

class FakeHistory {
  state: unknown;
  pushed: unknown[] = [];
  replaced: unknown[] = [];
  backCalls = 0;

  pushState(state: unknown) {
    this.state = state;
    this.pushed.push(state);
  }

  replaceState(state: unknown) {
    this.state = state;
    this.replaced.push(state);
  }

  back() {
    this.backCalls += 1;
  }
}

test("abrir produto cria uma entrada e preserva o estado existente do roteador", () => {
  const history = new FakeHistory();
  history.state = { key: "route-key", __TSR_index: 4 };

  const entry = openStorefrontProductDetailHistory(
    history as unknown as History,
    "/s/minha-loja",
    "product-1",
    840,
  );

  assert.deepEqual(entry, { productId: "product-1", scrollY: 840 });
  assert.equal(history.pushed.length, 1);
  assert.deepEqual(history.state, {
    key: "route-key",
    __TSR_index: 4,
    [STOREFRONT_PRODUCT_DETAIL_HISTORY_KEY]: { productId: "product-1", scrollY: 840 },
  });
});

test("trocar de produto no detalhe atualiza a mesma entrada e mantém a rolagem original", () => {
  const history = new FakeHistory();
  openStorefrontProductDetailHistory(
    history as unknown as History,
    "/s/minha-loja",
    "product-1",
    840,
  );

  const entry = openStorefrontProductDetailHistory(
    history as unknown as History,
    "/s/minha-loja",
    "product-2",
    120,
  );

  assert.deepEqual(entry, { productId: "product-2", scrollY: 840 });
  assert.equal(history.pushed.length, 1);
  assert.equal(history.replaced.length, 1);
  assert.deepEqual(readStorefrontProductDetailHistoryEntry(history.state), entry);
});

test("o Voltar nativo fecha o detalhe apenas quando a entrada pertence ao produto", () => {
  const history = new FakeHistory();
  assert.equal(closeStorefrontProductDetailHistory(history as unknown as History), false);
  assert.equal(history.backCalls, 0);

  openStorefrontProductDetailHistory(
    history as unknown as History,
    "/s/minha-loja",
    "product-1",
    0,
  );
  assert.equal(closeStorefrontProductDetailHistory(history as unknown as History), true);
  assert.equal(history.backCalls, 1);
});

test("ignora marcadores de detalhe incompletos ou inválidos", () => {
  assert.equal(
    readStorefrontProductDetailHistoryEntry({
      [STOREFRONT_PRODUCT_DETAIL_HISTORY_KEY]: { productId: "product-1", scrollY: Number.NaN },
    }),
    null,
  );
  assert.equal(readStorefrontProductDetailHistoryEntry(null), null);
});
