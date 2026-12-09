import assert from "node:assert/strict";
import test from "node:test";
import { assertMercadoPagoStoreOwner, canEnableStoreMercadoPago, mercadoPagoSetupStep } from "./mercadopago-settings.ts";
import { encryptMarketplaceSecret, decryptMarketplaceSecret } from "./mercadopago-marketplace.server.ts";

test("somente o proprietário pode configurar a conta da própria loja", () => {
  assert.doesNotThrow(() => assertMercadoPagoStoreOwner("owner-a", "owner-a"));
  assert.throws(() => assertMercadoPagoStoreOwner("owner-a", "owner-b"));
  assert.throws(() => assertMercadoPagoStoreOwner(null, "owner-a"));
});

test("assistente avança somente após cada chave ser salva e permite retomar", () => {
  const initial = { method: "credentials" as const, hasAccessToken: false, hasWebhookSecret: false, setupComplete: false };
  assert.equal(mercadoPagoSetupStep(initial), "access-token");
  assert.equal(mercadoPagoSetupStep({ ...initial, hasAccessToken: true }), "webhook");
  assert.equal(mercadoPagoSetupStep({ ...initial, hasAccessToken: true, hasWebhookSecret: true }), "review");
  assert.equal(mercadoPagoSetupStep({ ...initial, hasAccessToken: true, hasWebhookSecret: true, setupComplete: true }), "complete");
});

test("ativação exige conta conectada, conclusão, elegibilidade e liberação do checkout", () => {
  const ready = { connected: true, setupComplete: true, eligible: true, platformReady: true };
  assert.equal(canEnableStoreMercadoPago(ready), true);
  assert.equal(canEnableStoreMercadoPago({ ...ready, connected: false }), false);
  assert.equal(canEnableStoreMercadoPago({ ...ready, setupComplete: false }), false);
  assert.equal(canEnableStoreMercadoPago({ ...ready, eligible: false }), false);
  assert.equal(canEnableStoreMercadoPago({ ...ready, platformReady: false }), false);
});

test("criptografia de credenciais não depende de Client ID/Secret e detecta adulteração", () => {
  const prior = process.env["MERCADOPAGO_MARKETPLACE_ENCRYPTION_KEY"];
  // Fixed test fixture, never saved as an app/provider credential.
  process.env["MERCADOPAGO_MARKETPLACE_ENCRYPTION_KEY"] = "test-only-encryption-fixture-not-a-provider-key";
  try {
    const value = "test-only-seller-credential";
    const ciphertext = encryptMarketplaceSecret(value);
    assert.notEqual(ciphertext, value);
    assert.equal(ciphertext.includes(value), false);
    assert.equal(decryptMarketplaceSecret(ciphertext), value);
    assert.notEqual(encryptMarketplaceSecret(value), ciphertext);
    const pieces = ciphertext.split(".");
    const encrypted = pieces[2];
    assert.ok(encrypted);
    pieces[2] = `${encrypted[0] === "A" ? "B" : "A"}${encrypted.slice(1)}`;
    assert.throws(() => decryptMarketplaceSecret(pieces.join(".")));
  } finally {
    if (prior === undefined) delete process.env["MERCADOPAGO_MARKETPLACE_ENCRYPTION_KEY"];
    else process.env["MERCADOPAGO_MARKETPLACE_ENCRYPTION_KEY"] = prior;
  }
});