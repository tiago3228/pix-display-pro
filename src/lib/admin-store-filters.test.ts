import assert from "node:assert/strict";
import test from "node:test";
import { matchesAdminStoreSituation } from "./admin-store-filters.ts";

const activeStore = {
  isActive: true,
  trialActive: false,
  subscription: { status: "active" },
};
const inactiveStore = {
  isActive: false,
  trialActive: false,
  subscription: null,
};

test("o filtro de lojas ativas exclui lojas desativadas por padrão", () => {
  assert.equal(matchesAdminStoreSituation(activeStore, "active"), true);
  assert.equal(matchesAdminStoreSituation(inactiveStore, "active"), false);
});

test("lojas desativadas continuam acessíveis por filtro e em Todas", () => {
  assert.equal(matchesAdminStoreSituation(inactiveStore, "inactive"), true);
  assert.equal(matchesAdminStoreSituation(inactiveStore, "all"), true);
});

test("mantém o critério existente para assinaturas pagantes e em teste", () => {
  assert.equal(matchesAdminStoreSituation(activeStore, "paying"), true);
  assert.equal(matchesAdminStoreSituation({ ...activeStore, trialActive: true }, "paying"), false);
  assert.equal(matchesAdminStoreSituation({ ...activeStore, trialActive: true }, "trial"), true);
});
