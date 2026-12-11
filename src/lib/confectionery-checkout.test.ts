import assert from "node:assert/strict";
import { test } from "node:test";
import { validateConfectioneryCustomerContact } from "./confectionery-checkout.ts";

test("exige nome do cliente", () => {
  assert.equal(
    validateConfectioneryCustomerContact("   ", "11987654321"),
    "Informe seu nome para finalizar o pedido.",
  );
});

test("exige WhatsApp com DDD", () => {
  assert.equal(
    validateConfectioneryCustomerContact("Ana", "987654321"),
    "Informe um WhatsApp válido com DDD.",
  );
});

test("aceita telefone nacional formatado com DDD", () => {
  assert.equal(validateConfectioneryCustomerContact("Ana", "(11) 98765-4321"), null);
});

test("aceita telefone com código do Brasil", () => {
  assert.equal(validateConfectioneryCustomerContact("Ana", "+55 (11) 98765-4321"), null);
});

test("aceita telefone fixo ou celular com dez ou onze dígitos nacionais", () => {
  assert.equal(validateConfectioneryCustomerContact("Ana", "11 2345-6789"), null);
  assert.equal(validateConfectioneryCustomerContact("Ana", "11 98765-4321"), null);
});
