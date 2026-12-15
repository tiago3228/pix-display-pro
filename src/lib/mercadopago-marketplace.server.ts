import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { isFashionStoreCategory } from "./store-niche.ts";
import { resolveBaseUrl } from "./mercadopago.server.ts";

const API = "https://api.mercadopago.com";
const AUTHORIZATION_URL = "https://auth.mercadopago.com.br/authorization";
const OAUTH_TOKEN_PATH = "/oauth/token";
const STATE_TTL_MS = 10 * 60 * 1000;
const TOKEN_REFRESH_MARGIN_MS = 60 * 60 * 1000;

export const MARKETPLACE_CARD_METHOD = "mercadopago_card" as const;
export const MARKETPLACE_WEBHOOK_PATH = "/api/public/webhooks/mercadopago";

export type MarketplaceStore = {
  id?: string;
  category: string | null | undefined;
  isPremium: boolean;
};

export type MarketplaceConnectionPublic = {
  connected: boolean;
  merchantId: string | null;
  nickname: string | null;
  status: "connected" | "revoked" | "expired" | "error" | "disconnected";
};

type MarketplaceConfig = {
  clientId: string;
  clientSecret: string;
  encryptionKey: string;
  redirectUri: string;
};

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  user_id?: number | string;
  public_key?: string;
  live_mode?: boolean;
  expires_in?: number;
  scope?: string;
  token_type?: string;
};

type PreferenceResponse = {
  id: string;
  init_point?: string;
  sandbox_init_point?: string;
  external_reference?: string;
};

export function isMarketplaceCardEligible(store: MarketplaceStore): boolean {
  return store.isPremium && isFashionStoreCategory(store.category);
}

export function marketplaceActivationEnabled(): boolean {
  return (
    process.env["MERCADOPAGO_MARKETPLACE_ENABLED"] === "true" &&
    process.env["MERCADOPAGO_MARKETPLACE_RPC_VERIFIED"] === "true"
  );
}

export function marketplaceConfig(): MarketplaceConfig {
  const config = {
    clientId: process.env["MERCADOPAGO_MARKETPLACE_CLIENT_ID"] ?? "",
    clientSecret: process.env["MERCADOPAGO_MARKETPLACE_CLIENT_SECRET"] ?? "",
    encryptionKey: process.env["MERCADOPAGO_MARKETPLACE_ENCRYPTION_KEY"] ?? "",
    redirectUri: process.env["MERCADOPAGO_MARKETPLACE_REDIRECT_URI"] ?? "",
  };
  const missing = Object.entries(config)
    .filter(([, value]) => !value)
    .map(([name]) => name);
  if (missing.length)
    throw new Error(`MERCADOPAGO_MARKETPLACE_CONFIG_MISSING:${missing.join(",")}`);
  return config;
}

function encryptionKey(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function storeEncryptionKey(): Buffer {
  const value = process.env["MERCADOPAGO_MARKETPLACE_ENCRYPTION_KEY"];
  if (!value) throw new Error("A proteção das chaves Mercado Pago ainda não está configurada.");
  return encryptionKey(value);
}

export function encryptMarketplaceSecret(value: string): string {
  const key = storeEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, ciphertext].map((part) => part.toString("base64url")).join(".");
}

export function decryptMarketplaceSecret(value: string): string {
  const [ivRaw, tagRaw, ciphertextRaw] = value.split(".");
  if (!ivRaw || !tagRaw || !ciphertextRaw) throw new Error("MARKETPLACE_SECRET_INVALID");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    storeEncryptionKey(),
    Buffer.from(ivRaw, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(tagRaw, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextRaw, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export function hashOAuthState(state: string): string {
  return createHash("sha256").update(state, "utf8").digest("hex");
}

export function createOAuthState(): string {
  return randomBytes(32).toString("base64url");
}

export function oauthStateExpiresAt(now = Date.now()): string {
  return new Date(now + STATE_TTL_MS).toISOString();
}

export function isOAuthStateExpired(expiresAt: string, now = Date.now()): boolean {
  return new Date(expiresAt).getTime() <= now;
}

export function buildMarketplaceAuthorizationUrl(state: string): string {
  const config = marketplaceConfig();
  const url = new URL(AUTHORIZATION_URL);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("platform_id", "mp");
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("state", state);
  return url.toString();
}

async function marketplaceFetch<T>(
  path: string,
  input: { accessToken?: string; method?: string; body?: unknown; idempotencyKey?: string } = {},
): Promise<T> {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (input.accessToken) headers.set("Authorization", `Bearer ${input.accessToken}`);
  if (input.idempotencyKey) headers.set("X-Idempotency-Key", input.idempotencyKey);
  const request: RequestInit = { method: input.method ?? "GET", headers };
  if (input.body !== undefined) request.body = JSON.stringify(input.body);
  const response = await fetch(`${API}${path}`, request);
  const text = await response.text();
  let body: unknown = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = {};
  }
  if (!response.ok) {
    const details = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    // Only log provider error codes, never credentials or the raw OAuth response.
    console.error("[mercadopago-marketplace] request failed", {
      path,
      status: response.status,
      error:
        typeof details["error"] === "string"
          ? details["error"].replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80)
          : "unknown",
    });
    if (response.status === 401)
      throw new Error("Access Token inválido ou revogado. Confira a chave no Mercado Pago.");
    if (response.status === 403)
      throw new Error(
        "Mercado Pago recusou o acesso. Confira a verificação da conta e a ativação das credenciais.",
      );
    throw new Error(`MERCADOPAGO_MARKETPLACE_${response.status}`);
  }
  return body as T;
}

export async function exchangeMarketplaceAuthorizationCode(code: string): Promise<TokenResponse> {
  const config = marketplaceConfig();
  return marketplaceFetch<TokenResponse>(OAUTH_TOKEN_PATH, {
    method: "POST",
    body: {
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: config.redirectUri,
    },
  });
}

export async function refreshMarketplaceToken(refreshToken: string): Promise<TokenResponse> {
  const config = marketplaceConfig();
  return marketplaceFetch<TokenResponse>(OAUTH_TOKEN_PATH, {
    method: "POST",
    body: {
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    },
  });
}

export function isMarketplaceTokenStale(
  expiresAt: string | null | undefined,
  now = Date.now(),
): boolean {
  return !expiresAt || new Date(expiresAt).getTime() <= now + TOKEN_REFRESH_MARGIN_MS;
}

export async function fetchMarketplaceUser(
  accessToken: string,
): Promise<{ id: string; nickname?: string; siteId?: string; isTestUser: boolean }> {
  const user = await marketplaceFetch<{
    id?: number | string;
    nickname?: string;
    site_id?: string;
    tags?: string[];
  }>("/users/me", {
    accessToken,
  });
  if (user.id === undefined) throw new Error("MERCADOPAGO_MARKETPLACE_USER_MISSING");
  return {
    id: String(user.id),
    ...(user.nickname ? { nickname: user.nickname } : {}),
    ...(user.site_id ? { siteId: user.site_id } : {}),
    isTestUser: user.tags?.includes("test_user") ?? false,
  };
}

export function marketplaceWebhookUrl(): string {
  return `${resolveBaseUrl(null)}${MARKETPLACE_WEBHOOK_PATH}`;
}

export async function createMarketplacePreference(input: {
  storeId: string;
  accessToken: string;
  externalReference: string;
  idempotencyKey: string;
  title: string;
  items: { id: string; title: string; quantity: number; unitPrice: number }[];
  total: number;
  payerEmail?: string | null;
  backUrls: { success: string; pending: string; failure: string };
}): Promise<PreferenceResponse> {
  return marketplaceFetch<PreferenceResponse>("/checkout/preferences", {
    method: "POST",
    accessToken: input.accessToken,
    idempotencyKey: input.idempotencyKey,
    body: {
      items: input.items.map((item) => ({
        id: item.id,
        title: item.title,
        quantity: item.quantity,
        unit_price: Number(item.unitPrice.toFixed(2)),
        currency_id: "BRL",
      })),
      total_amount: Number(input.total.toFixed(2)),
      external_reference: input.externalReference,
      payer: input.payerEmail ? { email: input.payerEmail } : undefined,
      notification_url: `${marketplaceWebhookUrl()}?store_id=${encodeURIComponent(input.storeId)}`,
      back_urls: input.backUrls,
      auto_return: "approved",
      payment_methods: { installments: 12 },
      metadata: { marketplace: "vitrini", external_reference: input.externalReference },
    },
  });
}

export async function getMarketplacePayment(
  accessToken: string,
  paymentId: string,
): Promise<MpPayment> {
  return marketplaceFetch<MpPayment>(`/v1/payments/${encodeURIComponent(paymentId)}`, {
    accessToken,
  });
}

export type MpPayment = {
  id: number | string;
  status?: string;
  status_detail?: string;
  transaction_amount?: number;
  currency_id?: string;
  external_reference?: string;
  date_approved?: string;
};

export { TOKEN_REFRESH_MARGIN_MS };
