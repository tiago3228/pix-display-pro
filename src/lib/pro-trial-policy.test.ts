import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_PROMO_PRO_PRICE,
  getAccountLockedProPrice,
  getAccountTrialEnd,
  getRemainingTrialDays,
  PRO_ACCOUNT_TRIAL_DAYS,
  PRO_RECURRING_CONSENT_VERSION,
} from "./pro-trial-policy.ts";

const pricingWithWindow = {
  basePrice: 29.9,
  price: 29.9,
  promoPrice: 19.9,
  promoActive: false,
  promoStartsAt: "2026-12-01T00:00:00.000Z",
  promoEndsAt: "2026-12-10T23:59:59.999Z",
};

test("define as constantes da política PRO", () => {
  assert.equal(PRO_ACCOUNT_TRIAL_DAYS, 30);
  assert.equal(DEFAULT_PROMO_PRO_PRICE, 19.9);
  assert.equal(PRO_RECURRING_CONSENT_VERSION, "pro-trial-card-2026-12");
});

test("calcula o fim do trial exatamente 30 dias após a criação", () => {
  assert.equal(
    getAccountTrialEnd("2026-12-01T10:15:30.000Z"),
    "2026-12-31T10:15:30.000Z",
  );
  assert.equal(
    getAccountTrialEnd(new Date("2026-01-31T12:00:00.000Z")),
    "2026-03-02T12:00:00.000Z",
  );
});

test("retorna null para data de criação inválida", () => {
  assert.equal(getAccountTrialEnd("data inválida"), null);
  assert.equal(getAccountTrialEnd(new Date(Number.NaN)), null);
});

test("arredonda para cima os dias positivos restantes do trial", () => {
  const now = new Date("2026-12-01T00:00:00.000Z");

  assert.equal(getRemainingTrialDays("2026-12-01T00:00:01.000Z", now), 1);
  assert.equal(getRemainingTrialDays("2026-12-02T00:00:00.000Z", now), 1);
  assert.equal(getRemainingTrialDays("2026-12-02T00:00:00.001Z", now), 2);
});

test("retorna zero para trial nulo, inválido, expirado ou relógio inválido", () => {
  assert.equal(getRemainingTrialDays(null, new Date("2026-12-01T00:00:00.000Z")), 0);
  assert.equal(getRemainingTrialDays("inválida", new Date("2026-12-01T00:00:00.000Z")), 0);
  assert.equal(
    getRemainingTrialDays("2026-12-01T00:00:00.000Z", new Date("2026-12-01T00:00:00.000Z")),
    0,
  );
  assert.equal(
    getRemainingTrialDays("2026-11-30T23:59:59.999Z", new Date("2026-12-01T00:00:00.000Z")),
    0,
  );
  assert.equal(getRemainingTrialDays("2026-12-02T00:00:00.000Z", new Date(Number.NaN)), 0);
});

test("trava o preço PRO quando a conta foi criada dentro da janela, mesmo encerrada", () => {
  assert.equal(
    getAccountLockedProPrice("2026-12-05T12:00:00.000Z", pricingWithWindow),
    DEFAULT_PROMO_PRO_PRICE,
  );
  assert.equal(
    getAccountLockedProPrice("2026-12-01T00:00:00.000Z", pricingWithWindow),
    DEFAULT_PROMO_PRO_PRICE,
  );
  assert.equal(
    getAccountLockedProPrice("2026-12-10T23:59:59.999Z", pricingWithWindow),
    DEFAULT_PROMO_PRO_PRICE,
  );
});

test("retorna preço base para conta criada fora da janela promocional", () => {
  assert.equal(
    getAccountLockedProPrice("2026-11-30T23:59:59.999Z", pricingWithWindow),
    pricingWithWindow.basePrice,
  );
  assert.equal(
    getAccountLockedProPrice("2026-12-11T00:00:00.000Z", pricingWithWindow),
    pricingWithWindow.basePrice,
  );
});

test("sem limites explícitos, exige campanha ativa e preço promocional exato", () => {
  const noWindow = { ...pricingWithWindow, promoStartsAt: null, promoEndsAt: null };

  assert.equal(
    getAccountLockedProPrice("2026-12-05T12:00:00.000Z", {
      ...noWindow,
      promoActive: true,
      promoPrice: DEFAULT_PROMO_PRO_PRICE,
    }),
    DEFAULT_PROMO_PRO_PRICE,
  );
  assert.equal(
    getAccountLockedProPrice("2026-12-05T12:00:00.000Z", {
      ...noWindow,
      promoActive: false,
      promoPrice: DEFAULT_PROMO_PRO_PRICE,
    }),
    noWindow.basePrice,
  );
  assert.equal(
    getAccountLockedProPrice("2026-12-05T12:00:00.000Z", {
      ...noWindow,
      promoActive: true,
      promoPrice: 20,
    }),
    noWindow.basePrice,
  );
});

test("retorna preço base para datas inválidas ou janela explícita incompleta/inválida", () => {
  assert.equal(getAccountLockedProPrice("inválida", pricingWithWindow), pricingWithWindow.basePrice);
  assert.equal(
    getAccountLockedProPrice("2026-12-05T12:00:00.000Z", {
      ...pricingWithWindow,
      promoEndsAt: null,
    }),
    pricingWithWindow.basePrice,
  );
  assert.equal(
    getAccountLockedProPrice("2026-12-05T12:00:00.000Z", {
      ...pricingWithWindow,
      promoStartsAt: "inválida",
    }),
    pricingWithWindow.basePrice,
  );
});
