import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isMissingBannerCtaVisibilityColumn,
  isMissingBannerDurationColumn,
} from "./storefront-banners.ts";

describe("banner optional-column compatibility", () => {
  it("recognizes a missing duration column reported by Postgres", () => {
    assert.equal(
      isMissingBannerDurationColumn({
        code: "42703",
        message: 'column "duration_seconds" does not exist',
      }),
      true,
    );
  });

  it("recognizes a missing duration column in the PostgREST schema cache", () => {
    assert.equal(
      isMissingBannerDurationColumn({
        code: "PGRST204",
        message: "Could not find duration_seconds in the schema cache",
      }),
      true,
    );
  });

  it("recognizes a missing CTA visibility column", () => {
    assert.equal(
      isMissingBannerCtaVisibilityColumn({
        code: "42703",
        message: 'column "cta_visible" does not exist',
      }),
      true,
    );
  });

  it("recognizes CTA visibility missing from the PostgREST cache", () => {
    assert.equal(
      isMissingBannerCtaVisibilityColumn({
        code: "PGRST204",
        message: "Could not find cta_visible in the schema cache",
      }),
      true,
    );
  });

  it("does not treat unrelated errors as a missing optional column", () => {
    const error = { code: "42501", message: "permission denied" };
    assert.equal(isMissingBannerDurationColumn(error), false);
    assert.equal(isMissingBannerCtaVisibilityColumn(error), false);
  });
});
