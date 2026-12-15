import assert from "node:assert/strict";
import { test } from "node:test";
import { matchesStoreDeletionSlugConfirmation } from "./store-deletion-confirmation.ts";

test("aceita o identificador correto da loja, ignorando espaços e caixa", () => {
  assert.equal(matchesStoreDeletionSlugConfirmation("  doces-ti ", "doces-ti"), true);
  assert.equal(matchesStoreDeletionSlugConfirmation("DOCES-TI", "doces-ti"), true);
});

test("não aceita o nome da loja nem o identificador de outra loja", () => {
  assert.equal(matchesStoreDeletionSlugConfirmation("Doces TI", "doces-ti"), false);
  assert.equal(matchesStoreDeletionSlugConfirmation("use-valen", "doces-ti"), false);
});

test("não libera a exclusão quando o identificador da loja está vazio", () => {
  assert.equal(matchesStoreDeletionSlugConfirmation("", "  "), false);
});
