import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { isFashionStoreCategory } from "@/lib/store-niche";
import {
  hasStoreProAccess,
  quoteForStore,
  resolveActiveStore,
  type AdminDb,
} from "./delivery-config.server";
import { projectDeliveryQuote } from "./delivery-contract";

const cepSchema = z
  .string()
  .transform((value) => value.replace(/\D/g, ""))
  .pipe(z.string().regex(/^\d{8}$/, "Informe um CEP válido com 8 dígitos."));

const storeIdSchema = z.object({ storeId: z.string().uuid() }).strict();

const saveFashionDeliverySettingsSchema = z
  .object({
    storeId: z.string().uuid(),
    enabled: z.boolean(),
    originCep: z.string().trim().max(16),
    radiusKm: z.number().finite().positive().max(500),
    deliveryFee: z.number().finite().min(0).max(100000),
  })
  .strict()
  .superRefine((settings, context) => {
    if (settings.enabled && !/^\d{8}$/.test(settings.originCep.replace(/\D/g, ""))) {
      context.addIssue({
        code: "custom",
        path: ["originCep"],
        message: "Informe um CEP de origem válido com 8 dígitos.",
      });
    }
  });

type StoreDeliverySettingsRecord = {
  enabled: boolean;
  origin_cep: string;
  radius_km: number | string;
  delivery_fee: number | string;
};

type AuthenticatedSupabase = SupabaseClient<Database>;

async function loadOwnedFashionStore(
  storeId: string,
  context: { supabase: AuthenticatedSupabase; userId: string },
) {
  const { data: store, error } = await context.supabase
    .from("stores")
    .select("id, category")
    .eq("id", storeId)
    .eq("owner_id", context.userId)
    .maybeSingle();
  if (error || !store) throw new Error("Loja não encontrada ou sem permissão.");
  if (!isFashionStoreCategory(store.category)) {
    throw new Error(
      "A configuração de frete está disponível somente para as três categorias de moda.",
    );
  }
  return store;
}

export const validateDeliveryOrigin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ cep: cepSchema }).strict().parse(data))
  .handler(async ({ data }) => {
    const { postalCoordinates } = await import("./delivery.server");
    await postalCoordinates(data.cep);
    return { ok: true };
  });

/** Public quote API. Private origin/radius/distance never leave the server. */
export const quoteDelivery = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z
          .string()
          .trim()
          .min(1)
          .max(120)
          .regex(/^[a-z0-9-]+$/i),
        cep: cepSchema,
      })
      .strict()
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin as unknown as AdminDb;
    const store = await resolveActiveStore(admin, data.slug);
    if (!store || !(await hasStoreProAccess(admin, store.id))) return { allowed: false };

    try {
      const source = isFashionStoreCategory(store.category) ? "generic" : undefined;
      const quote = await quoteForStore(admin, store.id, data.cep, source);
      return projectDeliveryQuote(quote);
    } catch (error) {
      console.warn("[delivery] cotação indisponível", {
        storeId: store.id,
        reason: error instanceof Error ? error.name : "unknown",
      });
      throw new Error("Não foi possível verificar a entrega agora. Tente novamente.");
    }
  });

export const getMyFashionDeliverySettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => storeIdSchema.parse(data))
  .handler(async ({ data, context }) => {
    const store = await loadOwnedFashionStore(data.storeId, context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin as unknown as AdminDb;
    const hasProAccess = await hasStoreProAccess(admin, store.id);
    const { data: settings, error } = await admin
      .from<StoreDeliverySettingsRecord>("store_delivery_settings")
      .select("enabled, origin_cep, radius_km, delivery_fee")
      .eq("store_id", store.id)
      .maybeSingle();
    if (error) {
      throw new Error(
        "Não foi possível carregar o frete. Confira se a migration de configuração de entrega foi aplicada.",
      );
    }
    return {
      hasProAccess,
      settings: {
        enabled: settings?.enabled === true,
        originCep: settings?.origin_cep ?? "",
        radiusKm: Number(settings?.radius_km ?? 5),
        deliveryFee: Number(settings?.delivery_fee ?? 0),
      },
    };
  });

export const saveMyFashionDeliverySettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => saveFashionDeliverySettingsSchema.parse(data))
  .handler(async ({ data, context }) => {
    const store = await loadOwnedFashionStore(data.storeId, context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin as unknown as AdminDb;
    if (!(await hasStoreProAccess(admin, store.id))) {
      throw new Error("Configuração de entrega disponível apenas para lojas com acesso PRO.");
    }

    const originCep = data.originCep.replace(/\D/g, "");
    if (data.enabled) {
      const { postalCoordinates } = await import("./delivery.server");
      await postalCoordinates(originCep);
    }

    const { error } = await supabaseAdmin.from("store_delivery_settings").upsert(
      {
        store_id: store.id,
        enabled: data.enabled,
        origin_cep: originCep,
        radius_km: data.radiusKm,
        delivery_fee: data.deliveryFee,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "store_id" },
    );
    if (error) {
      throw new Error(
        "Não foi possível salvar o frete. Confira se a migration de configuração de entrega foi aplicada.",
      );
    }
    return { ok: true };
  });
