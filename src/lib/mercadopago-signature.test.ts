import assert from "node:assert/strict";
import test from "node:test";
import { createHmac } from "node:crypto";
import { verifyMercadoPagoSignature } from "./mercadopago-signature.server.ts";

const now = 1_800_000_000_000;
const sellerKey = "seller-a-test-fixture-only";
const requestId = "request-fixture";
const dataId = "123456789";
function signature(secret: string, ts = String(now / 1000)): string {
  const hash = createHmac("sha256", secret)
    .update(`id:${dataId};request-id:${requestId};ts:${ts};`)
    .digest("hex");
  return `ts=${ts},v1=${hash}`;
}

test("notificação de uma loja exige a chave dessa loja, não de outro proprietário", () => {
  const input = { signature: signature(sellerKey), requestId, dataId, secret: sellerKey, now };
  assert.equal(verifyMercadoPagoSignature(input), "ok");
  assert.equal(
    verifyMercadoPagoSignature({ ...input, secret: "seller-b-test-fixture-only" }),
    "invalid",
  );
  assert.equal(verifyMercadoPagoSignature({ ...input, secret: null }), "missing-secret");
});

test("assinatura ausente, identificador alterado ou replay antigo é rejeitado", () => {
  const input = { signature: signature(sellerKey), requestId, dataId, secret: sellerKey, now };
  assert.equal(verifyMercadoPagoSignature({ ...input, signature: null }), "invalid");
  assert.equal(verifyMercadoPagoSignature({ ...input, dataId: "987654321" }), "invalid");
  assert.equal(
    verifyMercadoPagoSignature({
      ...input,
      signature: signature(sellerKey, String(now / 1000 - 301)),
    }),
    "stale",
  );
});
