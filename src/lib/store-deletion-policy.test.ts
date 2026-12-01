import assert from "node:assert/strict";
import { test } from "node:test";
import { hasBlockingProSubscription } from "./store-deletion-policy.ts";

const liveStatuses = ["pending", "active", "authorized", "past_due", "paused"];

for (const status of liveStatuses) {
  test(`bloqueia a exclusão quando o status PRO é ${status}`, () => {
    assert.equal(hasBlockingProSubscription([{ plan: "pro", status }], liveStatuses), true);
  });
}

test("não bloqueia uma assinatura cancelada ou expirada", () => {
  assert.equal(
    hasBlockingProSubscription(
      [
        { plan: "pro", status: "canceled" },
        { plan: "pro", status: "expired" },
      ],
      liveStatuses,
    ),
    false,
  );
});

test("não bloqueia um plano que não seja PRO", () => {
  assert.equal(
    hasBlockingProSubscription([{ plan: "basica", status: "active" }], liveStatuses),
    false,
  );
});
