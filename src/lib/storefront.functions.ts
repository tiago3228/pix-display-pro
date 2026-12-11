import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  getStoreNicheModule,
  isNeutralCategoryName,
  isFashionStoreCategory,
  isConfectioneryStoreCategory,
  isPizzeriaStoreCategory,
} from "@/lib/store-niche";
import { validateConfectioneryCustomerContact } from "@/lib/confectionery-checkout";
import { createPublicClient } from "./supabase-public.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { brl, normalizePhone } from "@/lib/format";
import { getDefaultConfectioneryBanners } from "@/lib/confectionery-banners";
import {
  applyCouponToUnitPrice,
  applyGenericOfferToVariantPrice,
  isMissingStorewideCouponColumn,
  isProductEligibleForCoupon,
  isValidCouponCode,
  normalizeCouponCode,
} from "@/lib/coupons";
import { isJewelryOfferCurrent } from "@/lib/jewelry";
import { deliveryTotal } from "./delivery";
import { canUseManualPremiumDelivery } from "./fashion-delivery";
import { filterCategoriesWithProducts } from "./storefront-visibility";
import {
  isMissingBannerCtaVisibilityColumn,
  isMissingBannerDurationColumn,
} from "./storefront-banners";
import {
  hasStoreProAccess,
  quoteForStore,
  readCanonicalDeliveryConfig,
  type AdminDb,
} from "./delivery-config.server";
import { isSafeStoreAssetPath } from "./premium-storefront.schemas";
import type { ServerSupabaseAdmin } from "./server-supabase.types";
import type { LooseMarketplaceDb } from "./mercadopago-marketplace.functions";
import { buildCheckoutStockAdjustments } from "./checkout-stock";

export type StorefrontVariant = {
  id: string;
  label: string;
  price: number | null;
  stock: number;
  is_available: boolean;
  sku: string | null;
  image: string | null;
};

export type StorefrontProduct = {
  id: string;
  module:
    | "roupas"
    | "roupas_esportivas"
    | "roupas_treino"
    | "calcados"
    | "cafeteria"
    | "marmitaria"
    | "joias"
    | "informatica";
  mealPeriod: "lunch" | "dinner" | "both";
  deliveryEnabled: boolean;
  name: string;
  description: string;
  brand?: string | null;
  model?: string | null;
  collection?: string | null;
  isCustomized?: boolean;
  price: number;
  originalPrice: number | null;
  couponEligible: boolean;
  couponExcludedFromStorewide?: boolean;
  image: string | null;
  images: string[];
  stock: number;
  track_stock: boolean;
  is_available: boolean;
  manual_sold_out: boolean;
  is_featured: boolean;
  has_variants: boolean;
  category_id: string | null;
  options: { id: string; name: string; values: string[] }[];
  variants: StorefrontVariant[];
  orderEnabled: boolean;
  orderUnitPrice: number | null;
  orderMinQuantity: number;
  orderMaxQuantity: number | null;
  orderLeadTime: string | null;
  orderNotes: string | null;
  orderProgressivePricing: boolean;
  orderTiers: { minQuantity: number; unitPrice: number }[];
  purchaseEnabled: boolean;
  quantityEnabled: boolean;
  priceVisible: boolean;
  showPriceFrom: boolean;
  quoteEnabled: boolean;
  sportsNodeIds: string[];
  sportsProductType: string | null;
  sportsAudience: string | null;
  sportsIsRetro: boolean;
  sportsIsNewRelease: boolean;
  sportsIsCustomized: boolean;
  sportsOfferActive: boolean;
  sportsOriginalPrice: number | null;
  sportsOfferPrice: number | null;
  sportsOfferPercent: number | null;
  sportsCollectionNames: string[];
  shoeBrand: string | null;
  shoeModel: string | null;
  jewelryMaterial: string | null;
  jewelryPlating: string | null;
  jewelryColor: string | null;
  jewelryStone: string | null;
  jewelryIsNewRelease: boolean;
  jewelryOfferActive: boolean;
  jewelryOriginalPrice: number | null;
  maxInstallments: number;
  jewelryOfferPrice: number | null;
  jewelryOfferPercent: number | null;
  jewelryOfferExpiresAt: string | null;
};

export type StorefrontSportsNode = {
  id: string;
  parent_id: string | null;
  node_type: string;
  name: string;
  logo_url: string | null;
  banner_url: string | null;
  primary_color: string | null;
  secondary_color: string | null;
};
export type StorefrontSportsCollection = {
  id: string;
  name: string;
  description: string;
  image_url: string | null;
  banner_url: string | null;
  is_featured: boolean;
};

export type Storefront = {
  store: {
    id: string;
    slug: string;
    name: string;
    seller_name: string;
    description: string;
    category: string;
    whatsapp: string;
    instagram: string | null;
    logo: string | null;
    banner: string | null;
    primary_color: string;
    secondary_color: string;
    accent_color: string;
    background_color: string;
    text_color: string;
    button_color: string;
    theme_palette: Record<string, string>;
    promo_banners: {
      title: string;
      subtitle: string;
      cta_label: string;
      cta_href: string;
      content_visible: boolean;
      cta_visible: boolean;
      image_url: string | null;
      duration_seconds: number;
    }[];
    promo_banner: {
      title: string;
      subtitle: string;
      cta_label: string;
      cta_href: string;
      content_visible: boolean;
      cta_visible: boolean;
      image_url: string | null;
    } | null;
    welcome_message: string;
    pix_key: string;
    pix_key_type: string;
    accept_pix: boolean;
    allow_installments: boolean;
    max_installments: number;
    min_installment_amount: number;
    is_premium: boolean;
  };
  categories: { id: string; name: string; module?: string; image: string | null }[];
  sports: {
    settings: {
      name: string;
      description: string;
      primary_node_id: string | null;
      logo_url: string | null;
      banner_url: string | null;
      primary_color: string;
      secondary_color: string;
      background_color: string;
      text_color: string;
    } | null;
    nodes: StorefrontSportsNode[];
    collections: StorefrontSportsCollection[];
  };
  products: StorefrontProduct[];
  pizzeria: PublicPizzeria | null;
  deliveryAvailable: boolean;
} | null;

export type PublicPizzeria = {
  deliveryAvailable: boolean;
  displayName: string | null;
  instructions: string;
  allowHalf: boolean;
  allowQuarter: boolean;
  requireBorder: boolean;
  requireSauce: boolean;
  requireAdditional: boolean;
  requireDrink: boolean;
  sizes: { id: string; name: string; diameterCm: number | null; maxFlavors: number }[];
  flavors: {
    id: string;
    name: string;
    description: string;
    category: string;
    image: string | null;
    prices: Record<string, number>;
  }[];
  addons: {
    id: string;
    group: "borda" | "bebida" | "molho" | "adicional";
    name: string;
    description: string;
    price: number;
    image: string | null;
  }[];
};

type StorefrontProductDbRow = {
  id: string;
  module:
    | "roupas"
    | "roupas_esportivas"
    | "roupas_treino"
    | "calcados"
    | "cafeteria"
    | "marmitaria"
    | "joias"
    | "informatica";
  name: string;
  description: string;
  brand: string | null;
  clothing_model: string | null;
  clothing_collection: string | null;
  is_customized: boolean;
  price: number | string;
  original_price: number | string | null;
  coupon_enabled?: boolean | null;
  exclude_from_storewide_coupons?: boolean | null;
  purchase_enabled?: boolean | null;
  quantity_enabled?: boolean | null;
  price_visible?: boolean | null;
  show_price_from?: boolean | null;
  quote_enabled?: boolean | null;
  image_url: string | null;
  stock: number;
  track_stock: boolean;
  is_available: boolean;
  manual_sold_out?: boolean | null;
  is_featured: boolean;
  has_variants: boolean;
  is_hidden: boolean;
  category_id: string | null;
  meal_period?: "lunch" | "dinner" | "both" | null;
  delivery_enabled?: boolean | null;
  order_enabled: boolean;
  order_unit_price: number | string | null;
  order_min_quantity: number;
  order_max_quantity: number | null;
  order_lead_time: string | null;
  order_notes: string | null;
  order_progressive_pricing: boolean;
  sports_product_type: string | null;
  sports_audience: string | null;
  sports_is_retro: boolean;
  sports_is_new_release: boolean;
  sports_is_customized: boolean;
  sports_offer_active: boolean;
  sports_original_price: number | string | null;
  sports_offer_price: number | string | null;
  sports_offer_percent: number | null;
  shoe_brand_id: string | null;
  shoe_model_id: string | null;
  shoe_brands?: { name: string } | null;
  shoe_models?: { name: string } | null;
  shoe_authenticity: "original" | "replica";
  shoe_gender: string | null;
  shoe_size: string | null;
  shoe_color: string | null;
  jewelry_material: string | null;
  jewelry_plating: string | null;
  jewelry_color: string | null;
  jewelry_stone: string | null;
  jewelry_is_new_release: boolean;
  jewelry_offer_active: boolean;
  jewelry_original_price: number | string | null;
  max_installments?: number | null;
  jewelry_offer_price: number | string | null;
  jewelry_offer_percent: number | null;
  jewelry_offer_expires_at: string | null;
};

function normalizeCategoryText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function inferLegacyJewelryCategoryId(
  productName: string,
  categories: { id: string; name: string }[],
) {
  const name = normalizeCategoryText(productName);
  const jewelryCategory = [
    { pattern: /\b(?:anel|aneis)\b/, category: "aneis" },
    { pattern: /\baliancas?\b/, category: "aliancas" },
    { pattern: /\bcolares?\b/, category: "colares" },
    { pattern: /\bcorrentes?\b/, category: "correntes" },
    { pattern: /\bbrincos?\b/, category: "brincos" },
    { pattern: /\bpulseiras?\b/, category: "pulseiras" },
    { pattern: /\bpingentes?\b/, category: "pingentes" },
    { pattern: /\bconjuntos?\b/, category: "conjuntos" },
    { pattern: /\brelogios?\b/, category: "relogios" },
    { pattern: /\bpresentes?\b/, category: "presentes" },
  ].find((item) => item.pattern.test(name))?.category;
  const targetCategory = jewelryCategory
    ? categories.find((category) => normalizeCategoryText(category.name).includes(jewelryCategory))
    : categories.find((category) => normalizeCategoryText(category.name) === "geral");
  return (
    targetCategory?.id ??
    categories.find((category) => normalizeCategoryText(category.name) === "geral")?.id ??
    null
  );
}

export const getStorefront = createServerFn({ method: "GET" })
  .validator((data: { slug: string }) => z.object({ slug: z.string().min(1) }).parse(data))
  .handler(async ({ data }): Promise<Storefront> => {
    const supabase = createPublicClient();
    // A leitura pública passa por uma função segura que devolve apenas os
    // campos necessários para a vitrine (sem owner_id nem dados internos).
    const { data: stores } = await supabase.rpc("get_public_store", { _slug: data.slug });
    const store = stores?.[0] ?? null;

    if (!store) return null;
    const activeModule = getStoreNicheModule(store.category);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: premiumStore } = await supabaseAdmin
      .from("stores")
      .select("plan, pro_trial_ends_at")
      .eq("id", store.id)
      .maybeSingle();
    const isPremiumStore = Boolean(
      (store as typeof store & { is_premium?: boolean }).is_premium ??
      (premiumStore?.plan === "pro" ||
        (premiumStore?.pro_trial_ends_at != null &&
          new Date(premiumStore.pro_trial_ends_at).getTime() > Date.now())),
    );

    const productSelect =
      "id, module, name, description, max_installments, brand, clothing_model, clothing_collection, is_customized, price, original_price, coupon_enabled, exclude_from_storewide_coupons, purchase_enabled, quantity_enabled, price_visible, show_price_from, quote_enabled, image_url, stock, track_stock, is_available, manual_sold_out, is_featured, has_variants, category_id, position, meal_period, delivery_enabled, order_enabled, order_unit_price, order_min_quantity, order_max_quantity, order_lead_time, order_notes, order_progressive_pricing, sports_product_type, sports_audience, sports_is_retro, sports_is_new_release, sports_is_customized, sports_offer_active, sports_original_price, sports_offer_price, sports_offer_percent, shoe_brand_id, shoe_model_id, shoe_brands(name), shoe_models(name), shoe_authenticity, shoe_gender, shoe_size, shoe_color, jewelry_material, jewelry_plating, jewelry_color, jewelry_stone, jewelry_is_new_release, jewelry_original_price, jewelry_offer_active, jewelry_offer_percent, jewelry_offer_expires_at";
    const legacyProductSelect = productSelect.replace(", exclude_from_storewide_coupons", "");
    const loadStorefrontProducts = (selection: string) => {
      let query = supabase.from("products").select(selection).eq("store_id", store.id);
      query = query.or(
        activeModule === "joias"
          ? "module.eq.joias,and(module.eq.roupas,category_id.is.null)"
          : `module.eq.${activeModule}`,
      );
      return query.eq("is_hidden", false).order("position");
    };
    const [{ data: categories }, initialProducts] = await Promise.all([
      supabase
        .from("categories")
        .select("id, name, module, position, is_active, image_url")
        .eq("store_id", store.id)
        .eq("module", activeModule)
        .order("position"),
      loadStorefrontProducts(productSelect),
    ]);

    let productsRaw = initialProducts.data;
    let productsError = initialProducts.error;
    if (isMissingStorewideCouponColumn(productsError)) {
      const legacyProducts = await loadStorefrontProducts(legacyProductSelect);
      productsRaw = (legacyProducts.data as unknown as Record<string, unknown>[] | null)?.map(
        (product) => ({
          ...product,
          exclude_from_storewide_coupons: false,
        }),
      ) as unknown as typeof productsRaw;
      productsError = legacyProducts.error;
    }
    if (productsError) throw new Error("Não foi possível carregar os produtos da loja.");
    const products = (productsRaw ?? []) as unknown as StorefrontProductDbRow[];
    const legacyJewelryCategoryIds = new Map<string, string | null>();
    const storefrontProducts = products.filter((product) => {
      if (product.module === activeModule) return true;
      if (activeModule !== "joias" || product.module !== "roupas" || product.category_id !== null) {
        return false;
      }
      legacyJewelryCategoryIds.set(
        product.id,
        inferLegacyJewelryCategoryId(
          product.name,
          (categories ?? []).map(({ id, name }) => ({ id, name })),
        ),
      );
      return true;
    });
    const activeCategories = (categories ?? []).filter((category) => {
      const item = category as unknown as { module?: string; is_active?: boolean };
      return (
        item.is_active !== false &&
        item.module === activeModule &&
        !isNeutralCategoryName(category.name)
      );
    });
    const neutralCategories = (categories ?? []).filter((category) => {
      const item = category as unknown as { module?: string; is_active?: boolean };
      return (
        item.is_active !== false &&
        item.module === activeModule &&
        isNeutralCategoryName(category.name)
      );
    });
    const defaultNeutral =
      neutralCategories.find(
        (category) =>
          category.module === activeModule &&
          category.name.trim().toLocaleLowerCase("pt-BR") === "geral",
      ) ??
      neutralCategories.find((category) => category.module === activeModule) ??
      neutralCategories[0];
    const visibleCategories = [...activeCategories, ...(defaultNeutral ? [defaultNeutral] : [])];
    const populatedCategories = filterCategoriesWithProducts(
      visibleCategories,
      storefrontProducts,
      (product) => legacyJewelryCategoryIds.get(product.id) ?? product.category_id,
    );
    const bannersNow = new Date().toISOString();
    const baseBannerColumns = "title, subtitle, cta_label, cta_href, image_url, content_visible";
    type PromoBannerRecord = {
      title: string;
      subtitle: string;
      cta_label: string;
      cta_href: string;
      image_url: string | null;
      content_visible: boolean | null;
      cta_visible?: boolean | null;
      duration_seconds?: number | null;
    };
    const queryActiveBanners = <Columns extends string>(columns: Columns) =>
      supabase
        .from("storefront_banners")
        .select(columns)
        .eq("store_id", store.id)
        .eq("is_active", true)
        .or("starts_at.is.null,starts_at.lte." + bannersNow)
        .or("ends_at.is.null,ends_at.gte." + bannersNow)
        .order("position")
        .order("created_at", { ascending: false });

    const { data: bannersWithOptionalColumns, error: initialBannerError } =
      await queryActiveBanners(`${baseBannerColumns}, cta_visible, duration_seconds`);
    let bannerRows = bannersWithOptionalColumns as unknown as PromoBannerRecord[] | null;
    let bannersError = initialBannerError;

    if (isMissingBannerCtaVisibilityColumn(bannersError)) {
      const { data: bannersWithoutCtaVisibility, error } = await queryActiveBanners(
        `${baseBannerColumns}, duration_seconds`,
      );
      bannerRows = bannersWithoutCtaVisibility as unknown as PromoBannerRecord[] | null;
      bannersError = error;
      if (isMissingBannerDurationColumn(bannersError)) {
        const { data: legacyBanners, error: legacyError } =
          await queryActiveBanners(baseBannerColumns);
        bannerRows = legacyBanners as unknown as PromoBannerRecord[] | null;
        bannersError = legacyError;
      }
    } else if (isMissingBannerDurationColumn(bannersError)) {
      const { data: bannersWithoutDuration, error } = await queryActiveBanners(
        `${baseBannerColumns}, cta_visible`,
      );
      bannerRows = bannersWithoutDuration as unknown as PromoBannerRecord[] | null;
      bannersError = error;
      if (isMissingBannerCtaVisibilityColumn(bannersError)) {
        const { data: legacyBanners, error: legacyError } =
          await queryActiveBanners(baseBannerColumns);
        bannerRows = legacyBanners as unknown as PromoBannerRecord[] | null;
        bannersError = legacyError;
      }
    }

    if (bannersError) {
      console.error("[storefront] falha ao buscar banners", {
        storeId: store.id,
        code: bannersError.code,
      });
    }
    const promoBanners = (bannersError ? [] : (bannerRows ?? [])).map((banner) => ({
      ...banner,
      cta_visible: banner.cta_visible === true,
      duration_seconds: banner.duration_seconds ?? 5,
    }));
    const defaultConfectioneryBanners = getDefaultConfectioneryBanners({
      isPremium: isPremiumStore,
      category: store.category,
      hasConfiguredBanners: Boolean(bannersError || promoBanners.length || store.banner_url),
    });
    const storefrontPromoBanners = promoBanners.length
      ? promoBanners
      : defaultConfectioneryBanners.map((banner) => ({
          title: banner.title,
          subtitle: banner.subtitle,
          cta_label: banner.ctaLabel,
          cta_href: banner.ctaHref,
          content_visible: banner.contentVisible,
          cta_visible: banner.ctaVisible,
          image_url: banner.imageUrl,
          duration_seconds: banner.durationSeconds,
        }));
    const promoBanner = storefrontPromoBanners[0] ?? null;
    const productIds = storefrontProducts.map((p) => p.id);
    // These tables are introduced by the migrations in this change; generated
    // Supabase types are refreshed by Lovable when the SQL is published.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const publicDb = supabase as unknown as { from: (table: string) => any };
    const [
      { data: sportsSettings },
      { data: sportsNodes },
      { data: productSports },
      { data: sportsCollections },
      { data: collectionProducts },
    ] = await Promise.all([
      publicDb
        .from("sports_settings")
        .select(
          "name, description, primary_node_id, logo_url, banner_url, primary_color, secondary_color, background_color, text_color",
        )
        .eq("store_id", store.id)
        .maybeSingle(),
      publicDb
        .from("sports_nodes")
        .select(
          "id, parent_id, node_type, name, logo_url, banner_url, primary_color, secondary_color",
        )
        .eq("store_id", store.id)
        .eq("is_active", true)
        .order("sort_order")
        .order("name"),
      productIds.length
        ? publicDb.from("product_sports").select("product_id, node_id").in("product_id", productIds)
        : Promise.resolve({ data: [] }),
      publicDb
        .from("sports_collections")
        .select("id, name, description, image_url, banner_url, is_featured")
        .eq("store_id", store.id)
        .eq("is_active", true)
        .order("sort_order")
        .order("name"),
      publicDb
        .from("sports_collection_products")
        .select("collection_id, product_id")
        .in(
          "product_id",
          productIds.length ? productIds : ["00000000-0000-0000-0000-000000000000"],
        ),
    ]);
    const { data: gallery } = productIds.length
      ? await supabase
          .from("product_images")
          .select("product_id, image_url, position")
          .in("product_id", productIds)
          .order("position")
      : { data: [] as { product_id: string; image_url: string; position: number }[] };
    const [{ data: options }, { data: variants }, { data: orderTiers }] = await Promise.all([
      productIds.length
        ? supabase
            .from("product_options")
            .select("id, product_id, name, position, product_option_values(id, value, position)")
            .in("product_id", productIds)
            .order("position")
        : Promise.resolve({ data: [] as never[] }),
      productIds.length
        ? supabase
            .from("product_variants")
            .select("id, product_id, label, price, stock, is_available, sku, image_url")
            .in("product_id", productIds)
        : Promise.resolve({ data: [] as never[] }),
      productIds.length
        ? supabase
            .from("product_order_tiers")
            .select("product_id, min_quantity, unit_price")
            .in("product_id", productIds)
            .order("min_quantity")
        : Promise.resolve({ data: [] as never[] }),
    ]);

    const admin = supabaseAdmin as unknown as AdminDb & LooseDb;
    const [{ data: assetOwner }, pizzeriaRaw, fashionDeliveryAvailable] = await Promise.all([
      supabaseAdmin.from("stores").select("owner_id").eq("id", store.id).maybeSingle(),
      isPizzeriaStoreCategory(store.category)
        ? loadPizzeriaRows(publicDb as unknown as LooseDb, admin, store.id)
        : Promise.resolve(null),
      isFashionStoreCategory(store.category)
        ? (async () => {
            try {
              if (!(await hasStoreProAccess(admin, store.id))) return false;
              return Boolean(
                (await readCanonicalDeliveryConfig(admin, store.id, "generic"))?.enabled,
              );
            } catch (error) {
              console.warn("[delivery] disponibilidade de moda indisponível", {
                storeId: store.id,
                reason: error instanceof Error ? error.name : "unknown",
              });
              return false;
            }
          })()
        : Promise.resolve(false),
    ]);
    const assetOwnerId = assetOwner?.owner_id ?? "";

    const paths = [
      ...(pizzeriaRaw?.flavors ?? []).map((f) => f.image_url),
      ...(pizzeriaRaw?.addons ?? []).map((a) => a.image_url),
      store.logo_url,
      store.banner_url,
      ...(promoBanners ?? []).map((banner) => banner.image_url),
      sportsSettings?.logo_url,
      sportsSettings?.banner_url,
      ...storefrontProducts.map((p) => p.image_url),
      ...(categories ?? []).map((c) => c.image_url),
      ...(variants ?? []).map((variant) => variant.image_url),
      ...(gallery ?? []).map((g) => g.image_url),
    ].filter(
      (path): path is string =>
        typeof path === "string" &&
        !path.startsWith("http") &&
        isSafeStoreAssetPath(path, assetOwnerId),
    );
    const signed = new Map<string, string>();
    if (paths.length) {
      // O bucket é privado; assinamos apenas os caminhos referenciados pela loja.
      const { data: urls, error: signingError } = await supabaseAdmin.storage
        .from("store-assets")
        .createSignedUrls(paths, 60 * 60);
      if (signingError) {
        console.error("[storefront] falha ao assinar imagens", {
          bucket: "store-assets",
          count: paths.length,
          message: signingError.message,
        });
      }
      for (const entry of urls ?? []) {
        if (entry.path && entry.signedUrl) signed.set(entry.path, entry.signedUrl);
      }
    }
    const resolve = (p: string | null) => {
      if (!p) return null;
      if (p.startsWith("http") || /^\/assets\/confeitaria\/[a-z0-9-]+\.webp$/i.test(p)) {
        return p;
      }
      return signed.get(p) ?? null;
    };

    return {
      store: {
        id: store.id,
        slug: store.slug,
        name: store.name,
        seller_name: store.seller_name,
        description: store.description,
        category: store.category,
        whatsapp: store.whatsapp,
        instagram: store.instagram,
        logo: resolve(store.logo_url),
        banner: resolve(store.banner_url),
        primary_color: store.primary_color,
        secondary_color: store.secondary_color ?? "#0f766e",
        accent_color: store.accent_color ?? "#f59e0b",
        background_color: store.background_color ?? "#f8fafc",
        text_color: store.text_color ?? "#111827",
        button_color: store.button_color ?? store.primary_color,
        theme_palette: (store.theme_palette as Record<string, string> | null | undefined) ?? {},
        promo_banners: storefrontPromoBanners.map((banner) => ({
          title: banner.title,
          subtitle: banner.subtitle,
          cta_label: banner.cta_label,
          cta_href: banner.cta_href,
          content_visible: banner.content_visible !== false,
          cta_visible: banner.cta_visible === true,
          image_url: resolve(banner.image_url),
          duration_seconds: banner.duration_seconds ?? 5,
        })),
        promo_banner: promoBanner
          ? {
              title: promoBanner.title,
              subtitle: promoBanner.subtitle,
              cta_label: promoBanner.cta_label,
              cta_href: promoBanner.cta_href,
              content_visible: promoBanner.content_visible !== false,
              cta_visible: promoBanner.cta_visible === true,
              image_url: promoBanner.image_url,
            }
          : null,
        welcome_message: store.welcome_message,
        pix_key: store.pix_key,
        pix_key_type: store.pix_key_type,
        accept_pix: store.accept_pix,
        // Parcelamento é um recurso PRO: a própria função do banco já aplica a regra.
        allow_installments: store.allow_installments,

        max_installments: store.max_installments,
        min_installment_amount: Number(store.min_installment_amount),
        // A migration pública adiciona a flag antes da atualização dos tipos gerados.
        is_premium: isPremiumStore,
      },
      categories: populatedCategories.map((c) => {
        const category = c as unknown as {
          id: string;
          name: string;
          module?: string;
          image_url?: string | null;
        };
        return {
          id: category.id,
          name: category.name,
          image: resolve(category.image_url ?? null),
          ...(category.module === undefined ? {} : { module: category.module }),
        };
      }),
      sports: {
        settings:
          activeModule === "roupas_esportivas" && sportsSettings
            ? {
                name: sportsSettings.name,
                description: sportsSettings.description,
                primary_node_id: sportsSettings.primary_node_id,
                logo_url: resolve(sportsSettings.logo_url),
                banner_url: resolve(sportsSettings.banner_url),
                primary_color: sportsSettings.primary_color,
                secondary_color: sportsSettings.secondary_color,
                background_color: sportsSettings.background_color,
                text_color: sportsSettings.text_color,
              }
            : null,
        nodes:
          activeModule === "roupas_esportivas"
            ? ((sportsNodes ?? []) as StorefrontSportsNode[])
            : [],
        collections:
          activeModule === "roupas_esportivas"
            ? ((sportsCollections ?? []) as StorefrontSportsCollection[])
            : [],
      },
      products: storefrontProducts.map((p) => {
        // Produtos legados sem categoria herdaram o módulo roupas por padrão.
        const legacyJewelryCategoryId = legacyJewelryCategoryIds.get(p.id);
        return {
          id: p.id,
          module: legacyJewelryCategoryIds.has(p.id) ? "joias" : (p.module ?? activeModule),
          name: p.name,
          description: p.description,
          brand: p.brand ?? null,
          model: p.clothing_model ?? null,
          collection: p.clothing_collection ?? null,
          isCustomized: Boolean(p.is_customized),
          price: Number(p.price),
          originalPrice: p.original_price == null ? null : Number(p.original_price),
          couponEligible: Boolean(p.coupon_enabled),
          couponExcludedFromStorewide: Boolean(p.exclude_from_storewide_coupons),
          purchaseEnabled: p.purchase_enabled !== false,
          quantityEnabled: p.quantity_enabled !== false,
          priceVisible: p.price_visible !== false,
          showPriceFrom: p.show_price_from === true,
          quoteEnabled: Boolean(p.quote_enabled),
          image: resolve(p.image_url),
          images: (() => {
            const list = (gallery ?? [])
              .filter((g) => g.product_id === p.id)
              .map((g) => resolve(g.image_url))
              .filter((u): u is string => Boolean(u));
            const main = resolve(p.image_url);
            if (main && !list.includes(main)) list.unshift(main);
            return list;
          })(),
          stock: p.stock,
          track_stock: p.track_stock,
          is_available: p.is_available,
          manual_sold_out: Boolean(p.manual_sold_out),
          is_featured: p.is_featured,
          has_variants: p.has_variants,
          category_id: legacyJewelryCategoryId ?? p.category_id,
          mealPeriod: p.meal_period ?? "both",
          deliveryEnabled: Boolean(p.delivery_enabled),
          options: (options ?? [])
            .filter((o) => o.product_id === p.id)
            .map((o) => ({
              id: o.id,
              name: o.name,
              values: (o.product_option_values ?? [])
                .slice()
                .sort((a, b) => a.position - b.position)
                .map((v) => v.value),
            })),
          variants: (variants ?? [])
            .filter((v) => v.product_id === p.id)
            .map((v) => ({
              id: v.id,
              label: v.label,
              price: v.price === null ? null : Number(v.price),
              stock: v.stock,
              is_available: v.is_available,
              sku: v.sku ?? null,
              image: resolve(v.image_url),
            })),
          orderEnabled: Boolean(p.order_enabled),
          orderUnitPrice: p.order_unit_price === null ? null : Number(p.order_unit_price),
          orderMinQuantity: Number(p.order_min_quantity ?? 1),
          orderMaxQuantity: p.order_max_quantity === null ? null : Number(p.order_max_quantity),
          orderLeadTime: p.order_lead_time ?? null,
          orderNotes: p.order_notes ?? null,
          orderProgressivePricing: Boolean(p.order_progressive_pricing),
          orderTiers: (orderTiers ?? [])
            .filter((tier) => tier.product_id === p.id)
            .map((tier) => ({
              minQuantity: Number(tier.min_quantity),
              unitPrice: Number(tier.unit_price),
            })),
          sportsNodeIds: (productSports ?? [])
            .filter((link: { product_id: string }) => link.product_id === p.id)
            .map((link: { node_id: string }) => link.node_id),
          sportsProductType: p.sports_product_type ?? null,
          sportsAudience: p.sports_audience ?? null,
          sportsIsRetro: Boolean(p.sports_is_retro),
          sportsIsNewRelease: Boolean(p.sports_is_new_release),
          sportsIsCustomized: Boolean(p.sports_is_customized),
          sportsOfferActive: Boolean(p.sports_offer_active),
          sportsOriginalPrice:
            p.sports_original_price === null ? null : Number(p.sports_original_price),
          sportsOfferPrice: p.sports_offer_price === null ? null : Number(p.sports_offer_price),
          sportsOfferPercent:
            p.sports_offer_percent === null ? null : Number(p.sports_offer_percent),
          shoeBrand: p.shoe_brands?.name ?? null,
          shoeModel: p.shoe_models?.name ?? null,
          sportsCollectionNames: (collectionProducts ?? [])
            .filter((link: { product_id: string }) => link.product_id === p.id)
            .map(
              (link: { collection_id: string }) =>
                (sportsCollections ?? []).find(
                  (collection: { id: string; name: string }) =>
                    collection.id === link.collection_id,
                )?.name,
            )
            .filter((name: string | undefined): name is string => Boolean(name)),
          jewelryMaterial: p.jewelry_material ?? null,
          jewelryPlating: p.jewelry_plating ?? null,
          jewelryColor: p.jewelry_color ?? null,
          jewelryStone: p.jewelry_stone ?? null,
          jewelryIsNewRelease: Boolean(p.jewelry_is_new_release),
          jewelryOfferActive: Boolean(p.jewelry_offer_active),
          jewelryOriginalPrice:
            p.jewelry_original_price == null ? null : Number(p.jewelry_original_price),
          jewelryOfferPrice: p.jewelry_offer_price == null ? null : Number(p.jewelry_offer_price),
          jewelryOfferPercent: p.jewelry_offer_percent ?? null,
          jewelryOfferExpiresAt: p.jewelry_offer_expires_at ?? null,
          maxInstallments: Number(p.max_installments ?? 1),
        };
      }),
      pizzeria: pizzeriaRaw ? mapPizzeria(pizzeriaRaw, resolve) : null,
      deliveryAvailable: fashionDeliveryAvailable,
    };
  });

type PizzeriaRows = {
  settings: {
    delivery_enabled?: boolean;
    display_name: string | null;
    order_instructions: string;
    allow_half_flavors: boolean;
    allow_quarter_flavors: boolean;
    require_size?: boolean;
    require_flavors?: boolean;
    require_border?: boolean;
    require_sauce?: boolean;
    require_additional?: boolean;
    require_drink?: boolean;
  } | null;
  sizes: { id: string; name: string; diameter_cm: number | null; max_flavors: number }[];
  flavors: {
    id: string;
    name: string;
    description: string;
    category: string;
    image_url: string | null;
  }[];
  prices: { size_id: string; flavor_id: string; price: number }[];
  addons: {
    id: string;
    group_key: string;
    name: string;
    description: string;
    price: number;
    image_url: string | null;
  }[];
};

type LooseDb = Pick<ServerSupabaseAdmin, "from">;

type PizzeriaSettingsRow = NonNullable<PizzeriaRows["settings"]>;
type StoreModuleRow = { id: string };

/** Lê catálogo público e apenas campos allowlisted da configuração no servidor. */
async function loadPizzeriaRows(
  db: LooseDb,
  admin: AdminDb & LooseDb,
  storeId: string,
): Promise<PizzeriaRows | null> {
  const { data: moduleRow } = await db
    .from<StoreModuleRow>("store_modules")
    .select("id")
    .eq("store_id", storeId)
    .eq("module", "pizzaria")
    .eq("is_active", true)
    .maybeSingle();
  if (!moduleRow || !(await hasStoreProAccess(admin, storeId))) return null;
  const [settings, sizes, flavors, prices, addons, deliveryConfig] = await Promise.all([
    admin
      .from<PizzeriaSettingsRow>("pizzeria_settings")
      .select(
        "display_name, order_instructions, allow_half_flavors, allow_quarter_flavors, require_size, require_flavors, require_border, require_sauce, require_additional, require_drink",
      )
      .eq("store_id", storeId)
      .maybeSingle(),
    db
      .from<PizzeriaRows["sizes"]>("pizzeria_sizes")
      .select("id, name, diameter_cm, max_flavors")
      .eq("store_id", storeId)
      .eq("is_active", true)
      .order("sort_order"),
    db
      .from<PizzeriaRows["flavors"]>("pizzeria_flavors")
      .select("id, name, description, category, image_url")
      .eq("store_id", storeId)
      .eq("is_active", true)
      .order("sort_order")
      .order("name"),
    db
      .from<PizzeriaRows["prices"]>("pizzeria_flavor_prices")
      .select("size_id, flavor_id, price")
      .eq("store_id", storeId),
    db
      .from<PizzeriaRows["addons"]>("pizzeria_addons")
      .select("id, group_key, name, description, price, image_url")
      .eq("store_id", storeId)
      .eq("is_active", true)
      .order("sort_order")
      .order("name"),
    readCanonicalDeliveryConfig(admin, storeId),
  ]);
  if (settings.error || sizes.error || flavors.error || prices.error || addons.error) {
    throw new Error("Não foi possível carregar o cardápio da pizzaria.");
  }
  const rows: PizzeriaRows = {
    settings: settings.data
      ? { ...settings.data, delivery_enabled: deliveryConfig?.enabled ?? false }
      : null,
    sizes: sizes.data ?? [],
    flavors: flavors.data ?? [],
    prices: prices.data ?? [],
    addons: addons.data ?? [],
  };
  if (!rows.sizes.length || !rows.flavors.length) return null;
  return rows;
}

function mapPizzeria(
  rows: PizzeriaRows,
  resolve: (p: string | null) => string | null,
): PublicPizzeria {
  const s = rows.settings;
  return {
    deliveryAvailable: Boolean(s?.delivery_enabled),
    displayName: s?.display_name ?? null,
    instructions: s?.order_instructions ?? "",
    allowHalf: s?.allow_half_flavors ?? true,
    allowQuarter: s?.allow_quarter_flavors ?? true,
    requireBorder: Boolean(s?.require_border),
    requireSauce: Boolean(s?.require_sauce),
    requireAdditional: Boolean(s?.require_additional),
    requireDrink: Boolean(s?.require_drink),
    sizes: rows.sizes.map((z) => ({
      id: z.id,
      name: z.name,
      diameterCm: z.diameter_cm,
      maxFlavors: Math.max(1, Number(z.max_flavors) || 1),
    })),
    flavors: rows.flavors
      .map((f) => ({
        id: f.id,
        name: f.name,
        description: f.description ?? "",
        category: f.category ?? "",
        image: resolve(f.image_url),
        prices: Object.fromEntries(
          rows.prices.filter((p) => p.flavor_id === f.id).map((p) => [p.size_id, Number(p.price)]),
        ),
      }))
      .filter((f) => Object.keys(f.prices).length > 0),
    addons: rows.addons
      .filter((a) => ["borda", "bebida", "molho", "adicional"].includes(a.group_key))
      .map((a) => ({
        id: a.id,
        group: a.group_key as PublicPizzeria["addons"][number]["group"],
        name: a.name,
        description: a.description ?? "",
        price: Number(a.price),
        image: resolve(a.image_url),
      })),
  };
}

const orderSchema = z.object({
  storeId: z.string().uuid(),
  cardCheckout: z.boolean().default(false),
  cardCheckoutIdempotencyKey: z.string().min(16).max(120).optional(),
  couponCode: z.string().max(40).optional().default(""),
  fulfillmentType: z.enum(["delivery", "pickup"]).default("pickup"),
  customerName: z.string().max(120).optional().default(""),
  customerWhatsapp: z.string().max(30).optional().default(""),
  note: z.string().max(500).optional().default(""),
  deliveryAddress: z
    .object({
      cep: z.string().max(9),
      address: z.string().max(160),
      number: z.string().max(20),
      complement: z.string().max(100).optional().default(""),
      neighborhood: z.string().max(100),
      city: z.string().max(100),
      state: z.string().max(2),
    })
    .nullable()
    .optional(),
  paymentDeclared: z.boolean().default(false),
  paymentMethod: z.enum(["pix_avista", "parcelado"]).default("pix_avista"),
  installments: z.number().int().min(1).max(12).default(1),
  receiptPath: z
    .string()
    .max(300)
    .regex(/^receipts\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$/i)
    .nullable()
    .optional(),
  items: z
    .array(
      z
        .object({
          productId: z.string().uuid().nullable().optional(),
          variantId: z.string().uuid().nullable().optional(),
          variantLabel: z.string().max(120).nullable().optional(),
          quantity: z.number().int().min(1).max(99),
          pizza: z
            .object({
              sizeId: z.string().uuid(),
              flavorIds: z.array(z.string().uuid()).min(1).max(4),
              addonIds: z.array(z.string().uuid()).max(20).default([]),
            })
            .nullable()
            .optional(),
          addonId: z.string().uuid().nullable().optional(),
        })
        .refine(
          (item) => [item.productId, item.pizza, item.addonId].filter(Boolean).length === 1,
          "Item de pedido inválido",
        ),
    )
    .min(1)
    .max(50),
});

/** Public endpoint: the buyer has no account, so the order is written server-side. */
export const submitOrder = createServerFn({ method: "POST" })
  .validator((data: unknown) => orderSchema.parse(data))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const marketplaceDb = supabaseAdmin as unknown as LooseMarketplaceDb;

    const { data: store } = await supabaseAdmin
      .from("stores")
      .select(
        "id, slug, name, is_active, plan, pro_trial_ends_at, allow_installments, max_installments, min_installment_amount, default_ddd, category",
      )
      .eq("id", data.storeId)
      .maybeSingle();
    if (!store || !store.is_active) throw new Error("Loja indisponível");
    const admin = supabaseAdmin as unknown as AdminDb & LooseDb;
    const hasProAccess = await hasStoreProAccess(admin, store.id);
    if (hasProAccess && isConfectioneryStoreCategory(store.category)) {
      const contactError = validateConfectioneryCustomerContact(
        data.customerName,
        data.customerWhatsapp,
      );
      if (contactError) throw new Error(contactError);
    }
    const cardCheckout = data.cardCheckout === true;
    if (cardCheckout) {
      const { isMarketplaceCardEligible, marketplaceActivationEnabled } =
        await import("@/lib/mercadopago-marketplace.server");
      if (!marketplaceActivationEnabled()) {
        throw new Error("Pagamento com cartão ainda não está disponível para esta vitrine.");
      }
      if (!isMarketplaceCardEligible({ category: store.category, isPremium: hasProAccess })) {
        throw new Error(
          "Pagamento com cartão está disponível apenas para lojas Premium de moda elegíveis.",
        );
      }
      if (!data.cardCheckoutIdempotencyKey) {
        throw new Error("Não foi possível identificar esta tentativa de pagamento.");
      }
      // Check the owner's switch and completed setup before reserving any stock.
      const { accessTokenForStore } = await import("@/lib/mercadopago-marketplace.functions");
      await accessTokenForStore(marketplaceDb, store.id);
    }
    const requestedCouponCode = normalizeCouponCode(data.couponCode);
    let appliedCoupon: {
      code: string;
      discountPercent: number;
      appliesToAllProducts: boolean;
    } | null = null;
    if (requestedCouponCode) {
      if (!isValidCouponCode(requestedCouponCode)) throw new Error("Código de cupom inválido.");
      if (!hasProAccess)
        throw new Error("Cupons de desconto estão disponíveis apenas para lojas PRO.");
      let { data: coupon, error: couponError } = await admin
        .from("store_coupons")
        .select("code, discount_percent, applies_to_all_products")
        .eq("store_id", store.id)
        .eq("code", requestedCouponCode)
        .eq("is_active", true)
        .maybeSingle();
      if (isMissingStorewideCouponColumn(couponError)) {
        const legacyCoupon = await admin
          .from("store_coupons")
          .select("code, discount_percent")
          .eq("store_id", store.id)
          .eq("code", requestedCouponCode)
          .eq("is_active", true)
          .maybeSingle();
        coupon = legacyCoupon.data as typeof coupon;
        couponError = legacyCoupon.error;
      }
      if (couponError) throw new Error("Não foi possível validar o cupom. Tente novamente.");
      if (!coupon) throw new Error("Cupom inválido ou desativado.");
      const couponRow = coupon as unknown as {
        code: string;
        discount_percent: number;
        applies_to_all_products?: boolean | null;
      };
      appliedCoupon = {
        code: couponRow.code,
        discountPercent: Number(couponRow.discount_percent),
        appliesToAllProducts: couponRow.applies_to_all_products === true,
      };
    }
    if (data.receiptPath && !data.receiptPath.startsWith(`receipts/${store.id}/`)) {
      throw new Error("O comprovante não pertence a esta loja.");
    }
    let deliveryFee = 0;
    let deliveryDistance: number | null = null;
    let deliverySettingsUpdatedAt: string | null = null;
    let deliveryConfigSource: "legacy" | "generic" | null = null;
    const hasPizzeriaItems = data.items.some((i) => i.pizza || i.addonId);
    const isPizzeriaDeliveryStore = isPizzeriaStoreCategory(store.category);
    const isFashionDeliveryStore = isFashionStoreCategory(store.category);
    const requestingDelivery = data.fulfillmentType === "delivery";
    const isMarmitariaDeliveryStore = String(store.category ?? "")
      .toLowerCase()
      .includes("marmit");
    if (requestingDelivery && !data.deliveryAddress) {
      throw new Error("Informe o endereço completo para solicitar entrega.");
    }
    if (data.deliveryAddress) {
      const address = data.deliveryAddress;
      if (!/^\d{8}$/.test(address.cep.replace(/\D/g, ""))) {
        throw new Error("Informe um CEP válido para o endereço de entrega.");
      }
      if (
        ![address.address, address.number, address.neighborhood, address.city, address.state].every(
          (value) => value.trim(),
        )
      ) {
        throw new Error("Preencha o endereço completo de entrega.");
      }
    }
    if (requestingDelivery && isPizzeriaDeliveryStore && !hasPizzeriaItems) {
      throw new Error("A entrega desta loja exige um item do cardápio da pizzaria.");
    }
    if (
      requestingDelivery &&
      !isFashionDeliveryStore &&
      !isPizzeriaDeliveryStore &&
      !isMarmitariaDeliveryStore &&
      !canUseManualPremiumDelivery(hasProAccess, store.category)
    ) {
      throw new Error("A entrega sem cotação está disponível apenas para lojas Premium.");
    }
    if (hasPizzeriaItems) {
      const { data: moduleRow, error: moduleError } = await admin
        .from("store_modules")
        .select("id")
        .eq("store_id", store.id)
        .eq("module", "pizzaria")
        .eq("is_active", true)
        .maybeSingle();
      if (moduleError || !moduleRow || !hasProAccess) {
        throw new Error("O cardápio da pizzaria está indisponível.");
      }
      if (requestingDelivery) {
        const address = data.deliveryAddress!;
        const result = await quoteForStore(admin, store.id, address.cep);
        if (!result.allowed) throw new Error("Não atendemos entrega neste CEP.");
        deliveryFee = result.fee;
        deliveryDistance = result.distanceKm;
        deliverySettingsUpdatedAt = result.settingsUpdatedAt;
        const source = process.env["DELIVERY_CONFIG_SOURCE"] ?? "legacy";
        if (source !== "legacy" && source !== "generic") {
          throw new Error("Fonte de configuração de entrega inválida.");
        }
        deliveryConfigSource = source;
      }
    }
    const normalizedCustomerWhatsapp = data.customerWhatsapp
      ? normalizePhone(data.customerWhatsapp, store.default_ddd ?? "31").replace(/^55/, "")
      : "";

    const productItems = data.items
      .filter((i): i is typeof i & { productId: string } => Boolean(i.productId))
      .map((i) => ({ ...i, productId: i.productId }));
    const pizzeriaRows = await buildPizzeriaOrderRows(
      supabaseAdmin as unknown as LooseDb,
      store.id,
      data.items,
    );
    const noIds = ["00000000-0000-0000-0000-000000000000"];

    const productSelect =
      "id, module, name, price, original_price, coupon_enabled, exclude_from_storewide_coupons, store_id, is_hidden, is_available, manual_sold_out, order_enabled, stock, track_stock, has_variants, delivery_enabled, sports_offer_active, sports_offer_price, jewelry_offer_active, jewelry_offer_price, jewelry_offer_expires_at";
    const legacyProductSelect = productSelect.replace(", exclude_from_storewide_coupons", "");
    const productQuery = await supabaseAdmin
      .from("products")
      .select(productSelect)
      .in("id", productItems.length ? productItems.map((i) => i.productId) : noIds);
    let productQueryData: unknown = productQuery.data;
    let productQueryError: unknown = productQuery.error;
    if (isMissingStorewideCouponColumn(productQueryError)) {
      const legacyProductQuery = await supabaseAdmin
        .from("products")
        .select(legacyProductSelect)
        .in("id", productItems.length ? productItems.map((i) => i.productId) : noIds);
      productQueryData = legacyProductQuery.data;
      productQueryError = legacyProductQuery.error;
    }
    if (productQueryError) throw new Error("Não foi possível validar os produtos do pedido.");
    const productsRaw = (
      productQueryData as unknown as (StorefrontProductDbRow & { store_id: string })[] | null
    )?.map((product) => ({
      ...product,
      exclude_from_storewide_coupons: product.exclude_from_storewide_coupons ?? false,
    }));
    const products = (productsRaw ?? []) as unknown as (StorefrontProductDbRow & {
      store_id: string;
    })[];
    const { data: variants } = await supabaseAdmin
      .from("product_variants")
      .select("id, product_id, label, price, stock, is_available, sku, image_url")
      .in("id", [
        ...noIds,
        ...productItems.map((i) => i.variantId).filter((v): v is string => Boolean(v)),
      ]);

    // Prices always come from the database, never from the browser payload.
    const productRows = productItems.map((item) => {
      const product = (products ?? []).find(
        (p) => p.id === item.productId && p.store_id === store.id && !p.is_hidden && p.is_available,
      );
      if (!product) throw new Error("Produto indisponível para pedido");
      if (product.manual_sold_out)
        throw new Error(`O produto "${product.name}" está marcado como esgotado.`);
      if (product.module === "joias" && !hasProAccess) {
        throw new Error("Esta loja Premium está temporariamente indisponível.");
      }
      const variant = item.variantId
        ? (variants ?? []).find((v) => v.id === item.variantId && v.product_id === product.id)
        : null;
      if (item.variantId && !variant) throw new Error("Variação de produto inválida");
      if (product.has_variants && !variant)
        throw new Error(`Selecione uma variação para "${product.name}".`);
      if (variant && !variant.is_available)
        throw new Error(`A variação "${variant.label}" está indisponível.`);
      const jewelryOfferCurrent =
        isJewelryOfferCurrent(product.jewelry_offer_active, product.jewelry_offer_expires_at) &&
        product.jewelry_offer_price !== null;
      const productPrice = jewelryOfferCurrent
        ? product.jewelry_offer_price!
        : product.sports_offer_active && product.sports_offer_price !== null
          ? product.sports_offer_price
          : product.price;
      const variantBasePrice = Number(variant?.price ?? productPrice);
      const hasGenericOffer =
        product.original_price !== null && Number(product.original_price) > Number(product.price);
      const unitPrice =
        variant?.price != null && hasGenericOffer
          ? applyGenericOfferToVariantPrice(
              Number(variant.price),
              Number(product.original_price),
              Number(product.price),
            )
          : variantBasePrice;
      return {
        product_id: product.id,
        product_name: product.name,
        variant_label: variant?.label ?? item.variantLabel ?? null,
        quantity: item.quantity,
        unit_price: unitPrice,
        subtotal: Number((unitPrice * item.quantity).toFixed(2)),
        couponEligible: Boolean(product.coupon_enabled),
        couponExcludedFromStorewide: Boolean(product.exclude_from_storewide_coupons),
      };
    });
    if (
      requestingDelivery &&
      isMarmitariaDeliveryStore &&
      (productItems.length !== data.items.length ||
        productItems.some((item) => {
          const product = products.find(
            (row) => row.id === item.productId && row.store_id === store.id,
          );
          return !product?.delivery_enabled;
        }))
    ) {
      throw new Error("Há itens neste pedido sem entrega habilitada. Escolha retirada.");
    }
    if (requestingDelivery && isFashionDeliveryStore) {
      if (!hasProAccess)
        throw new Error("A entrega está disponível apenas para lojas com acesso PRO.");
      if (
        productItems.length !== data.items.length ||
        productItems.some((item) => {
          const product = products.find(
            (row) => row.id === item.productId && row.store_id === store.id,
          );
          return !product?.delivery_enabled;
        })
      ) {
        throw new Error("Há itens neste pedido sem entrega habilitada. Escolha retirada.");
      }
      const address = data.deliveryAddress!;
      if (
        ![address.address, address.number, address.neighborhood, address.city, address.state].every(
          (value) => value.trim(),
        )
      ) {
        throw new Error("Preencha o endereço completo de entrega.");
      }
      const result = await quoteForStore(admin, store.id, address.cep, "generic");
      if (!result.allowed) throw new Error("Não atendemos entrega neste CEP.");
      deliveryFee = result.fee;
      deliveryDistance = result.distanceKm;
      deliverySettingsUpdatedAt = result.settingsUpdatedAt;
      deliveryConfigSource = "generic";
    }
    let couponDiscount = 0;
    const discountedProductRows = productRows.map(
      ({ couponEligible: productCouponEnabled, couponExcludedFromStorewide, ...row }) => {
        const couponEligible =
          appliedCoupon !== null &&
          isProductEligibleForCoupon(
            { appliesToAllProducts: appliedCoupon.appliesToAllProducts },
            {
              couponEnabled: productCouponEnabled,
              excludeFromStorewideCoupons: couponExcludedFromStorewide,
            },
          );
        const unit_price =
          appliedCoupon && couponEligible
            ? applyCouponToUnitPrice(row.unit_price, appliedCoupon.discountPercent)
            : row.unit_price;
        const subtotal = Number((unit_price * row.quantity).toFixed(2));
        const discount = Number((row.subtotal - subtotal).toFixed(2));
        couponDiscount = Number((couponDiscount + discount).toFixed(2));
        return { ...row, unit_price, subtotal };
      },
    );
    if (appliedCoupon && couponDiscount <= 0) {
      throw new Error("Não há produtos elegíveis para aplicar este cupom.");
    }
    const items: {
      product_id: string | null;
      product_name: string;
      variant_label: string | null;
      quantity: number;
      unit_price: number;
      subtotal: number;
    }[] = [...discountedProductRows, ...pizzeriaRows];

    const stockLines = productItems.map((item) => {
      const product = products.find((row) => row.id === item.productId);
      if (!product) throw new Error("Produto indisponível para pedido");
      const variant = item.variantId
        ? (variants ?? []).find((row) => row.id === item.variantId && row.product_id === product.id)
        : null;
      return {
        productId: product.id,
        productName: product.name,
        trackStock: product.track_stock,
        hasVariants: product.has_variants,
        productStock: Number(product.stock),
        variantId: variant?.id ?? null,
        variantStock: variant ? Number(variant.stock) : null,
        quantity: item.quantity,
      };
    });
    const stockAdjustments = buildCheckoutStockAdjustments(stockLines);

    const total = deliveryTotal(
      items.reduce((sum, i) => sum + i.subtotal, 0),
      deliveryFee,
    );
    const couponNote =
      appliedCoupon && couponDiscount > 0
        ? `Cupom ${appliedCoupon.code} (${appliedCoupon.discountPercent}%): desconto de ${brl(couponDiscount)} em produtos.`
        : null;
    const orderNote = [data.note.trim(), couponNote].filter(Boolean).join("\n");

    // O parcelamento é validado no servidor contra as regras reais do vendedor.
    const installmentsAllowed =
      hasProAccess && store.allow_installments && data.paymentMethod === "parcelado";
    let installmentCount = 1;
    if (installmentsAllowed) {
      const maxByRules = Math.min(store.max_installments, 12);
      const candidate = Math.min(Math.max(data.installments, 1), maxByRules);
      const perInstallment = total / candidate;
      installmentCount =
        candidate > 1 && perInstallment >= Number(store.min_installment_amount) ? candidate : 1;
    }
    const paymentMethod = cardCheckout
      ? "mercadopago_card"
      : installmentCount > 1
        ? "parcelado"
        : "pix_avista";
    const installmentRows: {
      installment_number: number;
      total_installments: number;
      amount: number;
      due_date: string;
    }[] = [];
    if (installmentCount > 1) {
      const { splitInstallments, FIRST_DUE_OFFSET_DAYS, INSTALLMENT_INTERVAL_DAYS } =
        await import("./format");
      const values = splitInstallments(total, installmentCount);
      const today = new Date();
      installmentRows.push(
        ...values.map((amount, index) => {
          const due = new Date(today);
          due.setDate(due.getDate() + FIRST_DUE_OFFSET_DAYS + index * INSTALLMENT_INTERVAL_DAYS);
          return {
            installment_number: index + 1,
            total_installments: installmentCount,
            amount,
            due_date: due.toISOString().slice(0, 10),
          };
        }),
      );
    }

    // This RPC owns the database transaction and locks stock rows before updating them.
    const atomicDb = supabaseAdmin as unknown as {
      rpc: (
        functionName: string,
        args: Record<string, unknown>,
      ) => Promise<{
        data: unknown;
        error: { message: string; code?: string } | null;
      }>;
    };
    const { data: atomicResult, error: atomicError } = await atomicDb.rpc(
      "create_storefront_order_atomic",
      {
        p_order: {
          store_id: store.id,
          customer_name: data.customerName,
          customer_whatsapp: normalizedCustomerWhatsapp,
          note: orderNote,
          delivery_cep: data.deliveryAddress?.cep ?? null,
          delivery_address: data.deliveryAddress?.address ?? null,
          delivery_number: data.deliveryAddress?.number ?? null,
          delivery_complement: data.deliveryAddress?.complement ?? null,
          delivery_neighborhood: data.deliveryAddress?.neighborhood ?? null,
          delivery_city: data.deliveryAddress?.city ?? null,
          delivery_state: data.deliveryAddress?.state ?? null,
          delivery_fee: deliveryFee,
          delivery_distance_km: deliveryDistance,
          fulfillment_type: data.fulfillmentType,
          delivery_quote_required: Boolean(requestingDelivery && deliveryConfigSource),
          delivery_config_source: deliveryConfigSource,
          delivery_settings_updated_at: deliverySettingsUpdatedAt,
          total,
          payment_declared: cardCheckout ? false : data.paymentDeclared,
          receipt_path: data.receiptPath ?? null,
          payment_method: paymentMethod,
          installments_count: installmentCount,
          status: cardCheckout
            ? "pagamento_pendente"
            : data.paymentDeclared
              ? "pagamento_informado"
              : "novo",
          payment_status: cardCheckout ? "pending" : "not_started",
        },
        p_items: items,
        p_stock_adjustments: stockAdjustments,
        p_installments: installmentRows,
        p_customer_name: data.customerName || "",
        p_customer_whatsapp: normalizedCustomerWhatsapp,
      },
    );
    if (atomicError) {
      if (/stock|estoque/i.test(atomicError.message)) {
        throw new Error("Estoque insuficiente para um ou mais itens do pedido.");
      }
      console.error("[checkout] falha na transação de pedido", { code: atomicError.code });
      throw new Error("Não foi possível registrar o pedido. Tente novamente.");
    }
    const order = (Array.isArray(atomicResult) ? atomicResult[0] : atomicResult) as {
      id?: string;
      number?: number;
      customer_id?: string | null;
    } | null;
    if (!order?.id || order.number === undefined) {
      throw new Error("A transação não retornou os dados do pedido.");
    }
    if (cardCheckout) {
      const { accessTokenForStore } = await import("@/lib/mercadopago-marketplace.functions");
      const { createMarketplacePreference } = await import("@/lib/mercadopago-marketplace.server");
      const { resolveBaseUrl } = await import("@/lib/mercadopago.server");
      const externalReference = `vitrini-order-${order.id}`;
      const idempotencyKey = data.cardCheckoutIdempotencyKey;
      if (!idempotencyKey) throw new Error("Tentativa de pagamento não identificada.");
      const { data: existingCheckout } = await marketplaceDb
        .from("mercadopago_storefront_checkouts")
        .select("checkout_url, status")
        .eq("idempotency_key", idempotencyKey)
        .maybeSingle();
      if (existingCheckout?.checkout_url && existingCheckout.status === "pending") {
        return {
          orderId: order.id,
          number: order.number,
          total,
          deliveryFee,
          couponCode: appliedCoupon?.code ?? null,
          couponDiscount,
          checkoutUrl: existingCheckout.checkout_url,
        };
      }
      const checkout = await createMarketplacePreference({
        storeId: store.id,
        accessToken: await accessTokenForStore(marketplaceDb, store.id),
        externalReference,
        idempotencyKey,
        title: `Pedido ${order.number} - ${store.name}`,
        items: discountedProductRows.map((item) => ({
          id: item.product_id,
          title: item.product_name,
          quantity: item.quantity,
          unitPrice: item.unit_price,
        })),
        total,
        backUrls: {
          success: `${resolveBaseUrl(null)}/s/${store.slug}?mp_payment=success&order=${encodeURIComponent(order.id)}`,
          pending: `${resolveBaseUrl(null)}/s/${store.slug}?mp_payment=pending&order=${encodeURIComponent(order.id)}`,
          failure: `${resolveBaseUrl(null)}/s/${store.slug}?mp_payment=failure&order=${encodeURIComponent(order.id)}`,
        },
      });
      const checkoutUrl = checkout.init_point ?? checkout.sandbox_init_point;
      if (!checkoutUrl) throw new Error("Mercado Pago não retornou o link de pagamento.");
      const { error: checkoutError } = await marketplaceDb
        .from("mercadopago_storefront_checkouts")
        .upsert(
          {
            store_id: store.id,
            order_id: order.id,
            external_reference: externalReference,
            idempotency_key: idempotencyKey,
            preference_id: checkout.id,
            checkout_url: checkoutUrl,
            amount: total,
            currency: "BRL",
            status: "pending",
            reserved_until: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
          },
          { onConflict: "idempotency_key" },
        );
      if (checkoutError) throw new Error("Não foi possível registrar o checkout do cartão.");
      await marketplaceDb
        .from("orders")
        .update({
          payment_provider: "mercadopago",
          payment_reference: checkout.id,
          payment_status: "pending",
        })
        .eq("id", order.id)
        .eq("store_id", store.id);
      return {
        orderId: order.id,
        number: order.number,
        total,
        deliveryFee,
        couponCode: appliedCoupon?.code ?? null,
        couponDiscount,
        checkoutUrl,
      };
    }
    if (installmentCount > 1) {
      await supabaseAdmin.from("audit_logs").insert({
        store_id: store.id,
        action: "installments_created",
        resource_type: "order",
        resource_id: order.id,
        metadata: { count: installmentCount, total } as never,
      });
    }

    await supabaseAdmin
      .from("store_events")
      .insert({ store_id: store.id, type: "order_submitted" });
    try {
      const { notifyStoreOfNewOrder } = await import("@/lib/push.server");
      await notifyStoreOfNewOrder({ storeId: store.id, orderNumber: order.number, total });
    } catch (error) {
      // A falha no Push não pode impedir o pedido, o WhatsApp ou a gravação.
      console.error("[push] falha ao notificar novo pedido", error);
    }

    return {
      orderId: order.id,
      number: order.number,
      total,
      deliveryFee,
      couponCode: appliedCoupon?.code ?? null,
      couponDiscount,
      checkoutUrl: null,
    };
  });

export const trackStoreEvent = createServerFn({ method: "POST" })
  .validator((data: unknown) =>
    z
      .object({
        storeId: z.string().uuid(),
        type: z.enum(["store_view", "product_view", "add_to_cart", "checkout_started"]),
        productId: z.string().uuid().nullable().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("store_events").insert({
      store_id: data.storeId,
      product_id: data.productId ?? null,
      type: data.type,
    });
    return { ok: true };
  });

const RECEIPT_TYPES = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

const MAX_RECEIPT_BYTES = 8 * 1024 * 1024;

/**
 * Comprovante enviado pelo comprador (sem conta). O arquivo é validado e
 * gravado no bucket privado; só o vendedor dono da loja consegue visualizar.
 */
export const uploadOrderReceipt = createServerFn({ method: "POST" })
  .validator((data: unknown) =>
    z
      .object({
        storeId: z.string().uuid(),
        contentType: z.enum(["application/pdf", "image/jpeg", "image/png", "image/webp"]),
        base64: z.string().min(16).max(14_000_000),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: store } = await supabaseAdmin
      .from("stores")
      .select("id, is_active")
      .eq("id", data.storeId)
      .maybeSingle();
    if (!store || !store.is_active) throw new Error("Loja indisponível");

    const bytes = Buffer.from(data.base64, "base64");
    if (!bytes.length || bytes.length > MAX_RECEIPT_BYTES) {
      throw new Error("Arquivo inválido ou maior que 8 MB.");
    }

    const ext = RECEIPT_TYPES[data.contentType];
    const path = `receipts/${store.id}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabaseAdmin.storage
      .from("store-assets")
      .upload(path, bytes, { contentType: data.contentType, upsert: false });
    if (error) throw new Error("Não foi possível enviar o comprovante.");

    const { data: signed } = await supabaseAdmin.storage
      .from("store-assets")
      .createSignedUrl(path, 60 * 60 * 24);

    return { path, url: signed?.signedUrl ?? null };
  });

/** O vendedor autenticado obtém um link temporário do comprovante do seu pedido. */
export const getOrderReceiptUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => z.object({ orderId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    // RLS garante que o pedido pertence a uma loja do usuário autenticado.
    const { data: order } = await context.supabase
      .from("orders")
      .select("id, receipt_path")
      .eq("id", data.orderId)
      .maybeSingle();
    if (!order?.receipt_path) return { url: null };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed } = await supabaseAdmin.storage
      .from("store-assets")
      .createSignedUrl(order.receipt_path, 60 * 10);
    return { url: signed?.signedUrl ?? null };
  });

type OrderItemInput = z.infer<typeof orderSchema>["items"][number];
type PizzeriaOrderingSettings = {
  allow_half_flavors?: boolean;
  allow_quarter_flavors?: boolean;
  require_border?: boolean;
  require_sauce?: boolean;
  require_additional?: boolean;
  require_drink?: boolean;
};

/**
 * Converte pizzas montadas e bebidas avulsas em linhas de pedido, sempre com
 * preços lidos do banco. Pizza com vários sabores cobra o sabor mais caro.
 */
async function buildPizzeriaOrderRows(db: LooseDb, storeId: string, input: OrderItemInput[]) {
  const pizzas = input.filter((i) => i.pizza);
  const loose = input.filter((i) => i.addonId);
  if (!pizzas.length && !loose.length) return [];
  const { pizzaUnitPrice, pizzaItemName } = await import("./pizzeria");

  const { data: moduleRow } = await db
    .from<StoreModuleRow>("store_modules")
    .select("id")
    .eq("store_id", storeId)
    .eq("module", "pizzaria")
    .eq("is_active", true)
    .maybeSingle();
  if (!moduleRow) throw new Error("O cardápio da pizzaria está indisponível.");

  const sizeIds = pizzas.map((i) => i.pizza!.sizeId);
  const flavorIds = pizzas.flatMap((i) => i.pizza!.flavorIds);
  const none = ["00000000-0000-0000-0000-000000000000"];
  const [sizes, flavors, prices, addons, settings] = await Promise.all([
    db
      .from<PizzeriaRows["sizes"]>("pizzeria_sizes")
      .select("id, name, max_flavors")
      .eq("store_id", storeId)
      .eq("is_active", true)
      .in("id", [...none, ...sizeIds]),
    db
      .from<PizzeriaRows["flavors"]>("pizzeria_flavors")
      .select("id, name")
      .eq("store_id", storeId)
      .eq("is_active", true)
      .in("id", [...none, ...flavorIds]),
    db
      .from<PizzeriaRows["prices"]>("pizzeria_flavor_prices")
      .select("size_id, flavor_id, price")
      .eq("store_id", storeId)
      .in("flavor_id", [...none, ...flavorIds]),
    db
      .from<PizzeriaRows["addons"]>("pizzeria_addons")
      .select("id, group_key, name, price")
      .eq("store_id", storeId)
      .eq("is_active", true),
    db
      .from<PizzeriaOrderingSettings>("pizzeria_settings")
      .select(
        "allow_half_flavors, allow_quarter_flavors, require_border, require_sauce, require_additional, require_drink",
      )
      .eq("store_id", storeId)
      .maybeSingle(),
  ]);
  type Size = { id: string; name: string; max_flavors: number };
  type Flavor = { id: string; name: string };
  type Price = { size_id: string; flavor_id: string; price: number };
  type Addon = { id: string; group_key: string; name: string; price: number };
  const sizeList = (sizes.data ?? []) as Size[];
  const flavorList = (flavors.data ?? []) as Flavor[];
  const priceList = (prices.data ?? []) as Price[];
  const addonList = (addons.data ?? []) as Addon[];
  const allowHalf = settings.data?.allow_half_flavors ?? true;
  const allowQuarter = settings.data?.allow_quarter_flavors ?? true;

  const rows = pizzas.map((item) => {
    const pizza = item.pizza!;
    const size = sizeList.find((s) => s.id === pizza.sizeId);
    if (!size) throw new Error("Tamanho de pizza indisponível.");
    const uniqueFlavors = Array.from(new Set(pizza.flavorIds));
    const limit = !allowHalf ? 1 : !allowQuarter ? Math.min(2, size.max_flavors) : size.max_flavors;
    if (uniqueFlavors.length > Math.max(1, limit))
      throw new Error(`A pizza ${size.name} aceita no máximo ${limit} sabor(es).`);
    const chosen = uniqueFlavors.map((id) => {
      const flavor = flavorList.find((f) => f.id === id);
      const price = priceList.find((p) => p.flavor_id === id && p.size_id === size.id);
      if (!flavor || !price) throw new Error("Sabor indisponível para este tamanho.");
      return { name: flavor.name, price: Number(price.price) };
    });
    const extras = Array.from(new Set(pizza.addonIds)).map((id) => {
      const addon = addonList.find((a) => a.id === id && a.group_key !== "bebida");
      if (!addon) throw new Error("Adicional indisponível.");
      return addon;
    });
    const requiredGroups = [
      { required: settings.data?.require_border, group: "borda", message: "Escolha a borda." },
      { required: settings.data?.require_sauce, group: "molho", message: "Escolha o molho." },
      {
        required: settings.data?.require_additional,
        group: "adicional",
        message: "Escolha pelo menos um adicional.",
      },
    ];
    for (const requirement of requiredGroups) {
      const groupAvailable = addonList.some((addon) => addon.group_key === requirement.group);
      const groupSelected = extras.some((addon) => addon.group_key === requirement.group);
      if (requirement.required && groupAvailable && !groupSelected) {
        throw new Error(requirement.message);
      }
    }
    const unit = pizzaUnitPrice(
      chosen.map((c) => c.price),
      extras.map((e) => Number(e.price)),
    );
    return {
      product_id: null,
      product_name: pizzaItemName(
        size.name,
        chosen.map((c) => c.name),
      ).slice(0, 200),
      variant_label: extras.length
        ? extras
            .map((e) => e.name)
            .join(", ")
            .slice(0, 200)
        : null,
      quantity: item.quantity,
      unit_price: unit,
      subtotal: Number((unit * item.quantity).toFixed(2)),
    };
  });
  if (
    pizzas.length &&
    settings.data?.require_drink &&
    addonList.some((addon) => addon.group_key === "bebida") &&
    !loose.some((item) =>
      addonList.some((addon) => addon.id === item.addonId && addon.group_key === "bebida"),
    )
  ) {
    throw new Error("Escolha pelo menos uma bebida para acompanhar a pizza.");
  }
  for (const item of loose) {
    const addon = addonList.find((a) => a.id === item.addonId && a.group_key === "bebida");
    if (!addon) throw new Error("Item da pizzaria indisponível.");
    const unit = Number(addon.price);
    rows.push({
      product_id: null,
      product_name: addon.name,
      variant_label: null,
      quantity: item.quantity,
      unit_price: unit,
      subtotal: Number((unit * item.quantity).toFixed(2)),
    });
  }
  return rows;
}
