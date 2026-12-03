import { describe, expect, it } from "vitest";
import { installmentLabel } from "./installments";

describe("installmentLabel", () => {
  it("divide R$ 300 em 3x de R$ 100", () => {
    expect(installmentLabel(300, 3)?.replace(/\s/g, " ")).toBe("ou 3x R$ 100,00");
  });
  it("não mostra parcelamento para 1x", () => {
    expect(installmentLabel(300, 1)).toBeNull();
  });
});
