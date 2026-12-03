import assert from "node:assert/strict";
import test from "node:test";
import { INSTALL_AUTO_PROMPT_LIMIT, shouldShowAutomaticInstallPrompt } from "./install-app.ts";

test("shows the automatic install prompt fewer than two times", () => {
  assert.equal(INSTALL_AUTO_PROMPT_LIMIT, 2);
  assert.equal(shouldShowAutomaticInstallPrompt(0), true);
  assert.equal(shouldShowAutomaticInstallPrompt(1), true);
  assert.equal(shouldShowAutomaticInstallPrompt(2), false);
  assert.equal(shouldShowAutomaticInstallPrompt(20), false);
});

test("fails closed for invalid automatic prompt counters", () => {
  assert.equal(shouldShowAutomaticInstallPrompt(-1), false);
  assert.equal(shouldShowAutomaticInstallPrompt(0.5), false);
  assert.equal(shouldShowAutomaticInstallPrompt(Number.NaN), false);
});
