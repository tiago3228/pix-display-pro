import assert from "node:assert/strict";
import { test } from "node:test";
import { getStoreVisitPeriodStarts } from "./store-visit-periods.ts";

test("usa a data civil de São Paulo para o dia, semana, mês e ano", () => {
  const periods = getStoreVisitPeriodStarts(new Date("2026-12-04T02:30:00.000Z"));

  // 02:30 UTC ainda é 23:30 do dia anterior em São Paulo.
  assert.deepEqual(periods, {
    today: "2026-12-03T03:00:00.000Z",
    week: "2026-11-30T03:00:00.000Z",
    month: "2026-12-01T03:00:00.000Z",
    year: "2026-01-01T03:00:00.000Z",
  });
});

test("considera segunda-feira o início da semana usando o horário de Brasília", () => {
  const beforeMondayMidnight = getStoreVisitPeriodStarts(new Date("2026-12-07T02:59:59.000Z"));
  const atMondayMidnight = getStoreVisitPeriodStarts(new Date("2026-12-07T03:00:00.000Z"));

  assert.equal(beforeMondayMidnight.week, "2026-11-30T03:00:00.000Z");
  assert.equal(atMondayMidnight.week, "2026-12-07T03:00:00.000Z");
});

test("vira mês e ano à meia-noite de São Paulo, não à meia-noite UTC", () => {
  const beforeNewYear = getStoreVisitPeriodStarts(new Date("2027-01-01T02:59:59.000Z"));
  const atNewYear = getStoreVisitPeriodStarts(new Date("2027-01-01T03:00:00.000Z"));

  assert.equal(beforeNewYear.month, "2026-12-01T03:00:00.000Z");
  assert.equal(beforeNewYear.year, "2026-01-01T03:00:00.000Z");
  assert.equal(atNewYear.month, "2027-01-01T03:00:00.000Z");
  assert.equal(atNewYear.year, "2027-01-01T03:00:00.000Z");
});
