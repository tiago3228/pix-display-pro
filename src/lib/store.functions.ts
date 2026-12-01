import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { hasBlockingProSubscription } from "@/lib/store-deletion-policy";

export const deleteMyStore = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => z.object({ storeId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: store, error: storeError } = await context.supabase
      .from("stores")
      .select("id")
      .eq("id", data.storeId)
      .eq("owner_id", context.userId)
      .maybeSingle();

    if (storeError) throw new Error("Não foi possível verificar a propriedade da loja.");
    if (!store) throw new Error("Loja não encontrada ou você não tem permissão para excluí-la.");

    const { LIVE_STATUSES } = await import("./subscription.server");
    const { data: subscriptions, error: subscriptionError } = await context.supabase
      .from("subscriptions")
      .select("id, plan, status, provider_subscription_id")
      .eq("store_id", store.id)
      .eq("plan", "pro");

    if (subscriptionError) {
      throw new Error(
        "Não foi possível verificar se a loja possui uma assinatura PRO em andamento.",
      );
    }
    const remotelyCanceledIds = new Set<string>();
    const providerSubscriptions = (subscriptions ?? []).filter(
      (subscription) => subscription.provider_subscription_id && subscription.status !== "canceled",
    );
    if (providerSubscriptions.length) {
      const { getPreapproval, mapPreapprovalStatus } = await import("./mercadopago.server");
      for (const subscription of providerSubscriptions) {
        let remoteStatus: string;
        try {
          const remote = await getPreapproval(subscription.provider_subscription_id!);
          remoteStatus = mapPreapprovalStatus(remote.status);
        } catch {
          throw new Error(
            "Não foi possível confirmar o cancelamento da assinatura PRO. A loja foi mantida; tente novamente.",
          );
        }
        if (remoteStatus !== "canceled") {
          throw new Error(
            "Cancele a assinatura PRO em andamento antes de excluir a loja. Nenhuma assinatura será cancelada automaticamente.",
          );
        }
        remotelyCanceledIds.add(subscription.id);
      }
    }

    const subscriptionsToCheck = (subscriptions ?? []).filter(
      (subscription) => !remotelyCanceledIds.has(subscription.id),
    );
    if (hasBlockingProSubscription(subscriptionsToCheck, LIVE_STATUSES)) {
      throw new Error(
        "Cancele a assinatura PRO em andamento antes de excluir a loja. Nenhuma assinatura será cancelada automaticamente.",
      );
    }

    const { data: deletedStore, error: deleteError } = await context.supabase
      .from("stores")
      .delete()
      .eq("id", store.id)
      .eq("owner_id", context.userId)
      .select("id")
      .maybeSingle();

    if (deleteError) throw new Error("Não foi possível excluir a loja. Tente novamente.");
    if (!deletedStore) {
      throw new Error("A loja não foi excluída; confirme se ela ainda pertence à sua conta.");
    }

    return { ok: true };
  });
