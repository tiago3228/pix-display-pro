import assert from "node:assert/strict";
import test from "node:test";
import {
  assertMercadoPagoStoreOwner,
  assertRealBrazilianMercadoPagoAccount,
  canEnableStoreMercadoPago,
  mercadoPagoEnabledUpdate,
  mercadoPagoSetupStep,
} from "./mercadopago-settings.ts";
import {
  encryptMarketplaceSecret,
  decryptMarketplaceSecret,
} from "./mercadopago-marketplace.server.ts";

test("somente o proprietário pode configurar a conta da própria loja", () => {
  assert.doesNotThrow(() => assertMercadoPagoStoreOwner("owner-a", "owner-a"));
  assert.throws(() => assertMercadoPagoStoreOwner("owner-a", "owner-b"));
  assert.throws(() => assertMercadoPagoStoreOwner(null, "owner-a"));
});

test("configuração de vendas aceita somente uma conta real do Brasil", () => {
  assert.doesNotThrow(() =>
    assertRealBrazilianMercadoPagoAccount({ isTestUser: false, siteId: "MLB" }),
  );
  assert.throws(() => assertRealBrazilianMercadoPagoAccount({ isTestUser: true, siteId: "MLB" }));
  assert.throws(() => assertRealBrazilianMercadoPagoAccount({ isTestUser: false, siteId: "MLA" }));
  assert.throws(() => assertRealBrazilianMercadoPagoAccount({ isTestUser: false }));
});

test("desativar e reativar não apaga as credenciais salvas", () => {
  const saved = {
    payments_enabled: true,
    access_token_ciphertext: "encrypted-token-fixture",
    webhook_secret_ciphertext: "encrypted-webhook-fixture",
    setup_complete: true,
  };
  const disabled = { ...saved, ...mercadoPagoEnabledUpdate(false) };
  assert.equal(disabled.payments_enabled, false);
  assert.equal(disabled.access_token_ciphertext, "encrypted-token-fixture");
  assert.equal(disabled.webhook_secret_ciphertext, "encrypted-webhook-fixture");
  assert.equal(disabled.setup_complete, true);
  assert.deepEqual({ ...disabled, ...mercadoPagoEnabledUpdate(true) }, saved);
});

test("assistente avança somente após cada chave ser salva e permite retomar", () => {
  const initial = {
    method: "credentials" as const,
    hasAccessToken: false,
    hasWebhookSecret: false,
    setupComplete: false,
  };
  assert.equal(mercadoPagoSetupStep(initial), "access-token");
  assert.equal(mercadoPagoSetupStep({ ...initial, hasAccessToken: true }), "webhook");
  assert.equal(
    mercadoPagoSetupStep({ ...initial, hasAccessToken: true, hasWebhookSecret: true }),
    "review",
  );
  assert.equal(
    mercadoPagoSetupStep({
      ...initial,
      hasAccessToken: true,
      hasWebhookSecret: true,
      setupComplete: true,
    }),
    "complete",
  );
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
  process.env["MERCADOPAGO_MARKETPLACE_ENCRYPTION_KEY"] =
    "test-only-encryption-fixture-not-a-provider-key";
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
