import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "crypto";
import type { LooseMarketplaceDb } from "@/lib/mercadopago-marketplace.functions";

/**
 * Webhook oficial do Mercado Pago (Assinaturas).
 * URL pública: /api/public/webhooks/mercadopago
 *
 * - Valida a assinatura `x-signature` quando MERCADOPAGO_WEBHOOK_SECRET existir.
 * - É idempotente: cada notificação é registrada em `subscription_events`.
 * - Nunca confia no corpo recebido: sempre reconsulta a API do Mercado Pago.
 */

/** Janela máxima aceita entre o `ts` assinado e o horário de recebimento. */
const REPLAY_WINDOW_SECONDS = 300;

type SignatureResult = "ok" | "invalid" | "missing-secret" | "stale";

function databaseError(operation: string, error: { code?: string; message: string }) {
  const wrapped = new Error(`SUPABASE_${operation}_FAILED: ${error.message}`);
  Object.assign(wrapped, { cause: error, code: error.code });
  return wrapped;
}

function assertDatabaseOperation(
  operation: string,
  result: { error: { code?: string; message: string } | null },
) {
  if (result.error) throw databaseError(operation, result.error);
}

function verifySignature(request: Request, dataId: string | null, sellerSecret?: string | null): SignatureResult {
  // Em produção o segredo pode ser específico; cai para o segredo único quando não houver.
  const secret = sellerSecret === undefined
    ? process.env["MERCADOPAGO_PROD_WEBHOOK_SECRET"] || process.env["MERCADOPAGO_WEBHOOK_SECRET"]
    : sellerSecret;
  // Sem segredo configurado o webhook NUNCA aceita a requisição.
  if (!secret) return "missing-secret";

  const signature = request.headers.get("x-signature");
  const requestId = request.headers.get("x-request-id") ?? "";
  if (!signature) return "invalid";

  const parts = Object.fromEntries(
    signature.split(",").map((chunk) => {
      const [k, ...rest] = chunk.split("=");
      return [(k ?? "").trim(), rest.join("=").trim()];
    }),
  ) as { ts?: string; v1?: string };
  if (!parts.ts || !parts.v1) return "invalid";

  const manifest = `id:${(dataId ?? "").toLowerCase()};request-id:${requestId};ts:${parts.ts};`;
  const expected = createHmac("sha256", secret).update(manifest).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(parts.v1);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return "invalid";

  // Replay protection: o `ts` vem em segundos (ou milissegundos em alguns eventos).
  const raw = Number(parts.ts);
  if (!Number.isFinite(raw)) return "invalid";
  const seconds = raw > 1e12 ? raw / 1000 : raw;
  const drift = Math.abs(Date.now() / 1000 - seconds);
  if (drift > REPLAY_WINDOW_SECONDS) return "stale";

  return "ok";
}

export const Route = createFileRoute("/api/public/webhooks/mercadopago")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const state = url.searchParams.get("state") ?? "";
        const code = url.searchParams.get("code") ?? "";
        const error = url.searchParams.get("error");
        const { resolveBaseUrl } = await import("@/lib/mercadopago.server");
        if (error)
          return Response.redirect(`${resolveBaseUrl(null)}/minha-loja?mercadopago=cancelled`, 303);
        try {
          const { completeMarketplaceOAuthCallback } =
            await import("@/lib/mercadopago-marketplace.functions");
          const result = await completeMarketplaceOAuthCallback(state, code);
          return Response.redirect(
            `${resolveBaseUrl(null)}/minha-loja?mercadopago=connected&store=${encodeURIComponent(result.storeId)}`,
            303,
          );
        } catch (callbackError) {
          console.error("[mercadopago-marketplace] OAuth callback failed", {
            message: callbackError instanceof Error ? callbackError.message : "unknown",
          });
          return Response.redirect(`${resolveBaseUrl(null)}/minha-loja?mercadopago=error`, 303);
        }
      },
      POST: async ({ request }) => {
        const raw = await request.text();
        let body: {
          id?: string | number;
          type?: string;
          topic?: string;
          action?: string;
          data?: { id?: string | number };
        } = {};
        try {
          body = raw ? JSON.parse(raw) : {};
        } catch {
          return new Response("invalid payload", { status: 400 });
        }

        const url = new URL(request.url);
        const eventType = body.type ?? body.topic ?? url.searchParams.get("type") ?? url.searchParams.get("topic") ?? "unknown";
        const resourceId = String(
          body.data?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? "",
        );

        const marketplaceStoreId = url.searchParams.get("store_id");
        let sellerSecret: string | null | undefined;
        if (marketplaceStoreId) {
          if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(marketplaceStoreId) || eventType !== "payment" || !/^\d+$/.test(resourceId)) return new Response("ok");
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: seller, error: sellerError } = await supabaseAdmin.from("mercadopago_store_connections")
            .select("connection_method, webhook_secret_ciphertext").eq("store_id", marketplaceStoreId).maybeSingle();
          if (sellerError) return new Response("connection lookup failed", { status: 500 });
          if (!seller) return new Response("ok");
          if (seller.connection_method === "credentials") {
            try {
              const { decryptMarketplaceSecret } = await import("@/lib/mercadopago-marketplace.server");
              sellerSecret = seller.webhook_secret_ciphertext ? decryptMarketplaceSecret(seller.webhook_secret_ciphertext) : null;
            } catch { return new Response("signature configuration failed", { status: 500 }); }
          }
        }
        const signature = verifySignature(request, resourceId || null, sellerSecret);
        if (signature !== "ok") {
          console.warn("[mercadopago-webhook] notificação rejeitada", { eventType, signature });
          return new Response("unauthorized", { status: 401 });
        }

        if (!resourceId) return new Response("ok");

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const marketplaceDb = supabaseAdmin as unknown as LooseMarketplaceDb;
        const { createHash } = await import("crypto");
        const eventId = String(body.id ?? `${eventType}:${resourceId}:${body.action ?? ""}`);
        const payloadHash = createHash("sha256").update(raw).digest("hex");

        // Pagamentos de pedidos usam a credencial OAuth da loja, nunca o token
        // global usado para assinatura PRO/Pix. O store_id é incluído na URL da
        // preferência e ainda é validado contra a referência externa e o valor.
        if (eventType === "payment" && marketplaceStoreId) {
          const { data: existingEvent } = await marketplaceDb
            .from("mercadopago_storefront_events")
            .select("id, status")
            .eq("event_id", eventId)
            .maybeSingle();
          if (existingEvent) return new Response("ok (duplicate)");
          const { error: eventInsertError } = await marketplaceDb
            .from("mercadopago_storefront_events")
            .insert({
              event_id: eventId,
              event_type: eventType,
              resource_id: resourceId,
              payload_hash: payloadHash,
            });
          if (eventInsertError) {
            if (eventInsertError.code === "23505") return new Response("ok (duplicate)");
            return new Response("event persistence failed", { status: 500 });
          }
          try {
            const marketplace = await import("@/lib/mercadopago-marketplace.functions");
            const mp = await import("@/lib/mercadopago-marketplace.server");
            const token = await marketplace.accessTokenForStore(marketplaceDb, marketplaceStoreId, { allowDisabled: true });
            const payment = await mp.getMarketplacePayment(token, resourceId);
            const externalReference = payment.external_reference ?? "";
            const { data: checkout } = await marketplaceDb
              .from("mercadopago_storefront_checkouts")
              .select("id, store_id, order_id, amount, currency, status")
              .eq("store_id", marketplaceStoreId)
              .eq("external_reference", externalReference)
              .maybeSingle();
            if (!checkout || checkout.store_id !== marketplaceStoreId) {
              throw new Error("MARKETPLACE_CHECKOUT_NOT_FOUND");
            }
            if (
              Number(payment.transaction_amount ?? -1).toFixed(2) !==
                Number(checkout.amount).toFixed(2) ||
              (payment.currency_id ?? "BRL") !== checkout.currency
            ) {
              throw new Error("MARKETPLACE_PAYMENT_AMOUNT_MISMATCH");
            }
            const status =
              payment.status === "approved"
                ? "approved"
                : payment.status === "rejected" || payment.status === "cc_rejected"
                  ? "rejected"
                  : payment.status === "cancelled" || payment.status === "cancelled_by_payer"
                    ? "cancelled"
                    : payment.status === "refunded"
                      ? "refunded"
                      : payment.status === "charged_back"
                        ? "charged_back"
                        : "pending";
            const { error: checkoutUpdateError } = await marketplaceDb
              .from("mercadopago_storefront_checkouts")
              .update({
                provider_payment_id: String(payment.id),
                status,
                approved_at:
                  status === "approved"
                    ? (payment.date_approved ?? new Date().toISOString())
                    : null,
              })
              .eq("id", checkout.id)
              .eq("store_id", marketplaceStoreId);
            if (checkoutUpdateError) throw new Error("MARKETPLACE_CHECKOUT_UPDATE_FAILED");
            const { error: orderUpdateError } = await marketplaceDb
              .from("orders")
              .update({
                payment_status: status,
                payment_provider: "mercadopago",
                payment_reference: String(payment.id),
                payment_confirmed_at:
                  status === "approved"
                    ? (payment.date_approved ?? new Date().toISOString())
                    : null,
                status: status === "approved" ? "pago" : `pagamento_${status}`,
              })
              .eq("id", checkout.order_id)
              .eq("store_id", marketplaceStoreId);
            if (orderUpdateError) throw new Error("MARKETPLACE_ORDER_UPDATE_FAILED");
            await marketplaceDb
              .from("mercadopago_storefront_events")
              .update({
                status: "processed",
                processed_at: new Date().toISOString(),
                checkout_id: checkout.id,
              })
              .eq("event_id", eventId);
            return new Response("ok");
          } catch (error) {
            const message = error instanceof Error ? error.message.slice(0, 200) : "unknown";
            await marketplaceDb
              .from("mercadopago_storefront_events")
              .update({ status: "error", error_message: message })
              .eq("event_id", eventId);
            return new Response("processing failed", { status: 500 });
          }
        }

        // Idempotência: a constraint única impede o reprocessamento.
        const { error: insertError } = await supabaseAdmin.from("subscription_events").insert({
          provider: "mercadopago",
          event_id: eventId,
          event_type: eventType,
          resource_id: resourceId,
          payload_hash: payloadHash,
        });
        if (insertError) {
          if (insertError.code === "23505") return new Response("ok (duplicate)");
          console.error("[mercadopago-webhook] falha ao registrar evento", {
            eventId,
            eventType,
            resourceId,
            code: insertError.code,
            message: insertError.message,
          });
          return new Response("event persistence failed", { status: 500 });
        }

        try {
          const mp = await import("@/lib/mercadopago.server");
          const svc = await import("@/lib/subscription.server");
          let storeId: string | null = null;

          if (eventType.includes("preapproval_plan")) {
            // Nada a fazer: o plano é gerenciado pelo backend.
          } else if (eventType.includes("authorized_payment")) {
            const authorized = await mp.getAuthorizedPayment(resourceId);
            const preapprovalId = authorized.preapproval_id;
            if (preapprovalId) {
              const remote = await mp.getPreapproval(preapprovalId);
              const synced = await svc.syncFromPreapproval(remote);
              storeId = synced?.storeId ?? null;

              const { data: sub, error: subError } = await supabaseAdmin
                .from("subscriptions")
                .select("id, store_id")
                .eq("provider_subscription_id", preapprovalId)
                .maybeSingle();
              assertDatabaseOperation("SUBSCRIPTION_LOOKUP", { error: subError });

              if (sub) {
                storeId = sub.store_id;
                const paymentStatus = (
                  authorized.payment?.status ??
                  authorized.status ??
                  ""
                ).toLowerCase();
                const approved = paymentStatus === "approved" || authorized.status === "processed";
                const { error: paymentError } = await supabaseAdmin
                  .from("subscription_payments")
                  .upsert(
                    {
                      store_id: sub.store_id,
                      subscription_id: sub.id,
                      provider: "mercadopago",
                      provider_payment_id: String(authorized.payment?.id ?? authorized.id),
                      amount: Number(authorized.transaction_amount ?? 0),
                      currency: authorized.currency_id ?? "BRL",
                      status: approved ? "approved" : paymentStatus || "pending",
                      external_status: authorized.status ?? null,
                      paid_at: approved
                        ? (authorized.date_created ?? new Date().toISOString())
                        : null,
                      due_at: authorized.debit_date ?? null,
                    },
                    { onConflict: "provider,provider_payment_id" },
                  );
                assertDatabaseOperation("SUBSCRIPTION_PAYMENT_UPSERT", { error: paymentError });

                if (approved) {
                  const { error: subscriptionError } = await supabaseAdmin
                    .from("subscriptions")
                    .update({
                      last_payment_at: new Date().toISOString(),
                      past_due_since: null,
                      grace_until: null,
                    })
                    .eq("id", sub.id);
                  assertDatabaseOperation("SUBSCRIPTION_PAYMENT_UPDATE", {
                    error: subscriptionError,
                  });
                  await svc.applyPlanToStore(sub.store_id, "active", null);
                } else if (["rejected", "cancelled", "recycling"].includes(paymentStatus)) {
                  await svc.markPastDue(sub.id, sub.store_id);
                }
              }
            }
          } else if (eventType.includes("preapproval")) {
            const remote = await mp.getPreapproval(resourceId);
            const synced = await svc.syncFromPreapproval(remote);
            storeId = synced?.storeId ?? null;
          } else if (eventType === "payment") {
            const payment = await mp.getPayment(resourceId);
            const { data: pixPayment, error: pixLookupError } = await supabaseAdmin
              .from("mercadopago_pix_payments")
              .select("id, store_id, plan, amount, status")
              .eq("provider", "mercadopago")
              .eq("provider_payment_id", String(payment.id))
              .maybeSingle();
            assertDatabaseOperation("PIX_PAYMENT_LOOKUP", { error: pixLookupError });

            if (pixPayment) {
              storeId = pixPayment.store_id;
              const paymentStatus = (payment.status ?? "pending").toLowerCase();
              const approved = paymentStatus === "approved";
              const now = new Date();
              const periodStart = approved ? now.toISOString() : null;
              const periodEnd = approved
                ? new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString()
                : null;
              const { error: pixUpdateError } = await supabaseAdmin
                .from("mercadopago_pix_payments")
                .update({
                  status: paymentStatus,
                  status_detail: payment.status_detail ?? null,
                  paid_at: approved ? (payment.date_approved ?? now.toISOString()) : null,
                  period_start: periodStart,
                  period_end: periodEnd,
                })
                .eq("id", pixPayment.id);
              assertDatabaseOperation("PIX_PAYMENT_UPDATE", { error: pixUpdateError });

              if (approved) {
                const { error: paymentInsertError } = await supabaseAdmin
                  .from("subscription_payments")
                  .upsert(
                    {
                      store_id: pixPayment.store_id,
                      subscription_id: null,
                      provider: "mercadopago_pix",
                      provider_payment_id: String(payment.id),
                      amount: Number(payment.transaction_amount ?? pixPayment.amount ?? 0),
                      currency: payment.currency_id ?? "BRL",
                      status: "approved",
                      external_status: payment.status_detail ?? paymentStatus,
                      paid_at: payment.date_approved ?? now.toISOString(),
                    },
                    { onConflict: "provider,provider_payment_id" },
                  );
                assertDatabaseOperation("PIX_SUBSCRIPTION_PAYMENT_UPSERT", {
                  error: paymentInsertError,
                });
                const { error: storeError } = await supabaseAdmin
                  .from("stores")
                  .update({ plan: pixPayment.plan })
                  .eq("id", pixPayment.store_id);
                assertDatabaseOperation("PIX_STORE_PLAN_UPDATE", { error: storeError });
              }

              await svc.logAudit({
                storeId: pixPayment.store_id,
                action: approved ? "mercadopago_pix_approved" : `mercadopago_pix_${paymentStatus}`,
                resourceType: "mercadopago_pix_payment",
                resourceId: String(payment.id),
                metadata: {
                  plan: pixPayment.plan,
                  amount: payment.transaction_amount ?? pixPayment.amount,
                  status: paymentStatus,
                  period_end: periodEnd,
                },
              });
            }
            const meta = (payment.metadata ?? {}) as Record<string, unknown>;
            // O Mercado Pago nem sempre propaga external_reference nos pagamentos
            // de assinatura: quando existir, o preapproval_id é a referência confiável.
            const preapprovalId =
              (typeof meta["preapproval_id"] === "string" && meta["preapproval_id"]) ||
              (typeof meta["preapprovalId"] === "string" && meta["preapprovalId"]) ||
              null;

            let sub: { id: string; store_id: string } | null = null;

            if (preapprovalId) {
              const remote = await mp.getPreapproval(preapprovalId);
              await svc.syncFromPreapproval(remote);
              const { data, error: subscriptionError } = await supabaseAdmin
                .from("subscriptions")
                .select("id, store_id")
                .eq("provider_subscription_id", preapprovalId)
                .maybeSingle();
              assertDatabaseOperation("SUBSCRIPTION_LOOKUP", { error: subscriptionError });
              sub = data ?? null;
            }

            if (!sub && payment.external_reference) {
              const { data, error: subscriptionError } = await supabaseAdmin
                .from("subscriptions")
                .select("id, store_id")
                .eq("external_reference", payment.external_reference)
                .order("created_at", { ascending: false })
                .limit(1)
                .maybeSingle();
              assertDatabaseOperation("SUBSCRIPTION_LOOKUP", { error: subscriptionError });
              sub = data ?? null;
            }

            if (sub) {
              storeId = sub.store_id;
              const approved = payment.status === "approved";
              const { error: paymentError } = await supabaseAdmin
                .from("subscription_payments")
                .upsert(
                  {
                    store_id: sub.store_id,
                    subscription_id: sub.id,
                    provider: "mercadopago",
                    provider_payment_id: String(payment.id),
                    amount: Number(payment.transaction_amount ?? 0),
                    currency: payment.currency_id ?? "BRL",
                    status: payment.status ?? "pending",
                    external_status: payment.status_detail ?? null,
                    paid_at: approved ? (payment.date_approved ?? null) : null,
                  },
                  { onConflict: "provider,provider_payment_id" },
                );
              assertDatabaseOperation("SUBSCRIPTION_PAYMENT_UPSERT", { error: paymentError });
              if (approved) {
                const { error: subscriptionError } = await supabaseAdmin
                  .from("subscriptions")
                  .update({
                    last_payment_at: payment.date_approved ?? new Date().toISOString(),
                    past_due_since: null,
                    grace_until: null,
                  })
                  .eq("id", sub.id);
                assertDatabaseOperation("SUBSCRIPTION_PAYMENT_UPDATE", {
                  error: subscriptionError,
                });
                await svc.applyPlanToStore(sub.store_id, "active", null);
              } else if (payment.status === "rejected" || payment.status === "cancelled") {
                await svc.markPastDue(sub.id, sub.store_id);
              }
            }
          }

          const { error: processedError } = await supabaseAdmin
            .from("subscription_events")
            .update({
              status: "processed",
              processed_at: new Date().toISOString(),
              store_id: storeId,
            })
            .eq("provider", "mercadopago")
            .eq("event_id", eventId);
          assertDatabaseOperation("EVENT_PROCESSED_UPDATE", { error: processedError });
        } catch (error) {
          const message =
            error instanceof Error ? error.message.slice(0, 300) : "erro desconhecido";
          console.error("[mercadopago-webhook] falha no processamento", {
            eventId,
            eventType,
            resourceId,
            message,
            stack: error instanceof Error ? error.stack : undefined,
          });
          const { error: eventError } = await supabaseAdmin
            .from("subscription_events")
            .update({ status: "error", error_message: message })
            .eq("provider", "mercadopago")
            .eq("event_id", eventId);
          if (eventError) {
            console.error("[mercadopago-webhook] falha ao registrar erro do evento", {
              eventId,
              code: eventError.code,
              message: eventError.message,
            });
          }
          // Não confirmar ao Mercado Pago que uma atualização incompleta foi processada.
          return new Response("processing failed", { status: 500 });
        }

        return new Response("ok");
      },
    },
  },
});
