import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { hasStoreProAccess, type AdminDb } from "@/lib/delivery-config.server";
import {
  isMissingStorewideCouponColumn,
  isValidCouponCode,
  normalizeCouponCode,
} from "@/lib/coupons";

export const validateStoreCoupon = createServerFn({ method: "POST" })
  .validator((data: unknown) =>
    z
      .object({
        storeId: z.string().uuid(),
        code: z.string().trim().min(1).max(40),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const code = normalizeCouponCode(data.code);
    if (!isValidCouponCode(code)) throw new Error("Código de cupom inválido.");

    const { data: store, error: storeError } = await supabaseAdmin
      .from("stores")
      .select("id, is_active")
      .eq("id", data.storeId)
      .maybeSingle();
    if (storeError || !store || !store.is_active) throw new Error("Loja indisponível.");

    const hasProAccess = await hasStoreProAccess(supabaseAdmin as unknown as AdminDb, store.id);
    if (!hasProAccess)
      throw new Error("Cupons de desconto estão disponíveis apenas para lojas PRO.");

    let { data: coupon, error: couponError } = await supabaseAdmin
      .from("store_coupons")
      .select("code, discount_percent, applies_to_all_products")
      .eq("store_id", store.id)
      .eq("code", code)
      .eq("is_active", true)
      .maybeSingle();
    if (isMissingStorewideCouponColumn(couponError)) {
      const legacyQuery = await supabaseAdmin
        .from("store_coupons")
        .select("code, discount_percent")
        .eq("store_id", store.id)
        .eq("code", code)
        .eq("is_active", true)
        .maybeSingle();
      coupon = legacyQuery.data as typeof coupon;
      couponError = legacyQuery.error;
    }
    if (couponError) throw new Error("Não foi possível validar o cupom. Tente novamente.");
    if (!coupon) throw new Error("Cupom inválido ou desativado.");

    return {
      code: coupon.code,
      discountPercent: Number(coupon.discount_percent),
      appliesToAllProducts:
        "applies_to_all_products" in coupon && coupon.applies_to_all_products === true,
    };
  });
