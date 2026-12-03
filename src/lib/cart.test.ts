import assert from "node:assert/strict";
import test from "node:test";
import { buildOrderMessage } from "./cart.ts";

test("mensagem do pedido identifica retirada na loja", () => {
  const message = buildOrderMessage({
    sellerName: "Loja Premium",
    items: [],
    total: 0,
    paid: false,
    fulfillmentType: "pickup",
  });

  assert.match(message, /Modalidade: retirada na loja/);
});

test("mensagem do pedido não confunde entrega com retirada", () => {
  const message = buildOrderMessage({
    sellerName: "Loja Premium",
    items: [],
    total: 0,
    paid: false,
    fulfillmentType: "delivery",
  });

  assert.doesNotMatch(message, /Modalidade: retirada na loja/);
});
