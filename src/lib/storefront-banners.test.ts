import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isMissingBannerDurationColumn } from "./storefront-banners.ts";

describe("isMissingBannerDurationColumn", () => {
  it("reconhece coluna ausente retornada pelo Postgres", () => {
    assert.equal(
      isMissingBannerDurationColumn({
        code: "42703",
        message: 'column "duration_seconds" does not exist',
      }),
      true,
    );
  });

  it("reconhece coluna ausente no cache do PostgREST", () => {
    assert.equal(
      isMissingBannerDurationColumn({
        code: "PGRST204",
        message: "Could not find duration_seconds in the schema cache",
      }),
      true,
    );
  });

  it("não aciona fallback para erros sem relação com a coluna de duração", () => {
    assert.equal(
      isMissingBannerDurationColumn({ code: "42501", message: "permission denied" }),
      false,
    );
  });
});
