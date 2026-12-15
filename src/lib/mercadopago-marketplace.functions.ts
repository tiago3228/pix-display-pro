import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { hasStoreProAccess, type AdminDb } from "@/lib/delivery-config.server";
import {
  buildMarketplaceAuthorizationUrl,
  createOAuthState,
  decryptMarketplaceSecret,
  encryptMarketplaceSecret,
  exchangeMarketplaceAuthorizationCode,
  fetchMarketplaceUser,
  hashOAuthState,
  isMarketplaceCardEligible,
  isMarketplaceTokenStale,
  isOAuthStateExpired,
  marketplaceActivationEnabled,
  marketplaceConfig,
  oauthStateExpiresAt,
  refreshMarketplaceToken,
  type MarketplaceConnectionPublic,
} from "@/lib/mercadopago-marketplace.server";

const storeIdSchema = z.object({ storeId: z.string().uuid() });

export type LooseMarketplaceMutation = {
  eq(column: string, value: unknown): LooseMarketplaceMutation;
  is(column: string, value: unknown): LooseMarketplaceMutation;
  then: Promise<{ data: unknown; error: { message: string; code?: string } | null }>["then"];
};

type LooseMarketplaceRow = {
  id: string;
  status: string;
  merchant_user_id: string | null;
  merchant_nickname: string | null;
  category: string | null;
  consumed_at: string | null;
  expires_at: string;
  store_id: string;
  owner_id: string;
  access_token_ciphertext: string;
  refresh_token_ciphertext: string;
  checkout_url: string;
  amount: number;
  currency: string;
  order_id: string;
  connection_method: string;
  payments_enabled: boolean;
  setup_complete: boolean;
};

export type LooseMarketplaceQuery = {
  select(columns?: string): LooseMarketplaceQuery;
  eq(column: string, value: unknown): LooseMarketplaceQuery;
  is(column: string, value: unknown): LooseMarketplaceQuery;
  maybeSingle(): Promise<{
    data: LooseMarketplaceRow | null;
    error: { message: string; code?: string } | null;
  }>;
  insert(
    values: unknown,
  ): Promise<{ data: unknown; error: { message: string; code?: string } | null }>;
  update(values: unknown): LooseMarketplaceMutation;
  upsert(
    values: unknown,
    options?: unknown,
  ): Promise<{ data: unknown; error: { message: string; code?: string } | null }>;
};

export type LooseMarketplaceDb = { from(table: string): LooseMarketplaceQuery };

type StoreRow = {
  id: string;
  owner_id: string;
  category: string | null;
  plan: string | null;
  pro_trial_ends_at: string | null;
};

async function adminDb() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as LooseMarketplaceDb;
}

async function ownedEligibleStore(db: LooseMarketplaceDb, storeId: string, ownerId: string) {
  const { data, error } = await db
    .from("stores")
    .select("id, owner_id, category, plan, pro_trial_ends_at")
    .eq("id", storeId)
    .eq("owner_id", ownerId)
    .maybeSingle();
  if (error || !data) throw new Error("Loja não encontrada ou sem permissão.");
  const store = data as unknown as StoreRow;
  const isPremium = await hasStoreProAccess(db as unknown as AdminDb, store.id);
  if (!isMarketplaceCardEligible({ category: store.category, isPremium })) {
    throw new Error(
      "Pagamento com cartão está disponível apenas para lojas Premium de moda elegíveis.",
    );
  }
  return store;
}

export const startMarketplaceConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => storeIdSchema.parse(data))
  .handler(async ({ data, context }) => {
    if (!marketplaceActivationEnabled()) {
      throw new Error(
        "A conexão Mercado Pago permanece bloqueada até a validação do checkout em staging.",
      );
    }
    const db = await adminDb();
    const store = await ownedEligibleStore(db, data.storeId, context.userId);
    marketplaceConfig();
    const state = createOAuthState();
    const { error } = await db.from("mercadopago_oauth_states").insert({
      store_id: store.id,
      owner_id: context.userId,
      state_hash: hashOAuthState(state),
      expires_at: oauthStateExpiresAt(),
    });
    if (error) throw new Error("Não foi possível iniciar a conexão Mercado Pago.");
    return { authorizationUrl: buildMarketplaceAuthorizationUrl(state) };
  });

export const getMarketplaceConnection = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => storeIdSchema.parse(data))
  .handler(async ({ data, context }): Promise<MarketplaceConnectionPublic> => {
    const db = await adminDb();
    await ownedEligibleStore(db, data.storeId, context.userId);
    const { data: connection } = await db
      .from("mercadopago_store_connections")
      .select("merchant_user_id, merchant_nickname, status")
      .eq("store_id", data.storeId)
      .maybeSingle();
    if (!connection) {
      return { connected: false, merchantId: null, nickname: null, status: "disconnected" };
    }
    const status = String(connection.status) as MarketplaceConnectionPublic["status"];
    return {
      connected: status === "connected",
      merchantId: connection.merchant_user_id ?? null,
      nickname: connection.merchant_nickname ?? null,
      status,
    };
  });

export const disconnectMarketplace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => storeIdSchema.parse(data))
  .handler(async ({ data, context }) => {
    const db = await adminDb();
    await ownedEligibleStore(db, data.storeId, context.userId);
    const { error } = await db
      .from("mercadopago_store_connections")
      .update({
        status: "disconnected",
        access_token_ciphertext: null,
        refresh_token_ciphertext: null,
      })
      .eq("store_id", data.storeId);
    if (error) throw new Error("Não foi possível desconectar o Mercado Pago.");
    return { disconnected: true };
  });

async function readPublicMarketplaceAvailability(storeId: string) {
  if (!marketplaceActivationEnabled()) return { enabled: false };
  const db = await adminDb();
  const { data: store } = await db
    .from("stores")
    .select("id, category")
    .eq("id", storeId)
    .eq("is_active", true)
    .maybeSingle();
  if (
    !store ||
    !isMarketplaceCardEligible({
      category: store.category,
      isPremium: await hasStoreProAccess(db as unknown as AdminDb, storeId),
    })
  ) {
    return { enabled: false };
  }
  const { data: connection } = await db
    .from("mercadopago_store_connections")
    .select("status, payments_enabled, setup_complete, access_token_ciphertext")
    .eq("store_id", storeId)
    .maybeSingle();
  return {
    enabled:
      connection?.status === "connected" &&
      connection.payments_enabled &&
      connection.setup_complete &&
      Boolean(connection.access_token_ciphertext),
  };
}

export const getPublicMarketplaceAvailability = createServerFn({ method: "GET" })
  .validator((data: unknown) => storeIdSchema.parse(data))
  .handler(async ({ data }) => readPublicMarketplaceAvailability(data.storeId));

export async function completeMarketplaceOAuthCallback(state: string, code: string) {
  if (!state || !code) throw new Error("Callback Mercado Pago inválido.");
  const db = await adminDb();
  const { data: stateRow, error: stateError } = await db
    .from("mercadopago_oauth_states")
    .select("id, store_id, owner_id, expires_at, consumed_at")
    .eq("state_hash", hashOAuthState(state))
    .maybeSingle();
  if (stateError || !stateRow || stateRow.consumed_at || isOAuthStateExpired(stateRow.expires_at)) {
    throw new Error("Estado OAuth inválido, expirado ou já utilizado.");
  }
  const { data: store } = await db
    .from("stores")
    .select("id, owner_id, category")
    .eq("id", stateRow.store_id)
    .eq("owner_id", stateRow.owner_id)
    .maybeSingle();
  if (
    !store ||
    !isMarketplaceCardEligible({
      category: store.category,
      isPremium: await hasStoreProAccess(db as unknown as AdminDb, store.id),
    })
  ) {
    throw new Error("A loja não é elegível para conectar Mercado Pago.");
  }
  const token = await exchangeMarketplaceAuthorizationCode(code);
  if (!token.access_token || !token.refresh_token)
    throw new Error("Mercado Pago não retornou credenciais OAuth.");
  const merchant = await fetchMarketplaceUser(token.access_token);
  const expiresAt = new Date(Date.now() + Number(token.expires_in ?? 0) * 1000).toISOString();
  const { error: upsertError } = await db.from("mercadopago_store_connections").upsert(
    {
      store_id: store.id,
      merchant_user_id: merchant.id,
      merchant_nickname: merchant.nickname ?? null,
      access_token_ciphertext: encryptMarketplaceSecret(token.access_token),
      refresh_token_ciphertext: encryptMarketplaceSecret(token.refresh_token),
      expires_at: expiresAt,
      scopes: token.scope ?? null,
      connection_method: "oauth",
      payments_enabled: true,
      setup_complete: true,
      webhook_secret_ciphertext: null,
      status: "connected",
      last_error: null,
    },
    { onConflict: "store_id" },
  );
  if (upsertError) throw new Error("Não foi possível salvar a conexão Mercado Pago.");
  await db
    .from("mercadopago_oauth_states")
    .update({ consumed_at: new Date().toISOString() })
    .eq("id", stateRow.id)
    .is("consumed_at", null);
  return { storeId: store.id };
}

export async function accessTokenForStore(
  db: LooseMarketplaceDb,
  storeId: string,
  options: { allowDisabled?: boolean } = {},
): Promise<string> {
  const { data: connection, error } = await db
    .from("mercadopago_store_connections")
    .select(
      "access_token_ciphertext, refresh_token_ciphertext, expires_at, status, connection_method, payments_enabled, setup_complete",
    )
    .eq("store_id", storeId)
    .maybeSingle();
  if (error || !connection || connection.status !== "connected") {
    throw new Error("MERCADOPAGO_STORE_NOT_CONNECTED");
  }
  if (!options.allowDisabled && (!connection.payments_enabled || !connection.setup_complete)) {
    throw new Error("Pagamentos Mercado Pago desativados para esta loja.");
  }
  // Manually supplied seller credentials have no OAuth refresh token.
  if (connection.connection_method === "credentials") {
    if (!connection.access_token_ciphertext) throw new Error("MERCADOPAGO_STORE_NOT_CONNECTED");
    return decryptMarketplaceSecret(connection.access_token_ciphertext);
  }
  if (!isMarketplaceTokenStale(connection.expires_at)) {
    return decryptMarketplaceSecret(connection.access_token_ciphertext);
  }
  const refreshToken = decryptMarketplaceSecret(connection.refresh_token_ciphertext);
  const refreshed = await refreshMarketplaceToken(refreshToken);
  if (!refreshed.access_token || !refreshed.refresh_token) {
    await db
      .from("mercadopago_store_connections")
      .update({ status: "revoked", last_error: "refresh_failed" })
      .eq("store_id", storeId);
    throw new Error("MERCADOPAGO_STORE_AUTH_REVOKED");
  }
  await db
    .from("mercadopago_store_connections")
    .update({
      access_token_ciphertext: encryptMarketplaceSecret(refreshed.access_token),
      refresh_token_ciphertext: encryptMarketplaceSecret(refreshed.refresh_token),
      expires_at: new Date(Date.now() + Number(refreshed.expires_in ?? 0) * 1000).toISOString(),
      last_error: null,
    })
    .eq("store_id", storeId);
  return refreshed.access_token;
}
