import { createHmac, timingSafeEqual } from "node:crypto";

export type MercadoPagoSignatureResult = "ok" | "invalid" | "missing-secret" | "stale";

/** Shared verification for platform billing and each seller's signing key. */
export function verifyMercadoPagoSignature(input: {
  signature: string | null;
  requestId: string;
  dataId: string | null;
  secret: string | null | undefined;
  now?: number;
}): MercadoPagoSignatureResult {
  if (!input.secret) return "missing-secret";
  if (!input.signature) return "invalid";
  const parts = Object.fromEntries(
    input.signature.split(",").map((chunk) => {
      const [key, ...rest] = chunk.split("=");
      return [(key ?? "").trim(), rest.join("=").trim()];
    }),
  ) as { ts?: string; v1?: string };
  if (!parts.ts || !parts.v1) return "invalid";
  const manifest = `id:${(input.dataId ?? "").toLowerCase()};request-id:${input.requestId};ts:${parts.ts};`;
  const expected = createHmac("sha256", input.secret).update(manifest).digest("hex");
  const actual = Buffer.from(parts.v1);
  const wanted = Buffer.from(expected);
  if (actual.length !== wanted.length || !timingSafeEqual(wanted, actual)) return "invalid";
  const raw = Number(parts.ts);
  if (!Number.isFinite(raw)) return "invalid";
  const seconds = raw > 1e12 ? raw / 1000 : raw;
  if (Math.abs((input.now ?? Date.now()) / 1000 - seconds) > 300) return "stale";
  return "ok";
}
