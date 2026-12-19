import assert from "node:assert/strict";
import test from "node:test";
import { normalizeExpenseAmounts, parseBrazilianMoney, todayInSaoPaulo } from "./store-expenses.ts";

test("calcula o total a partir do valor unitário e da quantidade", () => {
  assert.deepEqual(normalizeExpenseAmounts({ quantity: 10, unitAmount: 12.5 }), {
    quantity: 10,
    unitAmount: 12.5,
    totalAmount: 125,
  });
});

test("calcula o valor unitário a partir do total e preserva o total informado", () => {
  assert.deepEqual(normalizeExpenseAmounts({ quantity: 4, totalAmount: 101 }), {
    quantity: 4,
    unitAmount: 25.25,
    totalAmount: 101,
  });
});

test("o total prevalece se os dois valores forem enviados", () => {
  assert.deepEqual(normalizeExpenseAmounts({ quantity: 5, unitAmount: 20, totalAmount: 90 }), {
    quantity: 5,
    unitAmount: 18,
    totalAmount: 90,
  });
});

test("quantidade ausente usa uma unidade", () => {
  assert.deepEqual(normalizeExpenseAmounts({ unitAmount: 7.35 }), {
    quantity: 1,
    unitAmount: 7.35,
    totalAmount: 7.35,
  });
});

test("arredonda o valor unitário derivado sem alterar o total autoritativo", () => {
  assert.deepEqual(normalizeExpenseAmounts({ quantity: 3, totalAmount: 10 }), {
    quantity: 3,
    unitAmount: 3.33,
    totalAmount: 10,
  });
});

test("exige ao menos um valor monetário positivo", () => {
  assert.throws(() => normalizeExpenseAmounts({ quantity: 2 }), /Informe o valor/);
  assert.throws(() => normalizeExpenseAmounts({ totalAmount: 0 }), /maior que zero/);
  assert.throws(() => normalizeExpenseAmounts({ unitAmount: -1 }), /maior que zero/);
});

test("rejeita quantidades inválidas", () => {
  assert.throws(() => normalizeExpenseAmounts({ quantity: 0, unitAmount: 1 }), /quantidade/);
  assert.throws(() => normalizeExpenseAmounts({ quantity: 1.5, unitAmount: 1 }), /quantidade/);
  assert.throws(() => normalizeExpenseAmounts({ quantity: 10_001, unitAmount: 1 }), /quantidade/);
});

test("interpreta moeda brasileira e rejeita entrada malformada", () => {
  assert.equal(parseBrazilianMoney("12,50"), 12.5);
  assert.equal(parseBrazilianMoney("1.234,56"), 1234.56);
  assert.equal(parseBrazilianMoney("1234.56"), 1234.56);
  assert.equal(parseBrazilianMoney("1,234.56"), null);
  assert.equal(parseBrazilianMoney("0"), null);
});

test("usa America/Sao_Paulo para obter a data corrente", () => {
  assert.equal(todayInSaoPaulo(new Date("2026-12-19T02:00:00.000Z")), "2026-12-18");
});
