import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { RevenueEntry } from "./periods";
import { normalizeExpenseAmounts, todayInSaoPaulo } from "./store-expenses";

const rangeSchema = z.object({ from: z.string(), to: z.string() });
const sellerRangeSchema = rangeSchema.extend({ storeId: z.string().uuid() });

const saleSchema = z.object({
  amount: z.number().min(0).max(1000000),
  soldAt: z.string(),
  method: z.string().max(30),
  description: z.string().max(160).optional().default(""),
  note: z.string().max(400).optional().default(""),
  storeId: z.string().uuid().nullable().optional(),
  customerName: z.string().max(120).optional().default(""),
});
const sellerSaleSchema = saleSchema.extend({ storeId: z.string().uuid() });
const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const year = Number(value.slice(0, 4));
    const month = Number(value.slice(5, 7));
    const day = Number(value.slice(8, 10));
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }, "Informe uma data válida.");
const storeExpenseSchema = z.object({
  storeId: z.string().uuid(),
  itemName: z.string().max(160).optional().default(""),
  quantity: z.number().int().min(1).max(10_000).nullable().optional(),
  color: z.string().max(100).optional().default(""),
  size: z.string().max(100).optional().default(""),
  unitAmount: z.number().positive().max(9_999_999_999.99).nullable().optional(),
  totalAmount: z.number().positive().max(90_071_992_547_400).nullable().optional(),
  purchasedAt: dateOnlySchema.optional(),
  note: z.string().max(1000).optional().default(""),
});

/** Faturamento da plataforma: assinaturas por cartão, PRO via Pix e lançamentos manuais. */
export const getAdminRevenue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => rangeSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ entries: RevenueEntry[] }> => {
    const { assertAdmin } = await import("./admin-guard.server");
    await assertAdmin(context.supabase as never, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const [payments, pixRequests, automaticPix, manual, stores] = await Promise.all([
      supabaseAdmin
        .from("subscription_payments")
        .select("id, amount, paid_at, status, store_id")
        .in("status", ["approved", "paid", "accredited"])
        .gte("paid_at", data.from)
        .lte("paid_at", data.to),
      supabaseAdmin
        .from("pro_pix_requests")
        .select("id, amount, approved_at, store_id")
        .eq("status", "approved")
        .gte("approved_at", data.from)
        .lte("approved_at", data.to),
      supabaseAdmin
        .from("mercadopago_pix_payments")
        .select("id, amount, paid_at, status, store_id, plan")
        .eq("status", "approved")
        .gte("paid_at", data.from)
        .lte("paid_at", data.to),
      supabaseAdmin
        .from("platform_sales")
        .select("id, amount, sold_at, method, description, note, store_id")
        .gte("sold_at", data.from)
        .lte("sold_at", data.to),
      supabaseAdmin.from("stores").select("id, name"),
    ]);

    const storeName = new Map((stores.data ?? []).map((s) => [s.id, s.name]));
    const entries: RevenueEntry[] = [
      ...(payments.data ?? []).map((row) => ({
        id: `mp-${row.id}`,
        source: "Assinatura (cartão)",
        label: storeName.get(row.store_id ?? "") ?? "Assinatura Mercado Pago",
        amount: Number(row.amount ?? 0),
        date: (row.paid_at ?? data.from) as string,
        method: "cartao",
        manual: false,
      })),
      ...(pixRequests.data ?? []).map((row) => ({
        id: `pix-${row.id}`,
        source: "PRO via Pix",
        label: storeName.get(row.store_id ?? "") ?? "Assinatura Pix",
        amount: Number(row.amount ?? 0),
        date: (row.approved_at ?? data.from) as string,
        method: "pix",
        manual: false,
      })),
      ...(automaticPix.data ?? []).map((row) => ({
        id: `mp-pix-${row.id}`,
        source: "Pix via Mercado Pago",
        label:
          storeName.get(row.store_id ?? "") ??
          `Assinatura Pix ${row.plan === "pro" ? "PRO" : "Básica"}`,
        amount: Number(row.amount ?? 0),
        date: (row.paid_at ?? data.from) as string,
        method: "pix",
        manual: false,
      })),
      ...(manual.data ?? []).map((row) => ({
        id: row.id,
        source: "Lançamento manual",
        label:
          row.description ||
          storeName.get(row.store_id ?? "") ||
          row.note ||
          "Venda registrada manualmente",
        amount: Number(row.amount ?? 0),
        date: row.sold_at as string,
        method: row.method,
        manual: true,
      })),
    ].sort((a, b) => b.date.localeCompare(a.date));

    return { entries };
  });

export const addPlatformSale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => saleSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./admin-guard.server");
    await assertAdmin(context.supabase as never, context.userId);
    const { error } = await context.supabase.from("platform_sales").insert({
      amount: data.amount,
      sold_at: data.soldAt,
      method: data.method,
      description: data.description || null,
      note: data.note || null,
      store_id: data.storeId ?? null,
      created_by: context.userId,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deletePlatformSale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { assertAdmin } = await import("./admin-guard.server");
    await assertAdmin(context.supabase as never, context.userId);
    const { error } = await context.supabase.from("platform_sales").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

async function ownStore(context: { supabase: unknown; userId: string }, storeId: string) {
  const supabase = context.supabase as {
    from: (table: "stores") => {
      select: (columns: string) => {
        eq: (
          column: string,
          value: string,
        ) => {
          eq: (
            column: string,
            value: string,
          ) => {
            maybeSingle: () => Promise<{
              data: { id: string; plan: string; pro_trial_ends_at: string | null } | null;
            }>;
          };
        };
      };
    };
  };
  const { data } = await supabase
    .from("stores")
    .select("id, plan, pro_trial_ends_at")
    .eq("id", storeId)
    .eq("owner_id", context.userId)
    .maybeSingle();
  if (!data) throw new Error("Crie sua loja antes de acessar o faturamento.");
  return data;
}

async function hasStoreProAccess(supabase: unknown, storeId: string) {
  const client = supabase as SupabaseClient;
  const { data, error } = await client.rpc("store_has_pro_access", {
    target_store_id: storeId,
  });
  if (error) throw new Error("Não foi possível verificar o acesso PRO da loja.");
  return data === true;
}

/** Faturamento do lojista: pedidos da vitrine + vendas registradas manualmente. */
export const getSellerRevenue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => sellerRangeSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ entries: RevenueEntry[]; plan: string }> => {
    const store = await ownStore(context as never, data.storeId);
    const isPro = await hasStoreProAccess(context.supabase, store.id);
    const [orders, manual] = await Promise.all([
      context.supabase
        .from("orders")
        .select("id, number, customer_name, total, status, created_at, payment_method")
        .eq("store_id", store.id)
        .not("status", "in", "(cancelado,teste_cancelado)")
        .gte("created_at", data.from)
        .lte("created_at", data.to),
      context.supabase
        .from("manual_sales")
        .select("id, amount, sold_at, method, description, customer_name, note")
        .eq("store_id", store.id)
        .gte("sold_at", data.from)
        .lte("sold_at", data.to),
    ]);

    const entries: RevenueEntry[] = [
      ...(orders.data ?? []).map((row) => ({
        id: `order-${row.id}`,
        source: "Pedido da vitrine",
        label: `Pedido #${row.number}${row.customer_name ? ` · ${row.customer_name}` : ""}`,
        amount: Number(row.total ?? 0),
        date: row.created_at,
        method: row.payment_method ?? "pix",
        manual: false,
      })),
      ...(manual.data ?? []).map((row) => ({
        id: row.id,
        source: "Venda manual",
        label: row.description || row.customer_name || row.note || "Venda registrada manualmente",
        amount: Number(row.amount ?? 0),
        date: row.sold_at,
        method: row.method ?? "pix",
        manual: true,
      })),
    ].sort((a, b) => b.date.localeCompare(a.date));

    return { entries, plan: isPro ? "pro" : "basica" };
  });

/** Mantém o pedido no histórico, mas remove seu valor do faturamento. */
export const markOrderAsTestCanceled = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) =>
    z.object({ orderId: z.string().uuid(), storeId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const store = await ownStore(context as never, data.storeId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: order } = await supabaseAdmin
      .from("orders")
      .select("id, store_id, customer_id, total, status")
      .eq("id", data.orderId)
      .eq("store_id", store.id)
      .maybeSingle();
    if (!order || order.store_id !== store.id) throw new Error("Pedido não encontrado.");
    if (order.status === "teste_cancelado") return { ok: true };

    const { error } = await supabaseAdmin
      .from("orders")
      .update({ status: "teste_cancelado", updated_at: new Date().toISOString() })
      .eq("id", order.id)
      .eq("store_id", store.id);
    if (error) throw new Error(error.message);

    if (order.customer_id) {
      const { data: customer } = await supabaseAdmin
        .from("customers")
        .select("orders_count, total_spent")
        .eq("id", order.customer_id)
        .eq("store_id", store.id)
        .maybeSingle();
      if (customer) {
        await supabaseAdmin
          .from("customers")
          .update({
            orders_count: Math.max(0, (customer.orders_count ?? 0) - 1),
            total_spent: Math.max(0, Number(customer.total_spent ?? 0) - Number(order.total ?? 0)),
          })
          .eq("id", order.customer_id)
          .eq("store_id", store.id);
      }
    }

    await supabaseAdmin.from("audit_logs").insert({
      store_id: store.id,
      user_id: context.userId,
      action: "order_marked_test_canceled",
      resource_type: "order",
      resource_id: order.id,
      metadata: { previous_status: order.status, total_removed: Number(order.total ?? 0) } as never,
    });
    return { ok: true };
  });

export const addManualSale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => sellerSaleSchema.parse(data))
  .handler(async ({ data, context }) => {
    const store = await ownStore(context as never, data.storeId);
    if (!(await hasStoreProAccess(context.supabase, store.id))) {
      throw new Error("Recurso disponível no plano PRO.");
    }
    const { error } = await context.supabase.from("manual_sales").insert({
      store_id: store.id,
      amount: data.amount,
      sold_at: data.soldAt,
      method: data.method,
      description: data.description || null,
      customer_name: data.customerName || null,
      note: data.note || null,
      created_by: context.userId,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteManualSale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) =>
    z.object({ id: z.string().uuid(), storeId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const store = await ownStore(context as never, data.storeId);
    const { error } = await context.supabase
      .from("manual_sales")
      .delete()
      .eq("id", data.id)
      .eq("store_id", store.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Despesas do período atual, sem misturá-las com receitas ou pedidos. */
export const getSellerExpenses = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => sellerRangeSchema.parse(data))
  .handler(async ({ data, context }) => {
    const store = await ownStore(context as never, data.storeId);
    if (!(await hasStoreProAccess(context.supabase, store.id))) {
      throw new Error("Recurso disponível no plano PRO.");
    }

    const { data: rows, error } = await context.supabase
      .from("store_expenses")
      .select("id, item_name, quantity, color, size, unit_amount, total_amount, purchased_at, note")
      .eq("store_id", store.id)
      .gte("purchased_at", data.from)
      .lte("purchased_at", data.to)
      .order("purchased_at", { ascending: false });
    if (error) throw new Error("Não foi possível carregar os gastos da loja.");

    const expenses = (rows ?? []).map((row) => ({
      ...row,
      unit_amount: Number(row.unit_amount),
      total_amount: Number(row.total_amount),
    }));
    const totalCents = expenses.reduce(
      (sum, expense) => sum + Math.round(expense.total_amount * 100),
      0,
    );
    return { expenses, totalAmount: totalCents / 100 };
  });

/** Registra uma despesa após recalcular os valores e validar loja, proprietário e plano PRO. */
export const addStoreExpense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => storeExpenseSchema.parse(data))
  .handler(async ({ data, context }) => {
    const store = await ownStore(context as never, data.storeId);
    if (!(await hasStoreProAccess(context.supabase, store.id))) {
      throw new Error("Recurso disponível no plano PRO.");
    }

    const amounts = normalizeExpenseAmounts({
      quantity: data.quantity ?? null,
      unitAmount: data.unitAmount ?? null,
      totalAmount: data.totalAmount ?? null,
    });
    const purchasedAt = data.purchasedAt ?? todayInSaoPaulo();
    const purchasedAtTimestamp = new Date(`${purchasedAt}T12:00:00-03:00`).toISOString();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("store_expenses").insert({
      store_id: store.id,
      item_name: data.itemName.trim() || null,
      quantity: amounts.quantity,
      color: data.color.trim() || null,
      size: data.size.trim() || null,
      unit_amount: amounts.unitAmount,
      total_amount: amounts.totalAmount,
      purchased_at: purchasedAtTimestamp,
      note: data.note.trim() || null,
      created_by: context.userId,
    });
    if (error) throw new Error("Não foi possível registrar o gasto.");
    return { ok: true };
  });

/** Devolve ao estoque as unidades de um pedido cancelado. */
export const restockOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) =>
    z
      .object({
        orderId: z.string().uuid(),
        storeId: z.string().uuid(),
        direction: z.enum(["return", "consume"]),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const store = await ownStore(context as never, data.storeId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: order } = await supabaseAdmin
      .from("orders")
      .select("id, store_id")
      .eq("id", data.orderId)
      .eq("store_id", store.id)
      .maybeSingle();
    if (!order || order.store_id !== store.id) throw new Error("Pedido não encontrado.");

    const { data: items } = await supabaseAdmin
      .from("order_items")
      .select("product_id, variant_label, quantity")
      .eq("order_id", order.id);

    const sign = data.direction === "return" ? 1 : -1;
    for (const item of items ?? []) {
      if (!item.product_id) continue;
      const { data: product } = await supabaseAdmin
        .from("products")
        .select("id, stock, track_stock, has_variants")
        .eq("id", item.product_id)
        .eq("store_id", store.id)
        .maybeSingle();
      if (!product?.track_stock) continue;
      if (product.has_variants && item.variant_label) {
        const { data: variant } = await supabaseAdmin
          .from("product_variants")
          .select("id, stock")
          .eq("product_id", product.id)
          .eq("label", item.variant_label)
          .maybeSingle();
        if (variant) {
          await supabaseAdmin
            .from("product_variants")
            .update({ stock: Math.max(0, variant.stock + sign * item.quantity) })
            .eq("id", variant.id)
            .eq("product_id", product.id);
        }
      } else {
        await supabaseAdmin
          .from("products")
          .update({ stock: Math.max(0, product.stock + sign * item.quantity) })
          .eq("id", product.id)
          .eq("store_id", store.id);
      }
    }
    return { ok: true };
  });
