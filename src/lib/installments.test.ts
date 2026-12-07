import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { installmentLabel } from "./installments.ts";

describe("installmentLabel", () => {
  it("divide R$ 300 em até 3x de R$ 100", () => {
    assert.equal(installmentLabel(300, 3)?.replace(/\s/g, " "), "ou até 3x R$ 100,00");
  });
  it("não mostra parcelamento para 1x", () => {
    assert.equal(installmentLabel(300, 1), null);
  });
});
