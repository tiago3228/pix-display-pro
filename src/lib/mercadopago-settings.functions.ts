import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  assertMercadoPagoStoreOwner,
  assertRealBrazilianMercadoPagoAccount,
  canEnableStoreMercadoPago,
  mercadoPagoEnabledUpdate,
  mercadoPagoSetupStep,
  type StoreMercadoPagoSettings,
} from "./mercadopago-settings";

const storeInput = z.object({ storeId: z.string().uuid() });
const tokenInput = storeInput.extend({ accessToken: z.string().trim().min(20).max(4096) });
const webhookInput = storeInput.extend({ webhookSecret: z.string().trim().min(16).max(4096) });

async function ownedStore(
  context: {
    userId: string;
    supabase: import("@supabase/supabase-js").SupabaseClient<
      import("@/integrations/supabase/types").Database
    >;
  },
  storeId: string,
) {
  const { data, error } = await context.supabase
    .from("stores")
    .select("id, owner_id, category")
    .eq("id", storeId)
    .eq("owner_id", context.userId)
    .maybeSingle();
  if (error || !data) throw new Error("Loja não encontrada ou sem permissão.");
  assertMercadoPagoStoreOwner(data.owner_id, context.userId);
  return data;
}

async function settingsForStore(store: {
  id: string;
  category: string | null;
}): Promise<StoreMercadoPagoSettings> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const mp = await import("./mercadopago-marketplace.server");
  const { hasStoreProAccess } = await import("./delivery-config.server");
  const { data, error } = await supabaseAdmin
    .from("mercadopago_store_connections")
    .select(
      "status, connection_method, payments_enabled, setup_complete, merchant_nickname, access_token_ciphertext, webhook_secret_ciphertext",
    )
    .eq("store_id", store.id)
    .maybeSingle();
  if (error) throw new Error("Não foi possível carregar a configuração Mercado Pago.");
  const method = data?.connection_method === "credentials" ? "credentials" : "oauth";
  const hasAccessToken = Boolean(data?.access_token_ciphertext);
  const hasWebhookSecret = Boolean(data?.webhook_secret_ciphertext);
  const setupComplete = Boolean(data?.setup_complete);
  const isPremium = await hasStoreProAccess(
    supabaseAdmin as unknown as import("./delivery-config.server").AdminDb,
    store.id,
  );
  const eligible = mp.isMarketplaceCardEligible({ category: store.category, isPremium });
  return {
    connected: data?.status === "connected" && hasAccessToken,
    enabled: Boolean(data?.payments_enabled),
    setupComplete,
    hasAccessToken,
    hasWebhookSecret,
    method,
    merchantNickname: data?.merchant_nickname ?? null,
    eligible,
    platformReady: mp.marketplaceActivationEnabled(),
    step: mercadoPagoSetupStep({ hasAccessToken, hasWebhookSecret, setupComplete, method }),
    webhookUrl: `https://project--efd353a4-6bab-489e-898c-3fd8f231e668.lovable.app/api/public/webhooks/mercadopago?store_id=${encodeURIComponent(store.id)}`,
  };
}

export const getStoreMercadoPagoSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => storeInput.parse(input))
  .handler(async ({ data, context }) => settingsForStore(await ownedStore(context, data.storeId)));

export const saveStoreMercadoPagoToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => tokenInput.parse(input))
  .handler(async ({ data, context }) => {
    const store = await ownedStore(context, data.storeId);
    const mp = await import("./mercadopago-marketplace.server");
    // A read-only account lookup, never a payment or preference used as a probe.
    const merchant = await mp.fetchMarketplaceUser(data.accessToken);
    assertRealBrazilianMercadoPagoAccount(merchant);
    const encrypted = mp.encryptMarketplaceSecret(data.accessToken);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("mercadopago_store_connections").upsert(
      {
        store_id: store.id,
        merchant_user_id: merchant.id,
        merchant_nickname: merchant.nickname ?? null,
        access_token_ciphertext: encrypted,
        refresh_token_ciphertext: null,
        expires_at: null,
        connection_method: "credentials",
        payments_enabled: false,
        setup_complete: false,
        webhook_secret_ciphertext: null,
        status: "connected",
        last_error: null,
        validated_at: new Date().toISOString(),
      },
      { onConflict: "store_id" },
    );
    if (error) throw new Error("Não foi possível salvar a chave. Tente novamente.");
    return settingsForStore(store);
  });

export const saveStoreMercadoPagoWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => webhookInput.parse(input))
  .handler(async ({ data, context }) => {
    const store = await ownedStore(context, data.storeId);
    const current = await settingsForStore(store);
    if (!current.connected || current.method !== "credentials")
      throw new Error("Valide primeiro o Access Token da loja.");
    const { encryptMarketplaceSecret } = await import("./mercadopago-marketplace.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("mercadopago_store_connections")
      .update({
        webhook_secret_ciphertext: encryptMarketplaceSecret(data.webhookSecret),
        setup_complete: false,
        payments_enabled: false,
      })
      .eq("store_id", store.id)
      .eq("connection_method", "credentials");
    if (error) throw new Error("Não foi possível salvar a chave de notificações.");
    return settingsForStore(store);
  });

export const finishStoreMercadoPagoSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => storeInput.parse(input))
  .handler(async ({ data, context }) => {
    const store = await ownedStore(context, data.storeId);
    const current = await settingsForStore(store);
    if (!current.connected || (current.method === "credentials" && !current.hasWebhookSecret)) {
      throw new Error("Preencha as chaves antes de concluir a configuração.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("mercadopago_store_connections")
      .update({
        setup_complete: true,
        payments_enabled: canEnableStoreMercadoPago({ ...current, setupComplete: true }),
      })
      .eq("store_id", store.id);
    if (error) throw new Error("Não foi possível concluir a configuração.");
    return settingsForStore(store);
  });

export const setStoreMercadoPagoEnabled = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => storeInput.extend({ enabled: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => {
    const store = await ownedStore(context, data.storeId);
    const current = await settingsForStore(store);
    if (data.enabled && !canEnableStoreMercadoPago(current)) {
      if (!current.setupComplete) throw new Error("Conclua a configuração antes de ativar.");
      if (!current.eligible)
        throw new Error(
          "Pagamento com cartão está disponível para lojas Premium de moda elegíveis.",
        );
      throw new Error("Ativação aguardando a validação de segurança do checkout Vitrini.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Switching off must retain tokens and allow pending payments to be reconciled.
    const { error } = await supabaseAdmin
      .from("mercadopago_store_connections")
      .update(mercadoPagoEnabledUpdate(data.enabled))
      .eq("store_id", store.id);
    if (error) throw new Error("Não foi possível alterar a ativação dos pagamentos.");
    return settingsForStore(store);
  });
