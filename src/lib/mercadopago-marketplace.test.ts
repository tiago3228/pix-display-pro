import assert from "node:assert/strict";
import test from "node:test";
import {
  createOAuthState,
  hashOAuthState,
  isMarketplaceCardEligible,
  isOAuthStateExpired,
  marketplaceActivationEnabled,
  oauthStateExpiresAt,
} from "./mercadopago-marketplace.server.ts";

test("cartão exige Premium e uma das três categorias exatas", () => {
  assert.equal(isMarketplaceCardEligible({ isPremium: true, category: "Roupas" }), true);
  assert.equal(isMarketplaceCardEligible({ isPremium: true, category: "Roupas Esportivas" }), true);
  assert.equal(
    isMarketplaceCardEligible({ isPremium: true, category: "Roupas de Treino / Academia" }),
    true,
  );
  assert.equal(isMarketplaceCardEligible({ isPremium: false, category: "Roupas" }), false);
  assert.equal(isMarketplaceCardEligible({ isPremium: true, category: "Informática" }), false);
  assert.equal(isMarketplaceCardEligible({ isPremium: true, category: "Pizzaria" }), false);
  assert.equal(
    isMarketplaceCardEligible({ isPremium: true, category: "Roupas e acessórios" }),
    false,
  );
});

test("state OAuth é aleatório, hash não expõe o valor e expira", () => {
  const state = createOAuthState();
  assert.ok(state.length >= 32);
  assert.notEqual(hashOAuthState(state), state);
  assert.equal(isOAuthStateExpired(oauthStateExpiresAt(Date.now() - 11 * 60 * 1000)), true);
  assert.equal(isOAuthStateExpired(oauthStateExpiresAt()), false);
});

test("checkout Marketplace permanece bloqueado sem as duas flags de ativação", () => {
  const enabled = process.env["MERCADOPAGO_MARKETPLACE_ENABLED"];
  const verified = process.env["MERCADOPAGO_MARKETPLACE_RPC_VERIFIED"];
  delete process.env["MERCADOPAGO_MARKETPLACE_ENABLED"];
  delete process.env["MERCADOPAGO_MARKETPLACE_RPC_VERIFIED"];
  assert.equal(marketplaceActivationEnabled(), false);
  if (enabled === undefined) delete process.env["MERCADOPAGO_MARKETPLACE_ENABLED"];
  else process.env["MERCADOPAGO_MARKETPLACE_ENABLED"] = enabled;
  if (verified === undefined) delete process.env["MERCADOPAGO_MARKETPLACE_RPC_VERIFIED"];
  else process.env["MERCADOPAGO_MARKETPLACE_RPC_VERIFIED"] = verified;
});
