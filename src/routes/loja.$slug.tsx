import { useEffect, useMemo, useRef, useState } from "react";
import { installmentLabel } from "@/lib/installments";
import { createFileRoute, Link, useLoaderData, useParams } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  ExternalLink,
  Heart,
  Instagram,
  Minus,
  MessageCircle,
  Plus,
  PackageOpen,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Share2,
  ShoppingBag,
  Store as StoreIcon,
  Truck,
  Trash2,
} from "lucide-react";
import {
  getStorefront,
  submitOrder,
  trackStoreEvent,
  uploadOrderReceipt,
  type StorefrontProduct,
} from "@/lib/storefront.functions";
import { validateStoreCoupon } from "@/lib/storefront-coupons.functions";
import { listPublicDigitalProducts } from "@/lib/digital-products.functions";
import {
  createPublicStorefrontLoader,
  type PublicStorefrontPageData,
} from "@/lib/storefront-page-loader";
import { useCart, buildOrderMessage, type CartItem } from "@/lib/cart";
import { canDeliverEveryItem } from "@/lib/fashion-delivery";
import {
  applyCouponToUnitPrice,
  applyGenericOfferToVariantPrice,
  calculateCouponLineDiscount,
  isProductEligibleForCoupon,
} from "@/lib/coupons";
import { getStorefrontStockStatus, stockOfProduct } from "@/lib/storefront-stock";
import {
  closeStorefrontProductDetailHistory,
  openStorefrontProductDetailHistory,
  readStorefrontProductDetailHistoryEntry,
} from "@/lib/storefront-detail-history";
import { getFashionBannerAction } from "@/lib/fashion-banner-action";
import { validateConfectioneryCustomerContact } from "@/lib/confectionery-checkout";
import {
  brl,
  storefrontPrice,
  whatsappLink,
  installmentOptions,
  PIX_KEY_TYPES,
  stripEmoji,
} from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  getFashionStoreDefaultBanner,
  getStoreModuleLabel,
  isFashionStoreCategory,
  isConfectioneryStoreCategory,
  isPizzeriaStoreCategory,
} from "@/lib/store-niche";
import {
  filterFashionStorefrontProducts,
  getFashionStorefrontFilterOptions,
} from "@/lib/fashion-storefront-filters";
import { isJewelryOfferCurrent } from "@/lib/jewelry";
import { filterStorefrontProductsOnOffer, getStorefrontDiscount } from "@/lib/storefront-discount";
import {
  findVariantForChoices,
  missingOptionsMessage,
  toggleOptionChoice,
} from "@/lib/product-options";
import { EncomendaDialog } from "@/components/EncomendaDialog";
import { PizzeriaBuilder } from "@/components/PizzeriaBuilder";
import { quoteDelivery } from "@/lib/delivery.functions";
import { getPublicPremiumSections } from "@/lib/premium-storefront.functions";
import { getPublicMarketplaceAvailability } from "@/lib/mercadopago-marketplace.functions";
import { deliveryTotal } from "@/lib/delivery";
import {
  buildTechnologyQuoteMessage,
  getTechnologyProductDisplayName,
  getTechnologyStorefrontCategories,
  getStorefrontSeoMetadata,
  isTechnologyStorefront,
  shouldShowTechnologyCatalog,
  TECHNOLOGY_STOREFRONT_DESCRIPTION,
} from "@/lib/technology-storefront";
import {
  TechnologyStorefrontBottom,
  TechnologyStorefrontTop,
} from "@/components/storefront/TechnologyStorefront";
import {
  InstagramBrandIcon,
  PremiumStorefrontNav,
  WhatsAppIcon,
} from "@/components/storefront/PremiumStorefrontNav";
import { PublicPremiumSections } from "@/components/storefront/PublicPremiumSections";
import { StoreLogoPreview } from "@/components/storefront/StoreLogoPreview";
import { PremiumCustomerAccount } from "@/components/storefront/PremiumCustomerAccount";

type StorePageLoaderData =
  | (PublicStorefrontPageData & {
      premiumSections: { key: string; sortOrder: number; content: unknown }[];
    })
  | null;

function instagramHref(value: string | null | undefined) {
  const raw = value?.trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      if (!/(^|\.)instagram\.com$/i.test(url.hostname)) return null;
      url.protocol = "https:";
      return url.toString();
    } catch {
      return null;
    }
  }
  const username =
    raw
      .replace(/^@+/, "")
      .replace(/^(?:www\.)?instagram\.com\/?/i, "")
      .split(/[?#/]/, 1)[0] ?? "".trim();
  return username ? `https://www.instagram.com/${encodeURIComponent(username)}/` : null;
}

const loadPublicStorefront = createPublicStorefrontLoader({
  getStorefront: (slug) => getStorefront({ data: { slug } }),
  listPublicDigitalProducts: () => listPublicDigitalProducts({ data: {} }),
  getPremiumSections: (slug) => getPublicPremiumSections({ data: { slug } }),
});

export const Route = createFileRoute("/loja/$slug")({
  loader: ({ params }) => loadPublicStorefront(params.slug),
  head: ({ loaderData }) => {
    if (!loaderData) {
      return {
        meta: [{ title: "Loja não encontrada | Vitrini" }, { name: "robots", content: "noindex" }],
      };
    }
    const { store } = loaderData;
    const { title, description } = getStorefrontSeoMetadata(store);
    const fashionBanner =
      store.is_premium && isFashionStoreCategory(store.category)
        ? getFashionStoreDefaultBanner(store.category)
        : null;
    const shareImage =
      fashionBanner ||
      store.banner ||
      loaderData.sports.settings?.banner_url ||
      store.logo ||
      "https://vitrini-br.lovable.app/og-default.png";
    const shareUrl = `https://vitrini-br.lovable.app/s/${store.slug}`;
    const meta = [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:url", content: shareUrl },
      { property: "og:image", content: shareImage },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: `${stripEmoji(store.name)} — loja online` },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: shareImage },
    ];
    return { meta };
  },
  errorComponent: () => (
    <EmptyState
      title="Não foi possível abrir esta loja"
      text="Tente novamente em alguns instantes."
    />
  ),
  notFoundComponent: () => (
    <EmptyState title="Loja não encontrada" text="Confira o link e tente novamente." />
  ),
  component: StorePage,
});

export function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center">
      <StoreIcon className="size-8 text-muted-foreground" />
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">{text}</p>
      <Button asChild variant="outline" className="mt-2">
        <Link to="/">Ir para o Vitrini</Link>
      </Button>
    </div>
  );
}

function ExpandableProductDescription({
  description,
  expanded,
  onToggle,
  premium,
}: {
  description: string;
  expanded: boolean;
  onToggle: () => void;
  premium: boolean;
}) {
  const textRef = useRef<HTMLParagraphElement>(null);
  const [needsExpansion, setNeedsExpansion] = useState(false);

  useEffect(() => {
    const text = textRef.current;
    if (!text) return;

    const measureOverflow = () => {
      if (!expanded) setNeedsExpansion(text.scrollHeight > text.clientHeight + 1);
    };

    measureOverflow();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measureOverflow);
    observer.observe(text);
    return () => observer.disconnect();
  }, [description, expanded]);

  return (
    <>
      <p
        ref={textRef}
        className={cn(
          premium
            ? "mt-1 text-[11px] leading-[1.2] text-muted-foreground"
            : "text-xs text-muted-foreground",
          !expanded && "line-clamp-3",
        )}
      >
        {description}
      </p>
      {needsExpansion || expanded ? (
        <button
          type="button"
          className={cn(
            "mt-0.5 w-fit font-semibold text-[var(--store-links)] hover:underline",
            premium ? "text-[10px] leading-tight" : "text-[11px]",
          )}
          aria-expanded={expanded}
          onClick={onToggle}
        >
          {expanded ? "Ver menos" : "Ver descrição completa"}
        </button>
      ) : null}
    </>
  );
}

type Step = "cart" | "checkout";

function stockInput(product: StorefrontProduct) {
  return {
    stock: product.stock,
    track_stock: product.track_stock,
    is_available: product.is_available,
    manual_sold_out: product.manual_sold_out,
    has_variants: product.has_variants,
    order_enabled: product.orderEnabled,
    variants: product.variants.map((variant) => ({
      stock: variant.stock,
      is_available: variant.is_available,
    })),
  };
}

function sportsBranchIds(
  nodes: { id: string; parent_id: string | null }[],
  rootId: string,
): string[] {
  const ids = [rootId];
  let changed = true;
  while (changed) {
    changed = false;
    for (const node of nodes) {
      if (node.parent_id && ids.includes(node.parent_id) && !ids.includes(node.id)) {
        ids.push(node.id);
        changed = true;
      }
    }
  }
  return ids;
}

export function StorePage() {
  const data = useLoaderData({ strict: false }) as StorePageLoaderData | null;
  const params = useParams({ strict: false }) as { slug: string };
  const cart = useCart(params.slug);
  useEffect(() => {
    if (!data) return;
    const stockLimits = new Map<string, number | null>();
    for (const product of data.products) {
      const productUnavailable = product.manual_sold_out || !product.is_available;
      if (product.has_variants) {
        for (const variant of product.variants) {
          const maxQuantity =
            productUnavailable || !variant.is_available
              ? 0
              : product.track_stock
                ? variant.stock
                : null;
          stockLimits.set(`${product.id}:${variant.id}`, maxQuantity);
        }
      } else {
        stockLimits.set(
          product.id,
          productUnavailable ? 0 : product.track_stock ? product.stock : null,
        );
      }
    }
    cart.syncStockLimits(stockLimits);
  }, [cart.syncStockLimits, data]);
  const track = useServerFn(trackStoreEvent);
  const sendOrder = useServerFn(submitOrder);
  const getCardPaymentAvailability = useServerFn(getPublicMarketplaceAvailability);
  const getDeliveryQuote = useServerFn(quoteDelivery);
  const validateCoupon = useServerFn(validateStoreCoupon);
  const [fulfillment, setFulfillment] = useState<"delivery" | "pickup">("delivery");
  const [deliveryQuote, setDeliveryQuote] = useState<
    { allowed: true; fee: number; cep: string } | { allowed: false; cep: string } | null
  >(null);
  const [checkingDelivery, setCheckingDelivery] = useState(false);
  const [deliveryError, setDeliveryError] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountPercent: number;
    appliesToAllProducts: boolean;
  } | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [cardPaymentAvailable, setCardPaymentAvailable] = useState(false);
  const [paymentMode, setPaymentMode] = useState<"pix" | "card">("pix");
  const cardCheckoutKey = useRef<string | null>(null);

  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [onlyOffers, setOnlyOffers] = useState(false);
  const [moduleFilter, setModuleFilter] = useState<string>("all");
  const [mealFilter, setMealFilter] = useState<"all" | "lunch" | "dinner">("all");
  const [activeSportsNode, setActiveSportsNode] = useState<string>("all");
  const [sportsTypeFilter, setSportsTypeFilter] = useState("all");
  const [sportsAudienceFilter, setSportsAudienceFilter] = useState("all");
  const [collectionFilter, setCollectionFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [fashionSizeFilter, setFashionSizeFilter] = useState("");
  const [fashionColorFilter, setFashionColorFilter] = useState("");
  const [fashionMinPrice, setFashionMinPrice] = useState("");
  const [fashionMaxPrice, setFashionMaxPrice] = useState("");
  const [fashionAvailabilityFilter, setFashionAvailabilityFilter] = useState<
    "all" | "available" | "unavailable"
  >("all");
  const [fashionFiltersOpen, setFashionFiltersOpen] = useState(false);
  const [fashionCollectionsOpen, setFashionCollectionsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [selected, setSelectedState] = useState<StorefrontProduct | null>(null);
  const selectedProductRef = useRef<StorefrontProduct | null>(null);
  const productDetailScrollRef = useRef<number | null>(null);
  function openSelectedProduct(product: StorefrontProduct) {
    const entry = openStorefrontProductDetailHistory(
      window.history,
      window.location.href,
      product.id,
      window.scrollY,
    );
    productDetailScrollRef.current = entry.scrollY;
    selectedProductRef.current = product;
    setSelectedState(product);
  }
  function clearSelectedProduct() {
    selectedProductRef.current = null;
    setSelectedState(null);
  }
  function closeSelectedProduct() {
    if (!closeStorefrontProductDetailHistory(window.history)) clearSelectedProduct();
  }
  const [orderProduct, setOrderProduct] = useState<StorefrontProduct | null>(null);
  const [productQuantities, setProductQuantities] = useState<Record<string, number>>({});
  const [expandedDescriptions, setExpandedDescriptions] = useState<Record<string, boolean>>({});
  const [expandedStoreDescription, setExpandedStoreDescription] = useState(false);
  const [gallery, setGallery] = useState<StorefrontProduct | null>(null);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [galleryZoom, setGalleryZoom] = useState(1);
  const [galleryPan, setGalleryPan] = useState({ x: 0, y: 0 });
  const [galleryDragging, setGalleryDragging] = useState(false);
  const galleryZoomRef = useRef(1);
  const galleryPanRef = useRef({ x: 0, y: 0 });
  const galleryViewportRef = useRef<HTMLDivElement>(null);
  const galleryImageRef = useRef<HTMLImageElement>(null);
  const galleryDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);
  const [cardImageIndexes, setCardImageIndexes] = useState<Record<string, number>>({});
  const [bannerIndex, setBannerIndex] = useState(0);
  const trackedStoreView = useRef<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [step, setStep] = useState<Step>("cart");
  const [paid, setPaid] = useState(false);
  const [installments, setInstallments] = useState(1);
  const [customer, setCustomer] = useState({ name: "", whatsapp: "", note: "" });
  const [delivery, setDelivery] = useState({
    cep: "",
    address: "",
    number: "",
    complement: "",
    neighborhood: "",
    city: "",
    state: "",
  });
  const [lookingUpCep, setLookingUpCep] = useState(false);
  useEffect(() => {
    setDeliveryQuote(null);
    setDeliveryError("");
  }, [delivery.cep]);
  const [sending, setSending] = useState(false);
  const uploadReceipt = useServerFn(uploadOrderReceipt);
  const [receipt, setReceipt] = useState<{ name: string; path: string; url: string | null } | null>(
    null,
  );
  const [uploadingReceipt, setUploadingReceipt] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setCardPaymentAvailable(false);
    setPaymentMode("pix");
    cardCheckoutKey.current = null;
    if (!data?.store.id) return;
    void getCardPaymentAvailability({ data: { storeId: data.store.id } })
      .then((result) => {
        if (!cancelled) setCardPaymentAvailable(result.enabled);
      })
      .catch(() => {
        if (!cancelled) setCardPaymentAvailable(false);
      });
    return () => {
      cancelled = true;
    };
  }, [data?.store.id, getCardPaymentAvailability]);

  useEffect(() => {
    setFashionSizeFilter("");
    setFashionColorFilter("");
    setFashionMinPrice("");
    setFashionMaxPrice("");
    setFashionAvailabilityFilter("all");
    setFashionCollectionsOpen(false);
  }, [data?.store.id]);

  function openGallery(product: StorefrontProduct, index = 0) {
    resetGalleryView();
    setGallery(product);
    setGalleryIndex(index);
  }

  function resetGalleryView() {
    const pan = { x: 0, y: 0 };
    galleryZoomRef.current = 1;
    galleryPanRef.current = pan;
    galleryDragRef.current = null;
    setGalleryZoom(1);
    setGalleryPan(pan);
    setGalleryDragging(false);
  }

  function clampGalleryPan(x: number, y: number, zoom: number) {
    const viewport = galleryViewportRef.current;
    const image = galleryImageRef.current;
    if (!viewport || !image) return { x: 0, y: 0 };

    const styles = window.getComputedStyle(viewport);
    const horizontalPadding =
      (Number.parseFloat(styles.paddingLeft) || 0) + (Number.parseFloat(styles.paddingRight) || 0);
    const verticalPadding =
      (Number.parseFloat(styles.paddingTop) || 0) + (Number.parseFloat(styles.paddingBottom) || 0);
    const contentWidth = Math.max(0, viewport.clientWidth - horizontalPadding);
    const contentHeight = Math.max(0, viewport.clientHeight - verticalPadding);
    const maxX = Math.max(0, (image.clientWidth * zoom - contentWidth) / 2);
    const maxY = Math.max(0, (image.clientHeight * zoom - contentHeight) / 2);

    return {
      x: Math.min(maxX, Math.max(-maxX, x)),
      y: Math.min(maxY, Math.max(-maxY, y)),
    };
  }

  function applyGalleryView(zoom: number, pan: { x: number; y: number }) {
    const boundedZoom = Math.min(4, Math.max(1, zoom));
    const boundedPan =
      boundedZoom === 1 ? { x: 0, y: 0 } : clampGalleryPan(pan.x, pan.y, boundedZoom);
    galleryZoomRef.current = boundedZoom;
    galleryPanRef.current = boundedPan;
    setGalleryZoom(boundedZoom);
    setGalleryPan(boundedPan);
  }

  function zoomGalleryAt(zoom: number, clientX?: number, clientY?: number) {
    const nextZoom = Math.min(4, Math.max(1, zoom));
    if (nextZoom === 1) {
      applyGalleryView(1, { x: 0, y: 0 });
      return;
    }

    let anchorX = 0;
    let anchorY = 0;
    const viewport = galleryViewportRef.current;
    if (viewport && clientX !== undefined && clientY !== undefined) {
      const bounds = viewport.getBoundingClientRect();
      anchorX = clientX - bounds.left - bounds.width / 2;
      anchorY = clientY - bounds.top - bounds.height / 2;
    }

    const currentZoom = galleryZoomRef.current;
    const currentPan = galleryPanRef.current;
    const scaleRatio = nextZoom / currentZoom;
    applyGalleryView(nextZoom, {
      x: anchorX - (anchorX - currentPan.x) * scaleRatio,
      y: anchorY - (anchorY - currentPan.y) * scaleRatio,
    });
  }

  const isTechnology = isTechnologyStorefront(data?.store.slug);
  const isFashionStorefront = isFashionStoreCategory(data?.store.category);
  const isFashionPremium = isFashionStorefront && Boolean(data?.store.is_premium);
  const isPizzeriaStorefront = isPizzeriaStoreCategory(data?.store.category);
  const isMarmitariaStorefront = String(data?.store.category ?? "")
    .toLowerCase()
    .includes("marmit");
  const isPremiumStorefront = Boolean(data?.store.is_premium);
  const isPremiumConfectioneryStorefront =
    isPremiumStorefront && isConfectioneryStoreCategory(data?.store.category);
  const cartItemIsCouponEligible = (
    item: CartItem,
    appliesToAllProducts = appliedCoupon?.appliesToAllProducts ?? false,
  ) => {
    const product = data?.products.find((candidate) => candidate.id === item.productId);
    if (!product) return false;
    return isProductEligibleForCoupon(
      { appliesToAllProducts },
      {
        couponEnabled: product.couponEligible,
        excludeFromStorewideCoupons: product.couponExcludedFromStorewide ?? false,
      },
    );
  };
  const showTechnologyCatalog = shouldShowTechnologyCatalog(
    data?.store.slug,
    data?.store.theme_palette,
  );
  const technologyCategories = useMemo(
    () =>
      isTechnology && data ? getTechnologyStorefrontCategories(data.categories, data.products) : [],
    [data, isTechnology],
  );
  const technologyProducts = useMemo(() => {
    if (!data || !isTechnology) return data?.products ?? [];
    return data.products.map((product) => {
      const name = getTechnologyProductDisplayName(product.name);
      return name === product.name ? product : { ...product, name };
    });
  }, [data, isTechnology]);
  const selectedProductId = selected?.id;
  useEffect(() => {
    if (!selectedProductId) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById("storefront-product-main-image")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [selectedProductId]);

  useEffect(() => {
    const currentEntry = readStorefrontProductDetailHistoryEntry(window.history.state);
    const currentProduct = currentEntry
      ? technologyProducts.find((candidate) => candidate.id === currentEntry.productId)
      : null;
    if (currentEntry && currentProduct) {
      productDetailScrollRef.current = currentEntry.scrollY;
      selectedProductRef.current = currentProduct;
      setSelectedState(currentProduct);
    }

    function handleProductDetailPopState(event: PopStateEvent) {
      const entry = readStorefrontProductDetailHistoryEntry(event.state);
      if (entry) {
        const product = technologyProducts.find((candidate) => candidate.id === entry.productId);
        if (product) {
          productDetailScrollRef.current = entry.scrollY;
          selectedProductRef.current = product;
          setSelectedState(product);
          return;
        }
      }

      if (!selectedProductRef.current) return;
      selectedProductRef.current = null;
      setSelectedState(null);
      const scrollY = productDetailScrollRef.current;
      productDetailScrollRef.current = null;
      if (scrollY !== null) {
        window.requestAnimationFrame(() => window.scrollTo(0, scrollY));
      }
    }

    window.addEventListener("popstate", handleProductDetailPopState);
    return () => window.removeEventListener("popstate", handleProductDetailPopState);
  }, [technologyProducts]);
  const fashionFilterOptions = useMemo(
    () => getFashionStorefrontFilterOptions(data?.products ?? [], Boolean(data?.store.is_premium)),
    [data],
  );
  const promoSlides = useMemo(
    () => (data?.store.promo_banners ?? []).filter((banner) => Boolean(banner.image_url)),
    [data?.store.promo_banners],
  );

  useEffect(() => {
    const storeId = data?.store.id;
    if (!storeId || !data?.store.is_premium || trackedStoreView.current === storeId) return;
    trackedStoreView.current = storeId;
    void track({ data: { storeId, type: "store_view" } }).catch(() => undefined);
  }, [data?.store.id, data?.store.is_premium, track]);

  useEffect(() => {
    if (promoSlides.length < 2) return;
    const currentSlide = promoSlides[bannerIndex % promoSlides.length];
    const configuredDurationSeconds = Number(currentSlide?.duration_seconds) || 5;
    const durationMs = Math.min(60, Math.max(2, configuredDurationSeconds + 2)) * 1000;
    const timer = window.setTimeout(() => {
      setBannerIndex((current) => (current + 1) % promoSlides.length);
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [bannerIndex, promoSlides]);

  useEffect(() => {
    if (!gallery || gallery.images.length < 2) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        setGalleryIndex((current) => (current - 1 + gallery.images.length) % gallery.images.length);
      } else if (event.key === "ArrowRight") {
        setGalleryIndex((current) => (current + 1) % gallery.images.length);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [gallery]);

  const products = useMemo(() => {
    if (!data) return [];
    const selectedCategoryIds = isTechnology
      ? (technologyCategories.find((category) => category.id === activeCategory)?.categoryIds ?? [
          activeCategory,
        ])
      : [activeCategory];
    const moduleProducts =
      moduleFilter === "all"
        ? technologyProducts
        : technologyProducts.filter((product) => product.module === moduleFilter);
    const mealProducts =
      mealFilter === "all" ||
      (!moduleProducts.some((product) => product.module === "marmitaria") &&
        moduleFilter !== "marmitaria")
        ? moduleProducts
        : moduleProducts.filter(
            (product) => product.mealPeriod === mealFilter || product.mealPeriod === "both",
          );
    const filtered =
      activeCategory === "all"
        ? mealProducts
        : activeCategory === "featured"
          ? mealProducts.filter((p) => p.is_featured)
          : activeCategory === "new-releases"
            ? mealProducts.filter((p) =>
                p.module === "joias" ? p.jewelryIsNewRelease : p.sportsIsNewRelease,
              )
            : activeCategory === "retro"
              ? mealProducts.filter((p) => p.sportsIsRetro)
              : mealProducts.filter((p) => selectedCategoryIds.includes(p.category_id ?? ""));
    const sportsFiltered =
      activeSportsNode === "all"
        ? filtered
        : filtered.filter((p) =>
            sportsBranchIds(data.sports.nodes, activeSportsNode).some((id) =>
              p.sportsNodeIds.includes(id),
            ),
          );
    const metadataFiltered = sportsFiltered.filter(
      (product) =>
        (sportsTypeFilter === "all" || product.sportsProductType === sportsTypeFilter) &&
        (sportsAudienceFilter === "all" || product.sportsAudience === sportsAudienceFilter) &&
        (collectionFilter === "all" || product.sportsCollectionNames.includes(collectionFilter)),
    );
    const term = search.trim().toLocaleLowerCase("pt-BR");
    const searched = term
      ? metadataFiltered.filter((product) => {
          const nodeNames = [
            ...data.sports.nodes
              .filter((node) => product.sportsNodeIds.includes(node.id))
              .map((node) => node.name),
            data.categories.find((category) => category.id === product.category_id)?.name ?? "",
          ].join(" ");
          return `${stripEmoji(product.name)} ${stripEmoji(String(product.description ?? ""))} ${nodeNames} ${product.sportsProductType ?? ""} ${product.sportsCollectionNames.join(" ")}`
            .toLocaleLowerCase("pt-BR")
            .includes(term);
        })
      : metadataFiltered;
    return [...searched].sort((a, b) => {
      // Produtos sem controle de estoque ficam no topo; os demais descem
      // naturalmente até os esgotados, sem esconder nenhum produto.
      const stockA = !a.is_available ? -1 : stockOfProduct(stockInput(a));
      const stockB = !b.is_available ? -1 : stockOfProduct(stockInput(b));
      if (stockA !== stockB) return stockB - stockA;
      return a.name.localeCompare(b.name, "pt-BR");
    });
  }, [
    data,
    technologyProducts,
    isTechnology,
    technologyCategories,
    activeCategory,
    moduleFilter,
    activeSportsNode,
    sportsTypeFilter,
    sportsAudienceFilter,
    collectionFilter,
    search,
    mealFilter,
  ]);

  const visibleProducts = useMemo(() => {
    const fashionFiltered = isFashionStorefront
      ? filterFashionStorefrontProducts(
          products,
          {
            size: fashionSizeFilter,
            color: fashionColorFilter,
            minPrice: fashionMinPrice,
            maxPrice: fashionMaxPrice,
            availability: fashionAvailabilityFilter,
          },
          Boolean(data?.store.is_premium),
        )
      : products;
    return filterStorefrontProductsOnOffer(fashionFiltered, onlyOffers);
  }, [
    data?.store.is_premium,
    fashionAvailabilityFilter,
    fashionColorFilter,
    fashionMaxPrice,
    fashionMinPrice,
    fashionSizeFilter,
    isFashionStorefront,
    onlyOffers,
    products,
  ]);

  const availableSportsNodes = useMemo(() => {
    if (!data) return [];
    return data.sports.nodes.filter((node) =>
      data.products.some((product) =>
        sportsBranchIds(data.sports.nodes, node.id).some((id) =>
          product.sportsNodeIds.includes(id),
        ),
      ),
    );
  }, [data]);
  const availableSportsTypes = useMemo(
    () =>
      Array.from(
        new Set((data?.products ?? []).map((product) => product.sportsProductType).filter(Boolean)),
      ) as string[],
    [data],
  );
  const availableSportsAudiences = useMemo(
    () =>
      Array.from(
        new Set((data?.products ?? []).map((product) => product.sportsAudience).filter(Boolean)),
      ) as string[],
    [data],
  );
  const availableCollections = useMemo(
    () =>
      (data?.sports.collections ?? []).filter((collection) =>
        (data?.products ?? []).some((product) =>
          product.sportsCollectionNames.includes(collection.name),
        ),
      ),
    [data],
  );

  const hasPizzaItems =
    isPizzeriaStorefront && cart.items.some((item) => item.pizza || item.addonId);
  const pizzaDelivery =
    hasPizzaItems && Boolean(data?.pizzeria?.deliveryAvailable) && fulfillment === "delivery";
  const canOfferFashionDelivery =
    isFashionStorefront &&
    Boolean(data?.deliveryAvailable) &&
    canDeliverEveryItem(
      cart.items.map((item) => ({ deliveryEnabled: Boolean(item.deliveryEnabled) })),
    );
  const fashionDelivery = canOfferFashionDelivery && fulfillment === "delivery";
  const canOfferManualPremiumDelivery =
    isPremiumStorefront &&
    !isPizzeriaStorefront &&
    !isFashionStorefront &&
    (!isMarmitariaStorefront ||
      canDeliverEveryItem(
        cart.items.map((item) => ({ deliveryEnabled: Boolean(item.deliveryEnabled) })),
      ));
  const manualPremiumDelivery = canOfferManualPremiumDelivery && fulfillment === "delivery";
  const deliveryQuoteRequired = pizzaDelivery || fashionDelivery;
  const currentQuote =
    deliveryQuote?.cep === delivery.cep.replace(/\D/g, "") ? deliveryQuote : null;
  const shippingFee = deliveryQuoteRequired ? (currentQuote?.allowed ? currentQuote.fee : 0) : 0;
  const couponDiscount = appliedCoupon
    ? Number(
        cart.items
          .reduce(
            (sum, item) =>
              cartItemIsCouponEligible(item)
                ? sum +
                  calculateCouponLineDiscount(
                    item.unitPrice,
                    item.quantity,
                    appliedCoupon.discountPercent,
                  )
                : sum,
            0,
          )
          .toFixed(2),
      )
    : 0;
  const discountedProductSubtotal = Math.max(0, Number((cart.total - couponDiscount).toFixed(2)));
  const checkoutTotal = deliveryTotal(discountedProductSubtotal, shippingFee);
  const plans = useMemo(() => {
    if (!data?.store.allow_installments) return [];
    return installmentOptions(
      checkoutTotal,
      data.store.max_installments,
      data.store.min_installment_amount,
    );
  }, [data, checkoutTotal]);

  if (!data) {
    return (
      <EmptyState
        title="Esta loja não está disponível no momento."
        text="O link pode estar incorreto ou a loja foi desativada."
      />
    );
  }

  const { store } = data;
  const handleShareStore = async () => {
    const storeName = stripEmoji(store.name);
    const url = new URL(`/s/${encodeURIComponent(store.slug)}`, window.location.origin).toString();
    const text = `Conheça a loja ${storeName} na Vitrini.`;

    if (navigator.share) {
      try {
        await navigator.share({ title: storeName, text, url });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        toast.success("Link público da loja copiado.");
      } else {
        window.prompt("Copie o link público da loja:", url);
      }
    } catch {
      toast.error("Não foi possível compartilhar o link da loja.");
    }
  };
  const currentPromoSlide = promoSlides[bannerIndex % Math.max(promoSlides.length, 1)] ?? null;
  const heroContent = currentPromoSlide ?? store.promo_banner;
  const visibleFashionHeroContent = heroContent?.content_visible ? heroContent : null;
  const fashionHeroTitle = visibleFashionHeroContent?.title || "Uma nova forma de vestir você";
  const fashionHeroSubtitle =
    visibleFashionHeroContent?.subtitle ||
    store.welcome_message ||
    "Descubra peças escolhidas para o seu estilo.";
  const fashionBannerAction = getFashionBannerAction(heroContent);
  const fashionHeroCtaLabel = fashionBannerAction.label;
  const showFashionHeroCta = fashionBannerAction.showCta;
  const fashionHeroHref = fashionBannerAction.href;
  const fashionHeroCopy = (
    <>
      <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.28em] text-white/80 sm:text-xs">
        {stripEmoji(store.name)} · coleção premium
      </p>
      <h1 className="max-w-lg text-3xl font-semibold leading-[1.02] tracking-[-0.04em] sm:text-5xl lg:text-6xl">
        {stripEmoji(fashionHeroTitle)}
      </h1>
      <p className="mt-4 max-w-md text-sm leading-6 text-white/85 sm:text-base">
        {stripEmoji(fashionHeroSubtitle)}
      </p>
    </>
  );
  // Preserva sempre o banner configurado pelo lojista; a arte do nicho é apenas fallback.
  const fashionDefaultBanner = getFashionStoreDefaultBanner(store.category);
  const mainStorefrontBanner =
    (isFashionPremium ? currentPromoSlide?.image_url : null) ||
    store.banner ||
    (isFashionPremium
      ? fashionDefaultBanner
      : data.sports.settings?.banner_url || fashionDefaultBanner);
  const storefrontWidth = isTechnology
    ? "max-w-6xl"
    : isFashionStorefront
      ? "max-w-7xl"
      : "max-w-3xl";
  const categoryOptions = isTechnology ? technologyCategories : data.categories;
  const isMarmitaria = isMarmitariaStorefront;
  const isPremium = isPremiumStorefront;
  const hasFashionFilters =
    fashionFilterOptions.sizes.length > 1 ||
    fashionFilterOptions.colors.length > 1 ||
    fashionFilterOptions.priceRange !== null ||
    fashionFilterOptions.hasAvailabilityFilter;
  const hasActiveFashionFilters = Boolean(
    fashionSizeFilter ||
    fashionColorFilter ||
    fashionMinPrice ||
    fashionMaxPrice ||
    fashionAvailabilityFilter !== "all",
  );
  const deliveryRequired =
    pizzaDelivery ||
    fashionDelivery ||
    manualPremiumDelivery ||
    (isMarmitaria &&
      cart.items.some((item) => item.deliveryEnabled) &&
      (!isPremiumStorefront || canOfferManualPremiumDelivery));
  const addressRequired = isPremiumStorefront || deliveryRequired;

  function openQuote(product: StorefrontProduct, choices: Record<string, string>) {
    const selectedOptions = product.options
      .map((option) =>
        choices[option.name]
          ? `${stripEmoji(option.name)}: ${stripEmoji(choices[option.name] ?? "")}`
          : null,
      )
      .filter((value): value is string => Boolean(value));
    const optionsText = selectedOptions.length
      ? ` Opções escolhidas: ${selectedOptions.join(", ")}.`
      : "";
    const message = isTechnology
      ? `${buildTechnologyQuoteMessage(stripEmoji(product.name))}${optionsText}`
      : `Olá, gostaria de fazer um orçamento para ${stripEmoji(product.name)}.${optionsText} Gostaria de ver a disponibilidade para fazer este serviço!`;
    window.open(whatsappLink(store.whatsapp, message), "_blank", "noopener");
  }

  async function checkDelivery() {
    const cep = delivery.cep.replace(/\D/g, "");
    if (cep.length !== 8) {
      setDeliveryError("Informe um CEP válido com 8 dígitos.");
      return;
    }
    setCheckingDelivery(true);
    setDeliveryError("");
    setDeliveryQuote(null);
    try {
      const result = await getDeliveryQuote({ data: { slug: params.slug, cep } });
      setDeliveryQuote({ ...result, cep });
      if (!result.allowed)
        setDeliveryError("Não atendemos entrega neste CEP. Você pode escolher retirada.");
    } catch (error) {
      setDeliveryError(
        error instanceof Error
          ? error.message
          : "Não foi possível verificar a entrega. Tente novamente.",
      );
    } finally {
      setCheckingDelivery(false);
    }
  }

  async function applyCoupon() {
    if (!data?.store) return;
    if (!isPremiumStorefront) {
      toast.error("Cupons de desconto estão disponíveis apenas para lojas PRO.");
      return;
    }
    if (!couponInput.trim()) {
      toast.error("Digite o código do cupom.");
      return;
    }
    setApplyingCoupon(true);
    try {
      const result = await validateCoupon({
        data: { storeId: data.store.id, code: couponInput },
      });
      if (!cart.items.some((item) => cartItemIsCouponEligible(item, result.appliesToAllProducts))) {
        toast.error("Nenhum produto do carrinho está elegível para este cupom.");
        return;
      }
      setAppliedCoupon(result);
      setCouponInput(result.code);
      setDeliveryQuote(null);
      setDeliveryError("");
      toast.success(
        result.appliesToAllProducts
          ? `Cupom aplicado: ${result.discountPercent}% em toda a loja, exceto produtos excluídos.`
          : `Cupom aplicado: ${result.discountPercent}% nos produtos habilitados.`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível validar este cupom.");
    } finally {
      setApplyingCoupon(false);
    }
  }

  function removeCoupon() {
    setAppliedCoupon(null);
    setCouponInput("");
    setDeliveryQuote(null);
    setDeliveryError("");
  }

  async function lookupCep() {
    const cep = delivery.cep.replace(/\D/g, "");
    if (cep.length !== 8) return;
    setLookingUpCep(true);
    try {
      const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const result = await response.json();
      if (result.erro) throw new Error("CEP não encontrado");
      setDelivery((current) => ({
        ...current,
        cep: cep.replace(/(\d{5})(\d{3})/, "$1-$2"),
        address: result.logradouro ?? "",
        neighborhood: result.bairro ?? "",
        city: result.localidade ?? "",
        state: result.uf ?? "",
      }));
    } catch {
      toast.error("Não foi possível localizar esse CEP.");
    } finally {
      setLookingUpCep(false);
    }
  }

  function stockOf(product: StorefrontProduct) {
    return stockOfProduct(stockInput(product));
  }

  function statusOf(product: StorefrontProduct) {
    return getStorefrontStockStatus(stockInput(product));
  }

  function addSimple(product: StorefrontProduct, quantity = 1) {
    cart.add(
      {
        key: product.id,
        productId: product.id,
        name: product.name,
        description: product.description,
        unitPrice: effectivePrice(product),
        imageUrl: product.image,
        deliveryEnabled: product.deliveryEnabled,
        couponEligible: product.couponEligible,
        maxQuantity: product.track_stock ? product.stock : null,
      },
      quantity,
    );
    setProductQuantities((current) => ({ ...current, [product.id]: 1 }));
    void track({ data: { storeId: store.id, type: "add_to_cart", productId: product.id } });
    toast.success(`${stripEmoji(product.name)} adicionado!`);
  }

  async function handleReceiptChange(file: File | null) {
    if (!file) return;
    const allowed = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
    type Allowed = (typeof allowed)[number];
    if (!allowed.includes(file.type as Allowed)) {
      toast.error("Envie o comprovante em PDF, JPG, PNG ou WEBP.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error("O comprovante deve ter no máximo 8 MB.");
      return;
    }
    setUploadingReceipt(true);
    try {
      const buffer = await file.arrayBuffer();
      let binary = "";
      const view = new Uint8Array(buffer);
      for (let i = 0; i < view.length; i += 8192) {
        binary += String.fromCharCode(...view.subarray(i, i + 8192));
      }
      const result = await uploadReceipt({
        data: {
          storeId: store.id,
          contentType: file.type as Allowed,
          base64: btoa(binary),
        },
      });
      setReceipt({ name: file.name, path: result.path, url: result.url });
      toast.success("Comprovante anexado!");
    } catch {
      toast.error("Não foi possível anexar o comprovante. Tente novamente.");
    }
    setUploadingReceipt(false);
  }

  async function handleSend() {
    if (!cart.items.length) return;
    if (isPremiumConfectioneryStorefront) {
      const contactError = validateConfectioneryCustomerContact(customer.name, customer.whatsapp);
      if (contactError) {
        toast.error(contactError);
        return;
      }
    }
    if (appliedCoupon && couponDiscount <= 0) {
      toast.error(
        "O cupom não tem produtos elegíveis no carrinho. Remova-o ou altere os produtos.",
      );
      return;
    }
    if (!isPizzeriaStorefront && cart.items.some((item) => item.pizza || item.addonId)) {
      toast.error(
        "O carrinho tem itens de pizzaria que não pertencem a esta loja. Limpe o carrinho e tente novamente.",
      );
      return;
    }
    if (deliveryQuoteRequired && !currentQuote?.allowed) {
      toast.error("Verifique o CEP de entrega antes de enviar o pedido.");
      return;
    }
    if (addressRequired && !/^\d{5}-?\d{3}$/.test(delivery.cep.trim())) {
      toast.error("Informe um CEP válido para o endereço.");
      return;
    }
    if (
      addressRequired &&
      ![
        delivery.address,
        delivery.number,
        delivery.neighborhood,
        delivery.city,
        delivery.state,
      ].every((value) => value.trim())
    ) {
      toast.error("Preencha o endereço completo.");
      return;
    }
    if (
      isPizzeriaStorefront &&
      data?.pizzeria?.requireDrink &&
      data.pizzeria.addons.some((a) => a.group === "bebida") &&
      cart.items.some((i) => i.pizza) &&
      !cart.items.some((i) => i.addonId)
    ) {
      toast.error("Escolha pelo menos uma bebida para acompanhar a pizza.");
      return;
    }
    setSending(true);
    const count =
      paymentMode === "card" ? 1 : plans.some((p) => p.count === installments) ? installments : 1;
    if (paymentMode === "card" && !cardPaymentAvailable) {
      toast.error("O pagamento com cartão não está disponível no momento.");
      return;
    }
    if (paymentMode === "card" && !cardCheckoutKey.current) {
      cardCheckoutKey.current = `${crypto.randomUUID()}-${Date.now()}`;
    }
    try {
      const order = await sendOrder({
        data: {
          storeId: store.id,
          cardCheckout: paymentMode === "card",
          cardCheckoutIdempotencyKey: cardCheckoutKey.current ?? undefined,
          couponCode: appliedCoupon?.code ?? "",
          fulfillmentType: deliveryRequired ? "delivery" : "pickup",
          customerName: customer.name,
          customerWhatsapp: customer.whatsapp,
          note:
            hasPizzaItems && !pizzaDelivery
              ? `${customer.note}${customer.note ? "\n" : ""}Retirada na pizzaria.`
              : customer.note,
          paymentDeclared: count > 1 ? false : paid,
          paymentMethod: count > 1 ? "parcelado" : "pix_avista",
          installments: count,
          receiptPath: receipt?.path ?? null,
          deliveryAddress: addressRequired ? delivery : null,
          items: cart.items.map((i) =>
            i.pizza
              ? { pizza: i.pizza, quantity: i.quantity }
              : i.addonId
                ? { addonId: i.addonId, quantity: i.quantity }
                : {
                    productId: i.productId,
                    variantId: i.variantId ?? null,
                    variantLabel: i.variantLabel ?? null,
                    quantity: i.quantity,
                  },
          ),
        },
      });
      if (paymentMode === "card" && order.checkoutUrl) {
        window.location.assign(order.checkoutUrl);
        return;
      }
      const message = buildOrderMessage({
        sellerName: store.seller_name || store.name,
        items: cart.items,
        total: order.total,
        deliveryFee: order.deliveryFee,
        couponCode: order.couponCode,
        couponDiscount: order.couponDiscount,
        deliveryFeeToBeAgreed: manualPremiumDelivery,
        fulfillmentType: deliveryRequired ? "delivery" : "pickup",
        paid: count > 1 ? false : paid,
        customerName: customer.name,
        note:
          hasPizzaItems && !pizzaDelivery
            ? `${customer.note}\nRetirada na pizzaria.`.trim()
            : customer.note,
        installments: count,
        receiptUrl: receipt?.url ?? null,
        deliveryAddress: deliveryRequired ? delivery : null,
      });
      window.open(whatsappLink(store.whatsapp, message), "_blank", "noopener");
      cart.clear();
      setAppliedCoupon(null);
      setCouponInput("");
      setCartOpen(false);
      setStep("cart");
      setPaid(false);
      setPaymentMode("pix");
      cardCheckoutKey.current = null;
      setReceipt(null);
      setInstallments(1);
      toast.success("Pedido enviado para o WhatsApp da loja!");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível registrar o pedido. Tente novamente.",
      );
    } finally {
      setSending(false);
    }
  }

  const pixTypeLabel =
    PIX_KEY_TYPES.find((t) => t.value === store.pix_key_type)?.label ?? "Chave Pix";

  return (
    <div
      className={cn(
        "vitrini-storefront min-h-screen pb-28",
        isFashionPremium && "fashion-premium-storefront",
      )}
      style={{
        ["--brand" as string]: store.primary_color,
        ["--store-secondary" as string]: store.secondary_color,
        ["--store-accent" as string]: store.accent_color,
        ["--store-button" as string]: store.button_color,
        ["--store-background" as string]: store.background_color,
        ["--store-text" as string]: store.text_color,
        ["--store-text-secondary" as string]: store.theme_palette["text_secondary"] ?? "#64748b",
        ["--store-header" as string]: store.theme_palette["header"] ?? store.primary_color,
        ["--store-menu" as string]: store.theme_palette["menu"] ?? "#ffffff",
        ["--store-links" as string]: store.theme_palette["links"] ?? store.secondary_color,
        ["--store-prices" as string]: store.theme_palette["prices"] ?? store.primary_color,
        ["--store-offers" as string]: store.theme_palette["offers"] ?? "#dc2626",
        ["--store-badges" as string]: store.theme_palette["badges"] ?? store.accent_color,
        ["--store-cards" as string]: store.theme_palette["cards"] ?? "#ffffff",
        ["--store-borders" as string]: store.theme_palette["borders"] ?? "#e2e8f0",
        ["--store-footer" as string]: store.theme_palette["footer"] ?? store.primary_color,
        ["--store-filters" as string]: store.theme_palette["filters"] ?? "#f1f5f9",
        ["--sports-primary" as string]: store.primary_color,
        ["--sports-secondary" as string]: store.secondary_color,
        backgroundColor: store.background_color,
        color: store.text_color,
      }}
    >
      {isFashionStorefront && !isPremium ? (
        <div
          className="sticky top-0 z-40 border-b backdrop-blur"
          style={{
            backgroundColor: store.theme_palette?.["menu"] ?? store.background_color,
            borderColor: store.theme_palette?.["borders"] ?? "#e2e8f0",
          }}
        >
          <div className="mx-auto flex min-h-16 max-w-7xl items-center gap-3 px-4">
            <Link
              to="/"
              className="flex min-w-0 items-center gap-2 text-sm font-semibold"
              aria-label="Voltar ao Vitrini"
            >
              <StoreIcon className="size-4 shrink-0" />
              <span className="hidden sm:inline">Vitrini</span>
            </Link>
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
              <StoreLogoPreview
                logo={store.logo}
                storeName={stripEmoji(store.name)}
                primaryColor={store.primary_color}
                accentColor={store.accent_color}
                className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-card"
              />
              <a
                href={`/s/${store.slug}`}
                className="truncate text-sm font-bold hover:underline sm:text-base"
                aria-label={`Ir para a loja ${stripEmoji(store.name)}`}
              >
                {stripEmoji(store.name)}
              </a>
            </div>
            <nav
              aria-label="Navegação da loja"
              className="hidden items-center gap-5 text-sm font-medium md:flex"
            >
              <a href="#inicio" className="hover:underline">
                Início
              </a>
              {data.categories.length ? (
                <a href="#categorias" className="hover:underline">
                  Categorias
                </a>
              ) : null}
              <a href="#catalogo" className="hover:underline">
                Produtos
              </a>
            </nav>
            <Button
              type="button"
              size="sm"
              className="shrink-0 gap-2"
              style={{ backgroundColor: store.button_color }}
              aria-label={`Abrir carrinho, ${cart.count} ${cart.count === 1 ? "item" : "itens"}`}
              onClick={() => {
                setCartOpen(true);
                if (cart.count) {
                  void track({ data: { storeId: store.id, type: "checkout_started" } });
                }
              }}
            >
              <ShoppingBag className="size-4" />
              <span className="hidden sm:inline">Carrinho</span>
              {cart.count ? (
                <span className="rounded-full bg-white/20 px-1.5 text-xs">{cart.count}</span>
              ) : null}
            </Button>
          </div>
        </div>
      ) : null}
      {isTechnology ? (
        <TechnologyStorefrontTop
          store={store}
          products={technologyProducts}
          categories={data.categories}
          showCatalog={showTechnologyCatalog}
          onSelectProduct={openSelectedProduct}
        />
      ) : null}
      {isPremium && !isTechnology ? (
        <PremiumStorefrontNav
          store={store}
          variant={isFashionStorefront ? "fashion" : "default"}
          cartCount={cart.count}
          onOpenCart={() => {
            setCartOpen(true);
            if (cart.count) {
              void track({ data: { storeId: store.id, type: "checkout_started" } });
            }
          }}
          onOpenAccount={() => setAccountOpen(true)}
          onShareStore={handleShareStore}
        />
      ) : null}
      <header
        id={isTechnology ? undefined : "inicio"}
        className={cn("relative", isTechnology && "hidden", isFashionPremium && "fashion-hero")}
      >
        <div
          className={cn(
            "relative min-h-[180px] aspect-[2.4/1] w-full overflow-hidden sm:min-h-[260px] lg:min-h-[340px]",
            isFashionPremium && "fashion-hero__media",
          )}
          style={{
            background:
              isFashionPremium || mainStorefrontBanner
                ? undefined
                : "linear-gradient(120deg, #ffffff 0%, #f8fafc 52%, #e2e8f0 150%)",
            backgroundImage: mainStorefrontBanner ? `url("${mainStorefrontBanner}")` : undefined,
            backgroundColor: isFashionPremium ? store.background_color : undefined,
            backgroundPosition: "center",
            backgroundRepeat: "no-repeat",
            backgroundSize: isFashionPremium ? undefined : "cover",
          }}
        >
          {!isFashionPremium && currentPromoSlide?.image_url ? (
            <img
              key={currentPromoSlide.image_url}
              src={currentPromoSlide.image_url}
              alt={stripEmoji(currentPromoSlide.title || `Banner ${bannerIndex + 1}`)}
              className="absolute inset-0 size-full object-cover"
            />
          ) : null}
          {isFashionPremium ? (
            showFashionHeroCta ? (
              <div className="fashion-hero__overlay absolute inset-0">
                <div
                  className={cn("relative mx-auto flex h-full items-center px-6", storefrontWidth)}
                >
                  <div className="max-w-xl text-white drop-shadow-[0_2px_18px_rgb(0_0_0_/_45%)]">
                    {fashionHeroCopy}
                    <a
                      href={fashionHeroHref}
                      className="mt-6 inline-flex min-h-11 items-center justify-center rounded-full border border-white/70 px-5 text-sm font-bold text-white no-underline shadow-none transition hover:-translate-y-0.5 hover:brightness-110 hover:shadow-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                      style={{ backgroundColor: store.button_color, color: "#fff" }}
                    >
                      {stripEmoji(fashionHeroCtaLabel)}
                    </a>
                  </div>
                </div>
              </div>
            ) : (
              <a
                href={fashionHeroHref}
                aria-label={`Abrir coleção: ${stripEmoji(fashionHeroTitle)}`}
                className="fashion-hero__overlay absolute inset-0 flex items-center text-white no-underline"
              >
                <div
                  className={cn(
                    "relative mx-auto flex h-full w-full items-center px-6",
                    storefrontWidth,
                  )}
                >
                  <div className="max-w-xl text-white drop-shadow-[0_2px_18px_rgb(0_0_0_/_45%)]">
                    {fashionHeroCopy}
                  </div>
                </div>
              </a>
            )
          ) : heroContent?.content_visible ? (
            <div
              className={cn(
                "relative mx-auto flex h-full items-center px-6 drop-shadow-lg",
                storefrontWidth,
              )}
              style={{ color: store.theme_palette?.["header"] ?? store.primary_color }}
            >
              <div>
                <p className="text-2xl font-black uppercase sm:text-4xl">
                  {stripEmoji(heroContent.title)}
                </p>
                <p
                  className="mt-1 text-sm sm:text-base"
                  style={{
                    color: store.theme_palette?.["text_secondary"] ?? store.secondary_color,
                  }}
                >
                  {stripEmoji(heroContent.subtitle)}
                </p>
                <a
                  href={heroContent.cta_href || "#produtos"}
                  className={cn(
                    "mt-3 inline-flex rounded-full px-4 py-2 text-xs font-bold",
                    isPremiumConfectioneryStore &&
                      "min-h-11 items-center justify-center border border-white/70 px-5 text-sm text-white transition hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
                  )}
                  style={{
                    backgroundColor: store.button_color,
                    ...(isPremiumConfectioneryStore ? { color: "#fff" } : {}),
                  }}
                >
                  {stripEmoji(heroContent.cta_label)}
                </a>
              </div>
            </div>
          ) : null}
          {promoSlides.length > 1 ? (
            <div
              role="region"
              aria-roledescription="carrossel"
              aria-label="Banners principais da loja"
              className="pointer-events-none absolute inset-0"
            >
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Banner anterior"
                className={cn(
                  "pointer-events-auto absolute left-3 top-[74%] z-10 -translate-y-1/2 rounded-full border border-white/40 bg-black/25 text-white shadow-md backdrop-blur-sm transition-colors hover:bg-black/40 hover:text-white",
                  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:top-[58%] dark:bg-black/25 dark:text-white dark:hover:bg-black/40",
                )}
                onClick={() =>
                  setBannerIndex(
                    (current) => (current - 1 + promoSlides.length) % promoSlides.length,
                  )
                }
              >
                <ChevronLeft />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Próximo banner"
                className={cn(
                  "pointer-events-auto absolute right-3 top-[74%] z-10 -translate-y-1/2 rounded-full border border-white/40 bg-black/25 text-white shadow-md backdrop-blur-sm transition-colors hover:bg-black/40 hover:text-white",
                  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:top-[58%] dark:bg-black/25 dark:text-white dark:hover:bg-black/40",
                )}
                onClick={() => setBannerIndex((current) => (current + 1) % promoSlides.length)}
              >
                <ChevronRight />
              </Button>
              <div className="pointer-events-auto absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2">
                {promoSlides.map((slide, index) => (
                  <button
                    key={`${slide.image_url}-${index}`}
                    type="button"
                    aria-label={`Exibir banner ${index + 1} de ${promoSlides.length}`}
                    aria-pressed={index === bannerIndex % promoSlides.length}
                    onClick={() => setBannerIndex(index)}
                    className={cn(
                      "size-3 rounded-full border border-white shadow",
                      index === bannerIndex % promoSlides.length ? "bg-white" : "bg-white/40",
                    )}
                  />
                ))}
              </div>
            </div>
          ) : null}
        </div>
        <div className={cn("mx-auto px-4", storefrontWidth)}>
          {!isFashionPremium ? (
            <div
              id={isTechnology ? undefined : "contato"}
              className="surface vitrini-glow mt-4 flex items-start gap-4 p-4 sm:p-5"
            >
              <StoreLogoPreview
                logo={store.logo}
                storeName={stripEmoji(store.name)}
                primaryColor={store.primary_color}
                accentColor={store.accent_color}
                className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border bg-card text-2xl font-bold text-white sm:size-20"
              />
              <div className="min-w-0 flex-1">
                <p
                  className="mb-1 text-[10px] font-bold uppercase tracking-[0.22em]"
                  style={{ color: store.accent_color }}
                >
                  VITRINI • LOJA ONLINE
                </p>
                <h1 className="truncate text-xl font-bold sm:text-2xl">
                  <a href={`/s/${store.slug}`} className="hover:underline">
                    {stripEmoji(store.name)}
                  </a>
                </h1>
                <p
                  className={cn(
                    "mt-1 text-sm text-muted-foreground",
                    !expandedStoreDescription && "line-clamp-3",
                  )}
                >
                  {isTechnology
                    ? TECHNOLOGY_STOREFRONT_DESCRIPTION
                    : stripEmoji(String(store.description ?? ""))}
                </p>
                {(isTechnology ? TECHNOLOGY_STOREFRONT_DESCRIPTION : store.description).length >
                260 ? (
                  <button
                    type="button"
                    className="mt-0.5 w-fit text-xs font-semibold text-[var(--store-links)] hover:underline"
                    aria-expanded={expandedStoreDescription}
                    onClick={() => setExpandedStoreDescription((current) => !current)}
                  >
                    {expandedStoreDescription ? "Ver menos" : "Ver descrição completa"}
                  </button>
                ) : null}
                <div className="mt-2 flex flex-wrap gap-2">
                  <a
                    href={whatsappLink(
                      store.whatsapp,
                      `Olá, ${stripEmoji(store.seller_name || store.name)}!`,
                    )}
                    target="_blank"
                    rel="noopener"
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-white"
                    style={{ backgroundColor: store.button_color }}
                  >
                    <MessageCircle className="size-3.5" /> WhatsApp
                  </a>
                  {instagramHref(store.instagram) ? (
                    <a
                      href={instagramHref(store.instagram) ?? undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium"
                      style={{ borderColor: store.accent_color, color: store.secondary_color }}
                    >
                      <Instagram className="size-3.5" /> Instagram
                    </a>
                  ) : null}
                  <button
                    type="button"
                    title="Compartilhar essa loja"
                    aria-label={`Compartilhar essa loja: ${stripEmoji(store.name)}`}
                    className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                    style={{ borderColor: store.accent_color, color: store.secondary_color }}
                    onClick={() => void handleShareStore()}
                  >
                    <Share2 className="size-3.5" aria-hidden="true" /> Compartilhar
                  </button>
                </div>
              </div>
            </div>
          ) : null}
          {!isFashionPremium && store.welcome_message ? (
            <p
              className="mt-3 text-center text-sm"
              style={{ color: store.theme_palette?.["text_secondary"] ?? store.secondary_color }}
            >
              {store.welcome_message}
            </p>
          ) : null}
        </div>
      </header>

      {isPremium && data.premiumSections.length ? (
        <PublicPremiumSections sections={data.premiumSections} primaryColor={store.primary_color} />
      ) : null}

      <div
        className={cn(
          "mx-auto mt-4 px-4",
          storefrontWidth,
          isTechnology && !showTechnologyCatalog && "hidden",
          isFashionPremium && "fashion-search-wrap",
        )}
      >
        {isFashionPremium ? (
          <div className="flex flex-col items-end">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-8 rounded-full"
              aria-label={searchOpen ? "Fechar busca" : "Abrir busca"}
              aria-expanded={searchOpen}
              title={searchOpen ? "Fechar busca" : "Buscar na loja"}
              onClick={() => setSearchOpen((current) => !current)}
            >
              <Search className="size-4" aria-hidden="true" />
            </Button>
            {searchOpen ? (
              <Input
                autoFocus
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar produto, serviço ou categoria..."
                aria-label="Buscar na loja"
                className="mt-2 w-full"
              />
            ) : null}
          </div>
        ) : (
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar produto, serviço ou categoria..."
            aria-label="Buscar na loja"
          />
        )}
      </div>
      {data.sports.collections.length ? (
        <section className={cn("mx-auto mt-4 px-4", storefrontWidth)}>
          <div className="flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none]">
            {data.sports.collections
              .filter((collection) => collection.is_featured)
              .map((collection) => (
                <button
                  key={collection.id}
                  type="button"
                  className="surface min-w-48 overflow-hidden text-left"
                  onClick={() => {
                    setSearch(collection.name);
                    if (isFashionPremium) setSearchOpen(true);
                  }}
                >
                  {collection.image_url ? (
                    <img src={collection.image_url} alt="" className="h-20 w-full object-cover" />
                  ) : null}
                  <span className="block px-3 py-2 text-sm font-semibold">
                    {stripEmoji(collection.name)}
                  </span>
                </button>
              ))}
          </div>
        </section>
      ) : null}

      <main
        className={cn(
          "mx-auto mt-5 space-y-5 px-4",
          isFashionPremium && "px-2 sm:px-4",
          storefrontWidth,
        )}
      >
        {isPizzeriaStorefront && data.pizzeria ? (
          <PizzeriaBuilder
            menu={data.pizzeria}
            color={store.primary_color}
            onAdd={(item) => {
              cart.add(item, 1);
              void track({ data: { storeId: store.id, type: "add_to_cart" } });
              toast.success(`${stripEmoji(item.name)} adicionado!`);
            }}
          />
        ) : null}
        {!isPremium && data.products.some((product) => product.is_featured) ? (
          <StorefrontShelf
            title="Destaques"
            products={data.products.filter((product) => product.is_featured).slice(0, 6)}
            onSelect={openSelectedProduct}
          />
        ) : null}
        {!isPremium &&
        data.products.some((product) =>
          product.module === "joias" ? product.jewelryIsNewRelease : product.sportsIsNewRelease,
        ) ? (
          <StorefrontShelf
            title="Novidades"
            products={data.products
              .filter((product) =>
                product.module === "joias"
                  ? product.jewelryIsNewRelease
                  : product.sportsIsNewRelease,
              )
              .slice(0, 6)}
            onSelect={openSelectedProduct}
          />
        ) : null}
        {!isPremium &&
        data.products.some((product) =>
          product.module === "joias"
            ? isJewelryOfferCurrent(product.jewelryOfferActive, product.jewelryOfferExpiresAt)
            : product.sportsOfferActive,
        ) ? (
          <StorefrontShelf
            title="Ofertas"
            products={data.products
              .filter((product) =>
                product.module === "joias"
                  ? isJewelryOfferCurrent(product.jewelryOfferActive, product.jewelryOfferExpiresAt)
                  : product.sportsOfferActive,
              )
              .slice(0, 6)}
            onSelect={openSelectedProduct}
          />
        ) : null}
        {data.categories.length > 0 && !isTechnology ? (
          <section
            id={isFashionStorefront ? "categorias" : undefined}
            className={cn(
              "surface rounded-2xl border p-4 shadow-sm",
              isFashionPremium && "fashion-collections",
            )}
            style={
              isFashionPremium && !fashionCollectionsOpen
                ? { padding: 0, border: "none", boxShadow: "none", background: "transparent" }
                : undefined
            }
          >
            <div
              className={cn(
                "mb-3 flex items-center justify-between",
                isFashionPremium && !fashionCollectionsOpen && "mb-0",
              )}
            >
              <div>
                {(!isFashionPremium || fashionCollectionsOpen) && (
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
                    {isFashionPremium ? "Explore por estilo" : "Navegue"}
                  </p>
                )}
                {isFashionPremium ? (
                  <button
                    type="button"
                    aria-expanded={fashionCollectionsOpen}
                    aria-controls="fashion-collections-grid"
                    className={cn(
                      "inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      fashionCollectionsOpen
                        ? "mt-1 min-h-10 gap-1 rounded-md text-sm font-bold"
                        : "h-7 gap-1.5 rounded-full border border-input bg-background px-2 text-[11px] font-medium shadow-sm hover:bg-accent hover:text-accent-foreground",
                    )}
                    onClick={() => setFashionCollectionsOpen((open) => !open)}
                  >
                    <span>Coleções</span>
                    <ChevronDown
                      aria-hidden="true"
                      className={cn(
                        "size-4 transition-transform",
                        fashionCollectionsOpen && "rotate-180",
                      )}
                    />
                  </button>
                ) : (
                  <h2 className="mt-1 text-sm font-bold">Categorias</h2>
                )}
              </div>
              <span className="text-xs text-muted-foreground">
                {data.categories.length} disponíveis
              </span>
            </div>
            <div
              id={isFashionPremium ? "fashion-collections-grid" : undefined}
              className={cn(
                "flex flex-wrap gap-2",
                isFashionPremium && "fashion-collections__grid",
              )}
              style={{
                display: isFashionPremium && !fashionCollectionsOpen ? "none" : undefined,
              }}
            >
              {data.categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={activeCategory === category.id}
                  className={cn(
                    "flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold transition hover:-translate-y-0.5 hover:shadow-sm",
                    isFashionPremium && "fashion-collection-chip",
                    activeCategory === category.id
                      ? "border-[var(--store-links)] bg-[var(--store-links)] text-white shadow-sm"
                      : "bg-background/80",
                  )}
                  style={{ borderColor: store.theme_palette?.["borders"] ?? "#e2e8f0" }}
                  onClick={() => {
                    setActiveCategory(category.id);
                    setModuleFilter(category.module ?? "all");
                    document.getElementById("catalogo")?.scrollIntoView({
                      behavior: "smooth",
                      block: "start",
                    });
                  }}
                >
                  {(() => {
                    const productImage = data.products.find(
                      (product) => product.category_id === category.id && product.image,
                    )?.image;
                    const image =
                      category.image ||
                      (isFashionPremium ? productImage || fashionDefaultBanner : null);
                    return image ? (
                      <img
                        src={image}
                        alt=""
                        loading="lazy"
                        className={cn(
                          "size-7 rounded-full object-cover",
                          isFashionPremium && "size-14 rounded-xl",
                        )}
                      />
                    ) : null;
                  })()}
                  {stripEmoji(category.name)}
                </button>
              ))}
            </div>
          </section>
        ) : null}
      </main>

      <div
        className={cn(
          "sticky z-20 mt-4 border-y py-2 backdrop-blur",
          isFashionStorefront ? "top-16" : "top-0",
          isTechnology && !showTechnologyCatalog && "hidden",
          isFashionPremium && "fashion-filter-bar",
        )}
        style={{
          backgroundColor: `${store.theme_palette?.["header"] ?? store.primary_color}eF`,
          borderColor: store.theme_palette?.["borders"] ?? "#e2e8f0",
        }}
      >
        <div
          className={cn(
            "mx-auto flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]",
            storefrontWidth,
          )}
        >
          {(
            [
              "roupas",
              "roupas_esportivas",
              "roupas_treino",
              "calcados",
              "cafeteria",
              "marmitaria",
              "joias",
              "informatica",
            ] as const
          ).map((module) => {
            return data.products.some((product) => product.module === module) ? (
              <CategoryChip
                key={module}
                label={getStoreModuleLabel(store.category, module)}
                active={moduleFilter === module}
                onClick={() => {
                  setModuleFilter(module);
                  setActiveCategory("all");
                  setActiveSportsNode("all");
                }}
                color={data.sports.settings?.primary_color ?? store.primary_color}
              />
            ) : null;
          })}
          {moduleFilter === "marmitaria" ? (
            <>
              <CategoryChip
                label="Todas"
                active={mealFilter === "all"}
                onClick={() => setMealFilter("all")}
                color={store.primary_color}
              />
              <CategoryChip
                label="Almoço"
                active={mealFilter === "lunch"}
                onClick={() => setMealFilter("lunch")}
                color={store.primary_color}
              />
              <CategoryChip
                label="Janta"
                active={mealFilter === "dinner"}
                onClick={() => setMealFilter("dinner")}
                color={store.primary_color}
              />
            </>
          ) : null}
          {moduleFilter !== "all" ? (
            <CategoryChip
              label="Todos os módulos"
              active={false}
              onClick={() => setModuleFilter("all")}
              color={store.primary_color}
            />
          ) : null}
          {data.sports.nodes.length &&
          (moduleFilter === "all" || moduleFilter === "roupas_esportivas") ? (
            <>
              <CategoryChip
                label={stripEmoji(data.sports.settings?.name ?? "Esportes")}
                active={activeSportsNode === "all"}
                onClick={() => setActiveSportsNode("all")}
                color={data.sports.settings?.secondary_color ?? store.primary_color}
              />
              {data.sports.nodes
                .filter((node) => !node.parent_id)
                .map((node) => (
                  <CategoryChip
                    key={node.id}
                    label={stripEmoji(node.name)}
                    active={activeSportsNode === node.id}
                    onClick={() => setActiveSportsNode(node.id)}
                    color={
                      node.primary_color ??
                      data.sports.settings?.secondary_color ??
                      store.primary_color
                    }
                  />
                ))}
              {availableSportsNodes
                .filter((node) => node.parent_id)
                .map((node) => (
                  <CategoryChip
                    key={node.id}
                    label={stripEmoji(node.name)}
                    active={activeSportsNode === node.id}
                    onClick={() => setActiveSportsNode(node.id)}
                    color={
                      node.primary_color ??
                      data.sports.settings?.secondary_color ??
                      store.primary_color
                    }
                  />
                ))}
            </>
          ) : null}
          <CategoryChip
            label="Todos"
            active={activeCategory === "all"}
            onClick={() => setActiveCategory("all")}
            color={data.sports.settings?.primary_color ?? store.primary_color}
          />
          {data.products.some((p) => p.is_featured) ? (
            <CategoryChip
              label="Destaques"
              active={activeCategory === "featured"}
              onClick={() => setActiveCategory("featured")}
              color={data.sports.settings?.primary_color ?? store.primary_color}
            />
          ) : null}
          {data.products.some((p) =>
            p.module === "joias" ? p.jewelryIsNewRelease : p.sportsIsNewRelease,
          ) ? (
            <CategoryChip
              label="Lançamentos"
              active={activeCategory === "new-releases"}
              onClick={() => setActiveCategory("new-releases")}
              color={store.primary_color}
            />
          ) : null}
          {data.products.some(
            (product) => product.priceVisible && getStorefrontDiscount(product) !== null,
          ) ? (
            <CategoryChip
              label="Em oferta"
              active={onlyOffers}
              onClick={() => setOnlyOffers((current) => !current)}
              color={store.primary_color}
            />
          ) : null}
          {data.products.some((p) => p.sportsIsRetro) ? (
            <CategoryChip
              label="Retrô"
              active={activeCategory === "retro"}
              onClick={() => setActiveCategory("retro")}
              color={store.primary_color}
            />
          ) : null}
          {availableSportsTypes.map((type) => (
            <CategoryChip
              key={`type-${type}`}
              label={stripEmoji(type)}
              active={sportsTypeFilter === type}
              onClick={() => setSportsTypeFilter(type)}
              color={data.sports.settings?.primary_color ?? store.primary_color}
            />
          ))}
          {availableSportsTypes.length ? (
            <CategoryChip
              label="Todos os tipos"
              active={sportsTypeFilter === "all"}
              onClick={() => setSportsTypeFilter("all")}
              color={data.sports.settings?.primary_color ?? store.primary_color}
            />
          ) : null}
          {availableSportsAudiences.map((audience) => (
            <CategoryChip
              key={`audience-${audience}`}
              label={stripEmoji(audience)}
              active={sportsAudienceFilter === audience}
              onClick={() => setSportsAudienceFilter(audience)}
              color={data.sports.settings?.secondary_color ?? store.primary_color}
            />
          ))}
          {availableSportsAudiences.length ? (
            <CategoryChip
              label="Todos os públicos"
              active={sportsAudienceFilter === "all"}
              onClick={() => setSportsAudienceFilter("all")}
              color={data.sports.settings?.secondary_color ?? store.primary_color}
            />
          ) : null}
          {availableCollections.map((collection) => (
            <CategoryChip
              key={`collection-${collection.id}`}
              label={stripEmoji(collection.name)}
              active={collectionFilter === collection.name}
              onClick={() => setCollectionFilter(collection.name)}
              color={data.sports.settings?.secondary_color ?? store.primary_color}
            />
          ))}
          {availableCollections.length ? (
            <CategoryChip
              label="Todas as coleções"
              active={collectionFilter === "all"}
              onClick={() => setCollectionFilter("all")}
              color={data.sports.settings?.secondary_color ?? store.primary_color}
            />
          ) : null}
          {!isFashionStorefront
            ? categoryOptions
                .filter(
                  (category) =>
                    isTechnology ||
                    moduleFilter === "all" ||
                    !category.module ||
                    category.module === moduleFilter,
                )
                .map((c) => (
                  <CategoryChip
                    key={c.id}
                    label={stripEmoji(c.name)}
                    active={activeCategory === c.id}
                    onClick={() => {
                      setModuleFilter("all");
                      setActiveCategory(c.id);
                    }}
                    color={store.primary_color}
                  />
                ))
            : null}
        </div>
      </div>

      <main
        id="catalogo"
        className={cn(
          "mx-auto mt-5 px-4",
          storefrontWidth,
          isTechnology && !showTechnologyCatalog && !selected && "hidden",
        )}
      >
        {isTechnology && showTechnologyCatalog ? (
          <section className="mb-5 scroll-mt-24">
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Catálogo da loja
            </p>
            <h2 className="mt-1 text-2xl font-bold">Serviços e itens cadastrados</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Consulte os cadastros publicados, use as categorias ou refine sua busca.
            </p>
          </section>
        ) : null}
        {!selected && isFashionStorefront && hasFashionFilters ? (
          <section
            aria-labelledby="fashion-filters-title"
            className={cn(
              "mb-5 rounded-2xl border bg-card p-3 shadow-sm sm:p-4",
              isFashionPremium &&
                "fashion-filters mb-2 border-0 bg-transparent p-0 shadow-none sm:p-0",
            )}
          >
            <div
              className={cn(
                "flex items-center justify-between gap-3",
                !isFashionPremium && "mb-3",
                isFashionPremium && "justify-end",
              )}
            >
              <h2
                id="fashion-filters-title"
                className={cn("text-sm font-semibold", isFashionPremium && "sr-only")}
              >
                Filtrar produtos
              </h2>
              <div className="flex items-center gap-1">
                {hasActiveFashionFilters ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 px-2 text-xs"
                    onClick={() => {
                      setFashionSizeFilter("");
                      setFashionColorFilter("");
                      setFashionMinPrice("");
                      setFashionMaxPrice("");
                      setFashionAvailabilityFilter("all");
                    }}
                  >
                    Limpar
                  </Button>
                ) : null}
                {isFashionPremium ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1.5 rounded-full px-2 text-[11px]"
                    aria-expanded={fashionFiltersOpen}
                    aria-controls="fashion-filter-fields"
                    onClick={() => setFashionFiltersOpen((current) => !current)}
                  >
                    <SlidersHorizontal className="size-3.5" aria-hidden="true" />
                    {fashionFiltersOpen ? "Ocultar" : "Filtros"}
                    {hasActiveFashionFilters ? " · ativos" : ""}
                  </Button>
                ) : null}
              </div>
            </div>
            {(!isFashionPremium || fashionFiltersOpen) && (
              <div
                id="fashion-filter-fields"
                className={cn(
                  "grid grid-cols-2 gap-3",
                  isFashionPremium && "mt-2 gap-2 lg:grid-cols-4",
                )}
              >
                {fashionFilterOptions.sizes.length > 1 ? (
                  <div className="space-y-1.5">
                    <label htmlFor="fashion-size-filter" className="text-xs font-medium">
                      Tamanho
                    </label>
                    <select
                      id="fashion-size-filter"
                      value={fashionSizeFilter}
                      onChange={(event) => setFashionSizeFilter(event.target.value)}
                      className={cn(
                        "h-10 w-full rounded-md border border-input bg-background px-3 text-sm",
                        isFashionPremium && "h-9 px-2 text-xs",
                      )}
                    >
                      <option value="">Todos os tamanhos</option>
                      {fashionFilterOptions.sizes.map((size) => (
                        <option key={size} value={size}>
                          {size}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
                {fashionFilterOptions.colors.length > 1 ? (
                  <div className="space-y-1.5">
                    <label htmlFor="fashion-color-filter" className="text-xs font-medium">
                      Cor
                    </label>
                    <select
                      id="fashion-color-filter"
                      value={fashionColorFilter}
                      onChange={(event) => setFashionColorFilter(event.target.value)}
                      className={cn(
                        "h-10 w-full rounded-md border border-input bg-background px-3 text-sm",
                        isFashionPremium && "h-9 px-2 text-xs",
                      )}
                    >
                      <option value="">Todas as cores</option>
                      {fashionFilterOptions.colors.map((color) => (
                        <option key={color} value={color}>
                          {color}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
                {fashionFilterOptions.priceRange ? (
                  <fieldset className="col-span-2 space-y-1.5">
                    <legend className="text-xs font-medium">Faixa de preço</legend>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1 text-xs text-muted-foreground">
                        De
                        <Input
                          className={isFashionPremium ? "h-9" : undefined}
                          type="number"
                          min={fashionFilterOptions.priceRange.min}
                          max={fashionFilterOptions.priceRange.max}
                          step="0.01"
                          inputMode="decimal"
                          aria-label="Preço mínimo"
                          value={fashionMinPrice}
                          placeholder={String(fashionFilterOptions.priceRange.min)}
                          onChange={(event) => setFashionMinPrice(event.target.value)}
                        />
                      </label>
                      <label className="space-y-1 text-xs text-muted-foreground">
                        Até
                        <Input
                          className={isFashionPremium ? "h-9" : undefined}
                          type="number"
                          min={fashionFilterOptions.priceRange.min}
                          max={fashionFilterOptions.priceRange.max}
                          step="0.01"
                          inputMode="decimal"
                          aria-label="Preço máximo"
                          value={fashionMaxPrice}
                          placeholder={String(fashionFilterOptions.priceRange.max)}
                          onChange={(event) => setFashionMaxPrice(event.target.value)}
                        />
                      </label>
                    </div>
                  </fieldset>
                ) : null}
                {fashionFilterOptions.hasAvailabilityFilter ? (
                  <div className="space-y-1.5">
                    <label htmlFor="fashion-availability-filter" className="text-xs font-medium">
                      Disponibilidade
                    </label>
                    <select
                      id="fashion-availability-filter"
                      value={fashionAvailabilityFilter}
                      onChange={(event) =>
                        setFashionAvailabilityFilter(
                          event.target.value as "all" | "available" | "unavailable",
                        )
                      }
                      className={cn(
                        "h-10 w-full rounded-md border border-input bg-background px-3 text-sm",
                        isFashionPremium && "h-9 px-2 text-xs",
                      )}
                    >
                      <option value="all">Todas</option>
                      <option value="available">Em estoque</option>
                      <option value="unavailable">Esgotados ou indisponíveis</option>
                    </select>
                  </div>
                ) : null}
              </div>
            )}
          </section>
        ) : null}
        {selected ? (
          <ProductDetail
            product={selected}
            categoryName={stripEmoji(
              data.categories.find((category) => category.id === selected.category_id)?.name ?? "",
            )}
            color={data.sports.settings?.primary_color ?? store.primary_color}
            isPremium={isPremium}
            onBack={closeSelectedProduct}
            onOrder={() => setOrderProduct(selected)}
            onQuote={openQuote}
            onOpenGallery={openGallery}
            onAdd={(item, quantity) => {
              cart.add(item, quantity);
              void track({
                data: { storeId: store.id, type: "add_to_cart", productId: item.productId },
              });
              toast.success("Adicionado ao carrinho!");
              closeSelectedProduct();
            }}
          />
        ) : visibleProducts.length === 0 ? (
          <div className="surface space-y-3 p-8 text-center">
            <div className="text-sm font-semibold">
              {search.trim()
                ? isTechnology
                  ? "Não encontramos serviços ou itens para essa busca."
                  : "Não encontramos resultados para sua busca."
                : hasActiveFashionFilters
                  ? "Nenhum produto corresponde aos filtros selecionados."
                  : "Nenhum produto ou serviço disponível no momento."}
            </div>
            <p className="text-sm text-muted-foreground">
              {search.trim()
                ? "Tente outro termo ou ajuste os filtros para ver mais itens."
                : hasActiveFashionFilters
                  ? "Ajuste os critérios ou limpe os filtros para ver outros produtos."
                  : "Volte em breve para conferir as novidades desta loja."}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {search.trim() ? (
                <Button type="button" variant="outline" size="sm" onClick={() => setSearch("")}>
                  Limpar busca
                </Button>
              ) : null}
              {isFashionStorefront && hasActiveFashionFilters ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setFashionSizeFilter("");
                    setFashionColorFilter("");
                    setFashionMinPrice("");
                    setFashionMaxPrice("");
                    setFashionAvailabilityFilter("all");
                  }}
                >
                  Limpar filtros
                </Button>
              ) : null}
            </div>
          </div>
        ) : (
          <div
            className={cn(
              "grid gap-3 sm:grid-cols-2",
              isTechnology && "lg:grid-cols-3",
              isFashionStorefront && "grid-cols-2 gap-1 sm:grid-cols-3 sm:gap-2 xl:grid-cols-4",
            )}
          >
            {visibleProducts.map((product) => {
              const status = statusOf(product);
              const discount = product.priceVisible ? getStorefrontDiscount(product) : null;
              const cardImages = product.images.length
                ? product.images
                : product.image
                  ? [product.image]
                  : [];
              const cardImageIndex = Math.min(
                cardImageIndexes[product.id] ?? 0,
                Math.max(cardImages.length - 1, 0),
              );
              const cardImage = cardImages[cardImageIndex] ?? product.image;
              return (
                <article
                  key={product.id}
                  className={cn(
                    "surface group flex gap-3 p-3 transition hover:-translate-y-0.5 hover:border-[var(--store-accent)]/50 sm:p-4",
                    isFashionStorefront && "flex-col gap-0 overflow-hidden p-0 sm:p-0",
                    isFashionPremium && "fashion-product-card",
                  )}
                >
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={`Ver fotos de ${stripEmoji(product.name)}`}
                    className={cn(
                      "group/photo relative shrink-0 overflow-hidden bg-muted",
                      isFashionStorefront
                        ? "fashion-product-card__media aspect-[2/3] w-full rounded-none"
                        : "size-24 rounded-xl sm:size-28",
                    )}
                    onClick={() => openSelectedProduct(product)}
                    onMouseEnter={() => {
                      if (isFashionPremium && cardImages.length > 1) {
                        setCardImageIndexes((current) => ({
                          ...current,
                          [product.id]: (cardImageIndex + 1) % cardImages.length,
                        }));
                      }
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        openSelectedProduct(product);
                      }
                    }}
                  >
                    {cardImage ? (
                      <img
                        key={cardImage}
                        src={cardImage}
                        alt={stripEmoji(product.name)}
                        loading="lazy"
                        className="size-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex size-full items-center justify-center text-muted-foreground">
                        <ShoppingBag className="size-6" />
                      </div>
                    )}
                    {discount ? (
                      <StorefrontOfferBadge
                        discount={discount}
                        className="pointer-events-none absolute left-2 top-2 z-10"
                      />
                    ) : null}
                    {isFashionPremium && cardImages.length > 1 ? (
                      <>
                        <button
                          type="button"
                          aria-label={`Foto anterior de ${stripEmoji(product.name)}`}
                          className="absolute left-2 top-1/2 z-10 flex size-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/20 text-white opacity-0 shadow-sm backdrop-blur-sm transition hover:bg-black/40 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white group-hover/photo:opacity-100"
                          onClick={(event) => {
                            event.stopPropagation();
                            setCardImageIndexes((current) => ({
                              ...current,
                              [product.id]:
                                (cardImageIndex - 1 + cardImages.length) % cardImages.length,
                            }));
                          }}
                        >
                          <ChevronLeft className="size-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Próxima foto de ${stripEmoji(product.name)}`}
                          className="absolute right-2 top-1/2 z-10 flex size-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/20 text-white opacity-0 shadow-sm backdrop-blur-sm transition hover:bg-black/40 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white group-hover/photo:opacity-100"
                          onClick={(event) => {
                            event.stopPropagation();
                            setCardImageIndexes((current) => ({
                              ...current,
                              [product.id]: (cardImageIndex + 1) % cardImages.length,
                            }));
                          }}
                        >
                          <ChevronRight className="size-4" aria-hidden="true" />
                        </button>
                      </>
                    ) : null}
                    {product.images.length > 1 ? (
                      <span className="absolute bottom-1 right-1 rounded bg-background/90 px-1 text-[10px] font-semibold">
                        {product.images.length} fotos
                      </span>
                    ) : null}
                  </div>
                  <div
                    className={cn(
                      "flex min-w-0 flex-1 flex-col",
                      isFashionStorefront && "p-3 sm:p-4",
                      isFashionPremium && "fashion-product-card__body",
                    )}
                  >
                    <h2 className="font-semibold leading-tight sm:text-lg">
                      {stripEmoji(product.name)}
                    </h2>
                    {product.brand || product.model || product.collection ? (
                      <p className="text-[11px] text-muted-foreground">
                        {stripEmoji(
                          [product.brand, product.model, product.collection]
                            .filter(Boolean)
                            .join(" · "),
                        )}
                      </p>
                    ) : null}
                    <ExpandableProductDescription
                      description={stripEmoji(String(product.description ?? ""))}
                      expanded={Boolean(expandedDescriptions[product.id])}
                      premium={isFashionPremium}
                      onToggle={() =>
                        setExpandedDescriptions((current) => ({
                          ...current,
                          [product.id]: !current[product.id],
                        }))
                      }
                    />
                    <div
                      className={cn(
                        "mt-3 flex flex-wrap items-center gap-2",
                        isFashionPremium && "fashion-product-card__meta",
                      )}
                    >
                      {isPremium && !product.priceVisible ? (
                        <span className="text-sm font-semibold text-muted-foreground">
                          Consulte o preço
                        </span>
                      ) : (product.sportsOfferActive && product.sportsOfferPrice !== null) ||
                        (isJewelryOfferCurrent(
                          product.jewelryOfferActive,
                          product.jewelryOfferExpiresAt,
                        ) &&
                          product.jewelryOfferPrice !== null) ? (
                        <>
                          <span className="text-xs text-muted-foreground line-through">
                            {brl(
                              product.module === "joias"
                                ? (product.jewelryOriginalPrice ?? product.price)
                                : (product.sportsOriginalPrice ?? product.price),
                            )}
                          </span>
                          <span
                            className="text-base font-bold"
                            style={{
                              color: store.theme_palette?.["prices"] ?? store.primary_color,
                            }}
                          >
                            {storefrontPrice(
                              product.module === "joias"
                                ? (product.jewelryOfferPrice ?? product.price)
                                : (product.sportsOfferPrice ?? product.price),
                              product.showPriceFrom,
                            )}
                          </span>
                        </>
                      ) : product.originalPrice !== null &&
                        product.originalPrice > product.price ? (
                        <>
                          <span className="text-xs text-muted-foreground line-through">
                            {brl(product.originalPrice)}
                          </span>
                          <span
                            className="text-base font-bold"
                            style={{
                              color: store.theme_palette?.["prices"] ?? store.primary_color,
                            }}
                          >
                            {storefrontPrice(product.price, product.showPriceFrom)}
                          </span>
                        </>
                      ) : (
                        <span
                          className="text-base font-bold"
                          style={{ color: store.theme_palette?.["prices"] ?? store.primary_color }}
                        >
                          {storefrontPrice(product.price, product.showPriceFrom)}
                        </span>
                      )}
                      {!(isPremium && !product.priceVisible) ? (
                        <InstallmentHint
                          className="w-full text-xs text-muted-foreground"
                          price={effectivePrice(product)}
                          max={product.maxInstallments}
                        />
                      ) : null}
                      {(
                        product.module === "joias"
                          ? product.jewelryIsNewRelease
                          : product.sportsIsNewRelease
                      ) ? (
                        <Badge variant="secondary">Lançamento</Badge>
                      ) : null}
                      {status === "last" ? <Badge variant="secondary">Última unidade</Badge> : null}
                      {status === "ok" && product.track_stock ? (
                        <Badge variant="secondary">{stockOf(product)} unidades disponíveis</Badge>
                      ) : null}
                      {status === "sold_out_with_order" ? (
                        <Badge
                          variant="outline"
                          className="border-destructive/30 bg-destructive/10 text-destructive"
                        >
                          Esgotado
                        </Badge>
                      ) : null}
                      {status === "sold_out_with_order" ? (
                        <Badge variant="secondary">Disponível para encomenda</Badge>
                      ) : null}
                      {status === "sold_out" || status === "unavailable" ? (
                        <Badge
                          variant="outline"
                          className="border-destructive/30 bg-destructive/10 text-destructive"
                        >
                          Esgotado
                        </Badge>
                      ) : null}
                    </div>

                    <div className="mt-auto pt-2">
                      {product.has_variants ? (
                        <div className="space-y-2">
                          {!isPremium || product.purchaseEnabled ? (
                            <Button
                              size="sm"
                              className={cn("w-full", isFashionPremium && "rounded-full")}
                              style={{ backgroundColor: store.primary_color }}
                              disabled={
                                status === "sold_out" ||
                                status === "sold_out_with_order" ||
                                status === "unavailable"
                              }
                              onClick={() => openSelectedProduct(product)}
                            >
                              Escolher opções
                            </Button>
                          ) : null}
                          {isPremium && product.quoteEnabled ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className={cn("w-full", isFashionPremium && "rounded-full")}
                              onClick={() => openSelectedProduct(product)}
                            >
                              <MessageCircle className="mr-1 size-4" />{" "}
                              {isTechnology ? "Fazer orçamento pelo WhatsApp" : "Fazer orçamento"}
                            </Button>
                          ) : null}
                          {product.orderEnabled ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className={cn("w-full", isFashionPremium && "rounded-full")}
                              onClick={() => setOrderProduct(product)}
                            >
                              <PackageOpen className="mr-1 size-4" /> Encomendar
                            </Button>
                          ) : null}
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {!isPremium || product.quantityEnabled ? (
                            <>
                              <label className="sr-only" htmlFor={`quantity-${product.id}`}>
                                Quantidade de {stripEmoji(product.name)}
                              </label>
                              <select
                                id={`quantity-${product.id}`}
                                aria-label={`Quantidade de ${stripEmoji(product.name)}`}
                                value={productQuantities[product.id] ?? 1}
                                onChange={(event) =>
                                  setProductQuantities((current) => ({
                                    ...current,
                                    [product.id]: Number(event.target.value),
                                  }))
                                }
                                className="h-9 w-20 rounded-md border border-input bg-background px-2 text-sm font-medium"
                                disabled={
                                  status === "sold_out" ||
                                  status === "sold_out_with_order" ||
                                  status === "unavailable"
                                }
                              >
                                {Array.from(
                                  {
                                    length: product.track_stock
                                      ? Math.min(stockOf(product), 20)
                                      : 20,
                                  },
                                  (_, index) => index + 1,
                                ).map((quantity) => (
                                  <option key={quantity} value={quantity}>
                                    {quantity}x
                                  </option>
                                ))}
                              </select>
                            </>
                          ) : null}
                          {!isPremium || product.purchaseEnabled ? (
                            <Button
                              size="sm"
                              className="min-w-0 flex-1"
                              style={{ backgroundColor: store.primary_color }}
                              disabled={
                                status === "sold_out" ||
                                status === "sold_out_with_order" ||
                                status === "unavailable"
                              }
                              onClick={() => addSimple(product, productQuantities[product.id] ?? 1)}
                            >
                              Comprar
                            </Button>
                          ) : null}
                          {isPremium && product.quoteEnabled ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="min-w-0 flex-1"
                              onClick={() => openQuote(product, {})}
                            >
                              <MessageCircle className="mr-1 size-4" />{" "}
                              {isTechnology ? "Orçamento pelo WhatsApp" : "Orçamento"}
                            </Button>
                          ) : null}
                          {product.orderEnabled ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="min-w-0 flex-1"
                              onClick={() => setOrderProduct(product)}
                            >
                              <PackageOpen className="mr-1 size-4" /> Encomendar
                            </Button>
                          ) : null}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        <div
          className={cn(
            "mx-auto mt-8 flex max-w-sm flex-col items-center gap-2 rounded-2xl border border-border bg-card/60 p-3 text-center shadow-sm",
            isTechnology && "hidden",
          )}
        >
          <p className="text-xs font-medium text-muted-foreground">
            Quer ter uma lojinha online como esta?
          </p>
          <div className="flex w-full gap-2">
            <Button
              asChild
              variant="secondary"
              size="sm"
              className="h-8 flex-1 gap-1.5 rounded-full text-xs"
            >
              <a
                href="https://vitrini-br.lovable.app"
                target="_blank"
                rel="noopener"
                aria-label="Conheça o Vitrini"
              >
                <ExternalLink className="size-3.5" /> Conheça o Vitrini
              </a>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 flex-1 gap-1.5 rounded-full text-xs"
              onClick={async () => {
                const url = "https://vitrini-br.lovable.app";
                const text =
                  "Conhece alguém que tem lojinha ou vende algo e ainda não está automatizada? Indique o Vitrini:";
                try {
                  if (navigator.share) {
                    await navigator.share({ title: "Vitrini", text, url });
                  } else {
                    await navigator.clipboard.writeText(`${text} ${url}`);
                    toast.success("Link copiado! Cole no WhatsApp ou rede social.");
                  }
                } catch {
                  // Usuário cancelou ou share falhou silenciosamente.
                }
              }}
            >
              <Share2 className="size-3.5" /> Compartilhar
            </Button>
          </div>
        </div>

        <p
          className={cn("mt-6 text-center text-xs text-muted-foreground", isTechnology && "hidden")}
        >
          Pagamento realizado diretamente para o vendedor via Pix.
        </p>
      </main>

      {isFashionPremium ? (
        <footer className="fashion-storefront-footer mt-16">
          <div
            className={cn(
              "mx-auto grid gap-8 px-4 py-10 sm:grid-cols-[1.4fr_1fr_1fr] sm:px-6",
              storefrontWidth,
            )}
          >
            <div>
              <p className="text-lg font-semibold">{stripEmoji(store.name)}</p>
              <p className="mt-2 max-w-sm text-sm leading-6 opacity-75">
                Uma seleção especial para vestir seus dias com personalidade e cuidado.
              </p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] opacity-70">
                Atendimento
              </p>
              <a
                className="mt-3 inline-flex items-center gap-2 text-sm font-semibold hover:underline"
                href={whatsappLink(
                  store.whatsapp,
                  `Olá, ${stripEmoji(store.seller_name || store.name)}!`,
                )}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle className="size-4" /> Falar pelo WhatsApp
              </a>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] opacity-70">Navegação</p>
              <div className="mt-3 flex flex-col items-start gap-2 text-sm font-semibold">
                <a href="#inicio" className="hover:underline">
                  Início
                </a>
                <a href="#categorias" className="hover:underline">
                  Coleções
                </a>
                <a href="#catalogo" className="hover:underline">
                  Catálogo
                </a>
              </div>
            </div>
            <div
              id="contato"
              className="fashion-trust-strip grid grid-cols-1 gap-2 px-4 pb-8 sm:grid-cols-3 sm:px-6"
            >
              <div>
                <ShieldCheck className="size-4" aria-hidden="true" />
                <span>Compra segura pelo WhatsApp</span>
              </div>
              <div>
                <Truck className="size-4" aria-hidden="true" />
                <span>{data.deliveryAvailable ? "Entrega e retirada" : "Retirada na loja"}</span>
              </div>
              <div>
                <Heart className="size-4" aria-hidden="true" />
                <span>Atendimento próximo e personalizado</span>
              </div>
            </div>
          </div>
          <div className="border-t border-current/10 px-4 py-4 text-center text-xs opacity-60">
            Pagamento realizado diretamente para o vendedor via Pix · Vitrini
          </div>
        </footer>
      ) : null}

      {isTechnology ? (
        <TechnologyStorefrontBottom
          store={store}
          hasCart={cart.count > 0}
          digitalProducts={data.digitalProducts}
        />
      ) : null}

      {isPremium ? (
        <PremiumCustomerAccount store={store} open={accountOpen} onOpenChange={setAccountOpen} />
      ) : null}

      {isFashionPremium && store.whatsapp ? (
        <a
          href={whatsappLink(
            store.whatsapp,
            `Olá, ${stripEmoji(store.seller_name || store.name)}!`,
          )}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Falar com a loja pelo WhatsApp"
          title="Falar pelo WhatsApp"
          className={cn(
            "fixed right-4 z-40 flex size-14 items-center justify-center rounded-full bg-white p-1 shadow-[0_8px_24px_rgb(37_211_102_/_35%)] ring-2 ring-white transition hover:scale-105 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#25D366]/40",
            cart.count > 0 ? "bottom-30" : "bottom-9",
          )}
        >
          <WhatsAppIcon className="size-full" />
        </a>
      ) : null}

      {cart.count > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 p-3 backdrop-blur">
          <div className="mx-auto flex max-w-3xl items-center gap-3">
            <Button
              size="lg"
              className="h-12 flex-1"
              style={{ backgroundColor: store.primary_color }}
              onClick={() => {
                setCartOpen(true);
                void track({ data: { storeId: store.id, type: "checkout_started" } });
              }}
            >
              Ver carrinho
            </Button>
            <div className="flex-1 text-right text-sm">
              <p className="text-muted-foreground">
                {cart.count} {cart.count === 1 ? "item" : "itens"}
              </p>
              <p className="text-xl font-bold">{brl(cart.total)}</p>
            </div>
          </div>
        </div>
      ) : null}

      <EncomendaDialog product={orderProduct} onClose={() => setOrderProduct(null)} />
      <Dialog
        open={Boolean(gallery)}
        onOpenChange={(open) => {
          if (!open) {
            setGallery(null);
            setGalleryIndex(0);
            resetGalleryView();
          }
        }}
      >
        <DialogContent className="max-h-[94dvh] max-w-5xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{gallery?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {gallery ? (
              <>
                <div
                  ref={galleryViewportRef}
                  role="region"
                  aria-label="Visualização da imagem do produto"
                  className="relative flex min-h-[45dvh] items-center justify-center overflow-hidden rounded-xl bg-black/90 p-2 sm:min-h-[60dvh]"
                >
                  <img
                    ref={galleryImageRef}
                    src={gallery.images[galleryIndex]}
                    alt={`${gallery.name} — foto ${galleryIndex + 1}`}
                    draggable={false}
                    className={cn(
                      "max-h-[58dvh] max-w-full touch-none select-none object-contain",
                      galleryDragging
                        ? "cursor-grabbing"
                        : galleryZoom > 1
                          ? "cursor-grab"
                          : "cursor-zoom-in",
                    )}
                    style={{
                      transform: `translate3d(${galleryPan.x}px, ${galleryPan.y}px, 0) scale(${galleryZoom})`,
                      transformOrigin: "center",
                      transition: galleryDragging ? "none" : "transform 120ms ease-out",
                    }}
                    onWheel={(event) => {
                      event.preventDefault();
                      const currentZoom = galleryZoomRef.current;
                      zoomGalleryAt(
                        event.deltaY < 0 ? currentZoom * 1.2 : currentZoom / 1.2,
                        event.clientX,
                        event.clientY,
                      );
                    }}
                    onPointerDown={(event) => {
                      if (galleryZoomRef.current <= 1 || event.button !== 0) return;
                      event.preventDefault();
                      galleryDragRef.current = {
                        pointerId: event.pointerId,
                        startX: event.clientX,
                        startY: event.clientY,
                        startPanX: galleryPanRef.current.x,
                        startPanY: galleryPanRef.current.y,
                      };
                      event.currentTarget.setPointerCapture(event.pointerId);
                      setGalleryDragging(true);
                    }}
                    onPointerMove={(event) => {
                      const drag = galleryDragRef.current;
                      if (!drag || drag.pointerId !== event.pointerId) return;
                      const pan = clampGalleryPan(
                        drag.startPanX + event.clientX - drag.startX,
                        drag.startPanY + event.clientY - drag.startY,
                        galleryZoomRef.current,
                      );
                      galleryPanRef.current = pan;
                      setGalleryPan(pan);
                    }}
                    onPointerUp={() => {
                      galleryDragRef.current = null;
                      setGalleryDragging(false);
                    }}
                    onPointerCancel={() => {
                      galleryDragRef.current = null;
                      setGalleryDragging(false);
                    }}
                    onLostPointerCapture={() => {
                      galleryDragRef.current = null;
                      setGalleryDragging(false);
                    }}
                  />
                  <div className="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-full bg-black/70 p-1 shadow-lg">
                    <Button
                      type="button"
                      size="icon"
                      variant="secondary"
                      className="size-8 rounded-full"
                      aria-label="Diminuir zoom"
                      title="Diminuir zoom"
                      disabled={galleryZoom <= 1}
                      onClick={() => zoomGalleryAt(galleryZoomRef.current / 1.2)}
                    >
                      <Minus className="size-4" />
                    </Button>
                    <button
                      type="button"
                      className="rounded px-1.5 text-xs font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-white"
                      aria-label="Redefinir zoom da imagem"
                      title="Redefinir zoom"
                      onClick={resetGalleryView}
                    >
                      {Math.round(galleryZoom * 100)}%
                    </button>
                    <Button
                      type="button"
                      size="icon"
                      variant="secondary"
                      className="size-8 rounded-full"
                      aria-label="Ampliar imagem"
                      title="Ampliar imagem"
                      disabled={galleryZoom >= 4}
                      onClick={() => zoomGalleryAt(galleryZoomRef.current * 1.2)}
                    >
                      <Plus className="size-4" />
                    </Button>
                  </div>
                  {gallery.images.length > 1 ? (
                    <>
                      <Button
                        type="button"
                        size="icon"
                        variant="secondary"
                        className="absolute left-3 top-1/2 size-10 -translate-y-1/2 rounded-full shadow-lg"
                        aria-label="Foto anterior"
                        onClick={() => {
                          resetGalleryView();
                          setGalleryIndex(
                            (current) =>
                              (current - 1 + gallery.images.length) % gallery.images.length,
                          );
                        }}
                      >
                        <ChevronLeft className="size-5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="secondary"
                        className="absolute right-3 top-1/2 size-10 -translate-y-1/2 rounded-full shadow-lg"
                        aria-label="Próxima foto"
                        onClick={() => {
                          resetGalleryView();
                          setGalleryIndex((current) => (current + 1) % gallery.images.length);
                        }}
                      >
                        <ChevronRight className="size-5" />
                      </Button>
                      <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-xs font-medium text-white">
                        {galleryIndex + 1} / {gallery.images.length}
                      </span>
                    </>
                  ) : null}
                </div>
                <p className="text-center text-xs text-muted-foreground">
                  Use a roda do mouse ou os controles para ampliar; depois, arraste para explorar.
                </p>
                {gallery.images.length > 1 ? (
                  <div
                    className="flex gap-2 overflow-x-auto pb-1"
                    aria-label="Miniaturas das fotos"
                  >
                    {gallery.images.map((url, index) => (
                      <button
                        key={url}
                        type="button"
                        aria-label={`Abrir foto ${index + 1}`}
                        aria-current={galleryIndex === index}
                        onClick={() => {
                          resetGalleryView();
                          setGalleryIndex(index);
                        }}
                        className={cn(
                          "size-20 shrink-0 overflow-hidden rounded-lg border-2 transition sm:size-24",
                          galleryIndex === index
                            ? "border-[var(--store-accent)]"
                            : "border-transparent opacity-70 hover:opacity-100",
                        )}
                      >
                        <img src={url} alt="" className="size-full object-cover" loading="lazy" />
                      </button>
                    ))}
                  </div>
                ) : null}
              </>
            ) : null}
            {gallery?.description ? (
              <p className="text-sm text-muted-foreground">{gallery.description}</p>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <Sheet
        open={cartOpen}
        onOpenChange={(open) => {
          setCartOpen(open);
          if (!open) setStep("cart");
        }}
      >
        <SheetContent side="bottom" className="max-h-[92dvh] overflow-y-auto rounded-t-2xl">
          <SheetHeader>
            <SheetTitle>{step === "cart" ? "Seu carrinho" : "Confira seu pedido"}</SheetTitle>
          </SheetHeader>

          <div className="space-y-3 px-4">
            {cart.items.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Seu carrinho está vazio.
              </p>
            ) : (
              cart.items.map((item) => (
                <div key={item.key} className="flex items-center gap-3 rounded-lg border p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{stripEmoji(item.name)}</p>
                    {item.variantLabel ? (
                      <p className="text-xs text-muted-foreground">
                        {stripEmoji(item.variantLabel)}
                      </p>
                    ) : null}
                    <p className="text-xs text-muted-foreground">
                      {brl(item.unitPrice)} · subtotal {brl(item.unitPrice * item.quantity)}
                    </p>
                  </div>
                  {step === "cart" ? (
                    <div className="flex items-center gap-1">
                      <Button
                        size="icon"
                        variant="outline"
                        className="size-8"
                        aria-label={`Diminuir quantidade de ${stripEmoji(item.name)}`}
                        onClick={() => cart.setQuantity(item.key, item.quantity - 1)}
                      >
                        <Minus className="size-3.5" />
                      </Button>
                      <span className="w-6 text-center text-sm font-semibold">{item.quantity}</span>
                      <Button
                        size="icon"
                        variant="outline"
                        className="size-8"
                        aria-label={`Aumentar quantidade de ${stripEmoji(item.name)}`}
                        disabled={item.maxQuantity != null && item.quantity >= item.maxQuantity}
                        onClick={() => cart.setQuantity(item.key, item.quantity + 1)}
                      >
                        <Plus className="size-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-8 text-destructive"
                        aria-label={`Remover ${stripEmoji(item.name)} do carrinho`}
                        onClick={() => cart.remove(item.key)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <span className="text-sm font-semibold">
                      {item.quantity}x {brl(item.unitPrice * item.quantity)}
                    </span>
                  )}
                </div>
              ))
            )}

            {step === "checkout" && cart.items.length > 0 && isPremiumStorefront ? (
              <div className="space-y-3 rounded-xl border bg-card p-4">
                <div>
                  <Label htmlFor="checkout-coupon-code">Cupom de desconto</Label>
                  <p className="text-xs text-muted-foreground">
                    O desconto segue o escopo do cupom e não reduz o valor do frete.
                  </p>
                </div>
                {appliedCoupon ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-primary/5 p-3">
                    <div>
                      <p className="font-semibold">{appliedCoupon.code} aplicado</p>
                      <p className="text-xs text-muted-foreground">
                        {`${appliedCoupon.discountPercent}% ${
                          appliedCoupon.appliesToAllProducts
                            ? "em toda a loja, com exceções"
                            : "nos produtos habilitados"
                        } · economia de ${brl(couponDiscount)}`}
                      </p>
                    </div>
                    <Button type="button" variant="outline" size="sm" onClick={removeCoupon}>
                      Remover cupom
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      id="checkout-coupon-code"
                      value={couponInput}
                      maxLength={40}
                      autoComplete="off"
                      placeholder="Digite seu cupom"
                      disabled={applyingCoupon}
                      onChange={(event) => setCouponInput(event.target.value)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={applyingCoupon || !couponInput.trim()}
                      onClick={() => void applyCoupon()}
                    >
                      {applyingCoupon ? "Validando..." : "Aplicar"}
                    </Button>
                  </div>
                )}
                <p className="text-xs text-muted-foreground">
                  Se já calculou o frete, aplique ou remova o cupom antes de cotá-lo novamente.
                </p>
              </div>
            ) : null}

            {cart.items.length > 0 ? (
              <div className="space-y-2 border-t pt-3">
                {step === "checkout" ? (
                  <div className="space-y-1.5 text-sm">
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span>Subtotal dos produtos</span>
                      <span>{brl(cart.total)}</span>
                    </div>
                    {couponDiscount > 0 ? (
                      <div className="flex items-center justify-between font-medium text-emerald-700 dark:text-emerald-400">
                        <span>
                          Desconto {appliedCoupon ? `(${appliedCoupon.code})` : "do cupom"}
                        </span>
                        <span>-{brl(couponDiscount)}</span>
                      </div>
                    ) : null}
                    {deliveryQuoteRequired ? (
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span>Frete</span>
                        <span>
                          {currentQuote?.allowed
                            ? brl(shippingFee)
                            : currentQuote
                              ? "Indisponível"
                              : "A calcular"}
                        </span>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">TOTAL</span>
                  <span className="text-xl font-bold">
                    {brl(step === "checkout" ? checkoutTotal : cart.total)}
                  </span>
                </div>
              </div>
            ) : null}

            {step === "checkout" && cart.items.length > 0 ? (
              <div className="space-y-4 pt-2">
                {hasPizzaItems ? (
                  <div className="space-y-3 border-b pb-4">
                    <p className="text-sm font-semibold">Entrega ou retirada</p>
                    {data.pizzeria?.deliveryAvailable ? (
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          variant={fulfillment === "delivery" ? "default" : "outline"}
                          onClick={() => setFulfillment("delivery")}
                        >
                          Entrega
                        </Button>
                        <Button
                          variant={fulfillment === "pickup" ? "default" : "outline"}
                          onClick={() => setFulfillment("pickup")}
                        >
                          Retirada
                        </Button>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">Retirada na pizzaria</p>
                    )}
                    {pizzaDelivery ? (
                      <p className="text-sm">
                        {currentQuote?.allowed
                          ? `Frete: ${brl(shippingFee)}`
                          : "Informe o CEP e verifique a disponibilidade para calcular o frete."}
                      </p>
                    ) : null}
                  </div>
                ) : null}
                {isFashionStorefront ? (
                  <div className="space-y-3 border-b pb-4">
                    <p className="text-sm font-semibold">Entrega ou retirada</p>
                    {canOfferFashionDelivery ? (
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          variant={fulfillment === "delivery" ? "default" : "outline"}
                          onClick={() => setFulfillment("delivery")}
                        >
                          Entrega
                        </Button>
                        <Button
                          variant={fulfillment === "pickup" ? "default" : "outline"}
                          onClick={() => setFulfillment("pickup")}
                        >
                          Retirada
                        </Button>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        {!data.deliveryAvailable
                          ? "Entrega não habilitada pela loja; pedido disponível para retirada."
                          : "Um ou mais itens não aceitam entrega; este pedido deve ser retirado na loja."}
                      </p>
                    )}
                    {fashionDelivery ? (
                      <p className="text-sm">
                        {currentQuote?.allowed
                          ? `Frete: ${brl(shippingFee)}`
                          : "Informe o CEP e verifique a disponibilidade para calcular o frete."}
                      </p>
                    ) : null}
                  </div>
                ) : null}
                {isPremiumStorefront && !isPizzeriaStorefront && !isFashionStorefront ? (
                  <div className="space-y-3 border-b pb-4">
                    <p className="text-sm font-semibold">Entrega ou retirada</p>
                    {canOfferManualPremiumDelivery ? (
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          variant={fulfillment === "delivery" ? "default" : "outline"}
                          onClick={() => setFulfillment("delivery")}
                        >
                          Entrega
                        </Button>
                        <Button
                          variant={fulfillment === "pickup" ? "default" : "outline"}
                          onClick={() => setFulfillment("pickup")}
                        >
                          Retirada
                        </Button>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        Um ou mais itens não aceitam entrega; este pedido deve ser retirado na loja.
                      </p>
                    )}
                    {manualPremiumDelivery ? (
                      <p className="text-sm text-muted-foreground">
                        O endereço será enviado à loja. O frete e as condições de entrega serão
                        combinados depois; nenhum valor de frete será acrescentado ao total.
                      </p>
                    ) : null}
                  </div>
                ) : null}
                {plans.length > 0 ? (
                  <div className="rounded-xl border bg-card p-4">
                    <p className="text-sm font-semibold">Como você quer pagar?</p>
                    <div className="mt-3 space-y-2">
                      <button
                        type="button"
                        aria-pressed={installments === 1}
                        onClick={() => {
                          setInstallments(1);
                          setPaymentMode("pix");
                        }}
                        className={`w-full rounded-lg border p-3 text-left text-sm transition ${
                          installments === 1 ? "border-foreground" : "border-border"
                        }`}
                      >
                        <span className="font-medium">Pix à vista</span>
                        <span className="block text-xs text-muted-foreground">
                          {brl(checkoutTotal)}
                        </span>
                      </button>
                      {plans.map((plan) => (
                        <button
                          key={plan.count}
                          type="button"
                          aria-pressed={installments === plan.count}
                          onClick={() => {
                            setInstallments(plan.count);
                            setPaymentMode("pix");
                          }}
                          className={`w-full rounded-lg border p-3 text-left text-sm transition ${
                            installments === plan.count ? "border-foreground" : "border-border"
                          }`}
                        >
                          <span className="font-medium">{plan.label}</span>
                          <span className="block text-xs text-muted-foreground">
                            Total {brl(checkoutTotal)} · sem juros
                          </span>
                        </button>
                      ))}
                    </div>
                    {installments > 1 ? (
                      <p className="mt-3 rounded-lg bg-muted p-3 text-xs text-muted-foreground">
                        Parcelamento combinado diretamente com o vendedor. Não é parcelamento
                        bancário nem cartão de crédito: você paga cada parcela por Pix nas datas
                        combinadas e recebe lembretes pelo WhatsApp.
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {cardPaymentAvailable ? (
                  <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
                    <p className="text-sm font-semibold">Pagamento seguro com cartão</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Você será redirecionado ao Checkout Pro do Mercado Pago. Os dados do cartão
                      não passam pelo Vitrini.
                    </p>
                    <Button
                      type="button"
                      variant={paymentMode === "card" ? "default" : "outline"}
                      className="mt-3 h-11 w-full"
                      onClick={() => {
                        setPaymentMode("card");
                        setInstallments(1);
                      }}
                    >
                      <CreditCard className="mr-2 size-4" />
                      {paymentMode === "card" ? "Cartão selecionado" : "Pagar com cartão"}
                    </Button>
                  </div>
                ) : null}

                <div className="rounded-xl border bg-card p-4">
                  <p className="text-sm font-semibold">
                    {installments > 1 ? "Pix das parcelas" : "Pagamento via Pix"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{pixTypeLabel} do vendedor</p>
                  <p className="mt-1 font-mono text-sm break-all">
                    {store.pix_key || "Chave Pix não cadastrada"}
                  </p>
                  <Button
                    variant="outline"
                    className="mt-3 h-11 w-full"
                    disabled={!store.pix_key}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(store.pix_key);
                        toast.success("Chave Pix copiada!");
                      } catch {
                        toast.error("Não foi possível copiar a chave Pix neste navegador.");
                      }
                    }}
                  >
                    <Copy className="mr-2 size-4" /> Copiar chave Pix
                  </Button>
                  {paymentMode === "pix" && installments === 1 ? (
                    <label className="mt-3 flex items-start gap-2 text-sm">
                      <Checkbox
                        checked={paid}
                        onCheckedChange={(value) => setPaid(value === true)}
                        className="mt-0.5"
                      />
                      <span>Já fiz o pagamento</span>
                    </label>
                  ) : (
                    <p className="mt-3 text-xs text-muted-foreground">
                      A primeira parcela vence hoje e as demais a cada 30 dias.
                    </p>
                  )}
                  <p className="mt-2 text-xs text-muted-foreground">
                    O pagamento é feito diretamente para o vendedor. O Vitrini não recebe nem guarda
                    esse valor.
                  </p>

                  <div className="mt-4 border-t pt-3">
                    <p className="text-sm font-semibold">Comprovante de pagamento</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {paid
                        ? "Anexe o comprovante (PDF, JPG, PNG ou WEBP) para enviar o pedido."
                        : "Se já pagou, marque a opção acima e anexe o comprovante."}
                    </p>
                    <Label htmlFor="receipt" className="sr-only">
                      Anexar comprovante
                    </Label>
                    <Input
                      id="receipt"
                      type="file"
                      accept="application/pdf,image/jpeg,image/png,image/webp"
                      disabled={uploadingReceipt}
                      className="mt-2 h-11 py-2.5 file:mr-3 file:text-xs"
                      onChange={(e) => {
                        void handleReceiptChange(e.target.files?.[0] ?? null);
                      }}
                    />
                    {uploadingReceipt ? (
                      <p className="mt-2 text-xs text-muted-foreground">Enviando comprovante...</p>
                    ) : null}
                    {receipt ? (
                      <p className="mt-2 flex items-center gap-2 text-xs font-medium text-primary">
                        <Check className="size-4 shrink-0" />
                        <span className="truncate">{receipt.name}</span>
                      </p>
                    ) : null}
                  </div>
                </div>

                {addressRequired ? (
                  <div className="space-y-3 rounded-xl border bg-muted/30 p-4">
                    <div>
                      <p className="text-sm font-semibold">
                        {deliveryRequired ? "Endereço de entrega" : "Endereço do cliente"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {deliveryQuoteRequired
                          ? "Distância aproximada pelo CEP, em linha reta."
                          : manualPremiumDelivery
                            ? "O frete será combinado com a loja e não está incluído no total."
                            : isPremiumStorefront && !deliveryRequired
                              ? "Informe seu endereço mesmo escolhendo retirada; ele ficará registrado no pedido."
                              : "Obrigatório para entrega."}
                      </p>
                    </div>
                    <div className="grid grid-cols-[1fr_auto] gap-2">
                      <Input
                        value={delivery.cep}
                        inputMode="numeric"
                        placeholder="CEP"
                        maxLength={9}
                        onChange={(e) => setDelivery((d) => ({ ...d, cep: e.target.value }))}
                        onBlur={() => void lookupCep()}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => void lookupCep()}
                        disabled={lookingUpCep}
                      >
                        {lookingUpCep ? "Buscando..." : "Buscar CEP"}
                      </Button>
                    </div>
                    {deliveryQuoteRequired ? (
                      <div className="space-y-2">
                        <Button
                          variant="outline"
                          disabled={checkingDelivery}
                          onClick={() => void checkDelivery()}
                        >
                          {checkingDelivery ? "Verificando..." : "Verificar entrega"}
                        </Button>
                        {deliveryError ? (
                          <p role="alert" className="text-sm text-destructive">
                            {deliveryError}
                          </p>
                        ) : null}
                        {currentQuote?.allowed ? (
                          <p role="status" className="text-sm text-primary">
                            Entrega disponível neste CEP · Frete {brl(currentQuote.fee)}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                    <Input
                      placeholder="Rua / avenida"
                      value={delivery.address}
                      onChange={(e) => setDelivery((d) => ({ ...d, address: e.target.value }))}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        placeholder="Número"
                        value={delivery.number}
                        onChange={(e) => setDelivery((d) => ({ ...d, number: e.target.value }))}
                      />
                      <Input
                        placeholder="Complemento"
                        value={delivery.complement}
                        onChange={(e) => setDelivery((d) => ({ ...d, complement: e.target.value }))}
                      />
                    </div>
                    <Input
                      placeholder="Bairro"
                      value={delivery.neighborhood}
                      onChange={(e) => setDelivery((d) => ({ ...d, neighborhood: e.target.value }))}
                    />
                    <div className="grid grid-cols-[1fr_80px] gap-2">
                      <Input
                        placeholder="Cidade"
                        value={delivery.city}
                        onChange={(e) => setDelivery((d) => ({ ...d, city: e.target.value }))}
                      />
                      <Input
                        placeholder="UF"
                        maxLength={2}
                        value={delivery.state}
                        onChange={(e) =>
                          setDelivery((d) => ({ ...d, state: e.target.value.toUpperCase() }))
                        }
                      />
                    </div>
                  </div>
                ) : null}
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="cname">
                      {isPremiumConfectioneryStorefront ? "Seu nome *" : "Seu nome (opcional)"}
                    </Label>
                    <Input
                      id="cname"
                      required={isPremiumConfectioneryStorefront}
                      value={customer.name}
                      onChange={(e) => setCustomer((c) => ({ ...c, name: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="cwhats">
                      {isPremiumConfectioneryStorefront
                        ? "Seu WhatsApp *"
                        : "Seu WhatsApp (opcional)"}
                    </Label>
                    <Input
                      id="cwhats"
                      inputMode="tel"
                      required={isPremiumConfectioneryStorefront}
                      placeholder={
                        isPremiumConfectioneryStorefront ? "(DDD) 9XXXX-XXXX" : undefined
                      }
                      value={customer.whatsapp}
                      onChange={(e) => setCustomer((c) => ({ ...c, whatsapp: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="cnote">Observação (opcional)</Label>
                    <Textarea
                      id="cnote"
                      rows={2}
                      value={customer.note}
                      onChange={(e) => setCustomer((c) => ({ ...c, note: e.target.value }))}
                    />
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          <SheetFooter className="gap-2">
            {cart.items.length > 0 ? (
              step === "cart" ? (
                <>
                  <Button
                    className="h-12"
                    style={{ backgroundColor: store.primary_color }}
                    onClick={() => setStep("checkout")}
                  >
                    Finalizar pedido
                  </Button>
                  <Button variant="ghost" onClick={() => setCartOpen(false)}>
                    Continuar comprando
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    className="h-12 bg-[var(--whatsapp)] text-[var(--whatsapp-foreground)] hover:bg-[var(--whatsapp)]/90"
                    disabled={
                      sending ||
                      uploadingReceipt ||
                      (paymentMode === "pix" && paid && !receipt) ||
                      (pizzaDelivery && !currentQuote?.allowed)
                    }
                    onClick={handleSend}
                  >
                    {paymentMode === "card" ? (
                      <CreditCard className="mr-2 size-4" />
                    ) : (
                      <MessageCircle className="mr-2 size-4" />
                    )}
                    {sending
                      ? paymentMode === "card"
                        ? "Abrindo Mercado Pago..."
                        : "Enviando..."
                      : paymentMode === "pix" && paid && !receipt
                        ? "Anexe o comprovante"
                        : paymentMode === "card"
                          ? "Continuar para Mercado Pago"
                          : "Pedir pelo WhatsApp"}
                  </Button>
                  <Button variant="ghost" onClick={() => setStep("cart")}>
                    <ArrowLeft className="mr-2 size-4" /> Voltar ao carrinho
                  </Button>
                </>
              )
            ) : (
              <Button variant="outline" onClick={() => setCartOpen(false)}>
                Ver produtos
              </Button>
            )}
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function CategoryChip({
  label,
  active,
  onClick,
  color,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  color: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium transition",
        active ? "border-transparent text-white" : "border-border bg-card text-foreground",
      )}
      style={active ? { backgroundColor: color } : undefined}
    >
      {label}
    </button>
  );
}

function StorefrontOfferBadge({
  discount,
  className,
}: {
  discount: NonNullable<ReturnType<typeof getStorefrontDiscount>>;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border border-transparent bg-destructive px-2.5 py-0.5 text-xs font-semibold text-destructive-foreground shadow",
        className,
      )}
    >
      {discount.percentOff > 0 ? `${discount.percentOff}% OFF` : "Oferta"}
    </span>
  );
}

function StorefrontShelf({
  title,
  products,
  onSelect,
}: {
  title: string;
  products: StorefrontProduct[];
  onSelect: (product: StorefrontProduct) => void;
}) {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-bold">{title}</h2>
        <span className="text-xs text-muted-foreground">Ver todos</span>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none]">
        {products.map((product) => {
          const discount = product.priceVisible ? getStorefrontDiscount(product) : null;
          return (
            <button
              key={product.id}
              type="button"
              className="surface group w-36 shrink-0 overflow-hidden text-left transition hover:-translate-y-0.5 sm:w-40"
              onClick={() => onSelect(product)}
            >
              <div className="relative aspect-square bg-muted">
                {product.image ? (
                  <img
                    src={product.image}
                    alt={stripEmoji(product.name)}
                    loading="lazy"
                    className="size-full object-cover transition duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex size-full items-center justify-center text-muted-foreground">
                    <ShoppingBag className="size-6" />
                  </div>
                )}
                {discount ? (
                  <StorefrontOfferBadge
                    discount={discount}
                    className="pointer-events-none absolute left-2 top-2 z-10"
                  />
                ) : null}
              </div>
              <div className="p-2.5">
                <p className="whitespace-normal break-words text-xs font-semibold leading-4">
                  {stripEmoji(product.name)}
                </p>
                {discount ? (
                  <p className="mt-1 text-xs text-muted-foreground line-through">
                    {brl(discount.originalPrice)}
                  </p>
                ) : null}
                <p className="mt-1 text-sm font-bold">
                  {product.priceVisible
                    ? storefrontPrice(
                        discount?.salePrice ?? effectivePrice(product),
                        product.showPriceFrom,
                      )
                    : "Consulte o preço"}
                </p>
                {product.priceVisible ? (
                  <InstallmentHint
                    price={discount?.salePrice ?? effectivePrice(product)}
                    max={product.maxInstallments}
                  />
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function effectivePrice(product: {
  module: string;
  price: number;
  jewelryOfferActive: boolean;
  jewelryOfferExpiresAt: string | null;
  jewelryOfferPrice: number | null;
  sportsOfferActive: boolean;
  sportsOfferPrice: number | null;
}) {
  if (
    product.module === "joias" &&
    isJewelryOfferCurrent(product.jewelryOfferActive, product.jewelryOfferExpiresAt) &&
    product.jewelryOfferPrice !== null
  )
    return product.jewelryOfferPrice;
  if (product.sportsOfferActive && product.sportsOfferPrice !== null)
    return product.sportsOfferPrice;
  return product.price;
}

function InstallmentHint({
  price,
  max,
  className,
}: {
  price: number;
  max: number;
  className?: string;
}) {
  const label = installmentLabel(price, max);
  return label ? <p className={className ?? "text-xs text-muted-foreground"}>{label}</p> : null;
}

function ProductDetail({
  product,
  categoryName,
  color,
  onBack,
  onOrder,
  onQuote,
  isPremium,
  onOpenGallery,
  onAdd,
}: {
  product: StorefrontProduct;
  categoryName?: string;
  color: string;
  onBack: () => void;
  onOrder: () => void;
  onQuote: (product: StorefrontProduct, choices: Record<string, string>) => void;
  isPremium: boolean;
  onOpenGallery: (product: StorefrontProduct, index?: number) => void;
  onAdd: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
}) {
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(1);
  const baseImages = product.images.length ? product.images : product.image ? [product.image] : [];
  const variant = findVariantForChoices(product.variants, product.options, choices);
  const images = variant?.image
    ? [variant.image, ...baseImages.filter((image) => image !== variant.image)]
    : baseImages;
  const complete = product.options.every((option) => choices[option.name]);
  const simpleProduct = product.options.length === 0;
  const variantUnavailable =
    complete && (!variant || (product.track_stock && variant.stock <= 0) || !variant.is_available);
  const productStockStatus = getStorefrontStockStatus(stockInput(product));
  const productDiscount = product.priceVisible ? getStorefrontDiscount(product) : null;
  const productSoldOut =
    productStockStatus === "unavailable" ||
    productStockStatus === "sold_out" ||
    productStockStatus === "sold_out_with_order";
  const outOfStock = productSoldOut || (!simpleProduct && variantUnavailable);
  const hasGenericOffer = product.originalPrice !== null && product.originalPrice > product.price;
  const unitPrice =
    variant?.price != null
      ? hasGenericOffer
        ? applyGenericOfferToVariantPrice(variant.price, product.originalPrice, product.price)
        : variant.price
      : effectivePrice(product);
  const maxQuantity = simpleProduct
    ? product.track_stock
      ? product.stock
      : 99
    : product.track_stock
      ? (variant?.stock ?? 99)
      : 99;

  function addToCart() {
    if (!simpleProduct && !complete) {
      const message = missingOptionsMessage(product.options, choices);
      if (message) toast.error(message);
      return;
    }
    if (outOfStock || (!simpleProduct && !variant)) return;
    onAdd(
      {
        key: simpleProduct ? product.id : `${product.id}:${variant!.id}`,
        productId: product.id,
        variantId: simpleProduct ? null : variant!.id,
        variantLabel: simpleProduct ? null : variant!.label,
        name: product.name,
        description: product.description,
        unitPrice,
        imageUrl: variant?.image ?? product.image,
        deliveryEnabled: product.deliveryEnabled,
        couponEligible: product.couponEligible,
        maxQuantity: product.track_stock || !simpleProduct ? maxQuantity : null,
      },
      quantity,
    );
  }

  return (
    <section className="space-y-5">
      <Button type="button" variant="ghost" className="-ml-3 gap-2" onClick={onBack}>
        <ArrowLeft className="size-4" /> Voltar para os produtos
      </Button>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(320px,0.92fr)]">
        <div className="space-y-3">
          <button
            type="button"
            id="storefront-product-main-image"
            className="group relative aspect-[4/5] w-full scroll-mt-24 overflow-hidden rounded-2xl bg-muted text-left"
            onClick={() =>
              images.length > 0 &&
              onOpenGallery({ ...product, image: images[0] ?? null, images }, 0)
            }
            aria-label={`Ampliar foto de ${stripEmoji(product.name)}`}
          >
            {images[0] ? (
              <img
                src={images[0]}
                alt={stripEmoji(product.name)}
                className="size-full object-cover transition duration-500 group-hover:scale-[1.02]"
              />
            ) : (
              <div className="flex size-full items-center justify-center text-muted-foreground">
                <ShoppingBag className="size-12" />
              </div>
            )}
            {images.length > 1 ? (
              <span className="absolute bottom-3 right-3 rounded-full bg-black/70 px-3 py-1 text-xs font-medium text-white">
                {images.length} fotos · ampliar
              </span>
            ) : null}
          </button>
          {images.length > 1 ? (
            <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Fotos do produto">
              {images.map((url, index) => (
                <button
                  key={url}
                  type="button"
                  onClick={() =>
                    onOpenGallery({ ...product, image: images[0] ?? null, images }, index)
                  }
                  className="size-20 shrink-0 overflow-hidden rounded-lg border-2 border-transparent transition hover:border-[var(--store-accent)] sm:size-24"
                >
                  <img
                    src={url}
                    alt={`${stripEmoji(product.name)} — foto ${index + 1}`}
                    className="size-full object-cover"
                    loading="lazy"
                  />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="space-y-5 lg:pt-2">
          <div className="flex flex-wrap gap-2">
            {productStockStatus === "ok" || productStockStatus === "last" ? (
              <Badge className="bg-emerald-600 hover:bg-emerald-600">Em estoque</Badge>
            ) : (
              <Badge
                variant="outline"
                className="border-destructive/30 bg-destructive/10 text-destructive"
              >
                Esgotado
              </Badge>
            )}
            {productStockStatus === "sold_out_with_order" ? (
              <Badge variant="secondary">Disponível para encomenda</Badge>
            ) : null}
            {(
              product.module === "joias" ? product.jewelryIsNewRelease : product.sportsIsNewRelease
            ) ? (
              <Badge variant="secondary">Lançamento</Badge>
            ) : null}
            {productDiscount ? <StorefrontOfferBadge discount={productDiscount} /> : null}
            {product.module === "joias" ? (
              <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                {product.jewelryMaterial ? (
                  <span>Material: {stripEmoji(product.jewelryMaterial)}</span>
                ) : null}
                {product.jewelryPlating ? (
                  <span>Banho: {stripEmoji(product.jewelryPlating)}</span>
                ) : null}
                {product.jewelryColor ? <span>Cor: {stripEmoji(product.jewelryColor)}</span> : null}
                {product.jewelryStone ? (
                  <span>Pedra: {stripEmoji(product.jewelryStone)}</span>
                ) : null}
              </div>
            ) : null}
          </div>
          {complete && variantUnavailable ? (
            <p className="text-sm text-destructive" role="status">
              Esta opção está indisponível ou esgotada.
            </p>
          ) : null}
          <div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              {stripEmoji(product.name)}
            </h1>
            {product.brand || product.model || product.collection || product.isCustomized ? (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                {product.brand ? <span>Marca: {stripEmoji(product.brand)}</span> : null}
                {product.model ? <span>Modelo: {stripEmoji(product.model)}</span> : null}
                {product.collection ? <span>Coleção: {stripEmoji(product.collection)}</span> : null}
                {product.isCustomized ? <Badge variant="secondary">Personalizado</Badge> : null}
              </div>
            ) : null}
            <div className="mt-3 flex flex-wrap items-baseline gap-3">
              {product.module === "joias" &&
              isJewelryOfferCurrent(product.jewelryOfferActive, product.jewelryOfferExpiresAt) &&
              product.jewelryOfferPrice !== null ? (
                <>
                  <span className="text-2xl font-bold">
                    {isPremium && !product.priceVisible
                      ? "Consulte o preço"
                      : storefrontPrice(product.jewelryOfferPrice, product.showPriceFrom)}
                  </span>
                  <span className="text-sm text-muted-foreground line-through">
                    {brl(product.jewelryOriginalPrice ?? product.price)}
                  </span>
                  {product.jewelryOfferPercent ? (
                    <Badge variant="secondary">{product.jewelryOfferPercent}% OFF</Badge>
                  ) : null}
                  {product.jewelryOfferExpiresAt ? (
                    <span className="w-full text-xs text-muted-foreground">
                      Oferta válida até{" "}
                      {new Date(`${product.jewelryOfferExpiresAt}T12:00:00`).toLocaleDateString(
                        "pt-BR",
                      )}
                    </span>
                  ) : null}
                </>
              ) : product.sportsOfferActive && product.sportsOfferPrice !== null ? (
                <>
                  <span className="text-2xl font-bold">
                    {isPremium && !product.priceVisible
                      ? "Consulte o preço"
                      : storefrontPrice(product.sportsOfferPrice, product.showPriceFrom)}
                  </span>
                  <span className="text-sm text-muted-foreground line-through">
                    {brl(product.sportsOriginalPrice ?? product.price)}
                  </span>
                </>
              ) : product.originalPrice !== null && product.originalPrice > product.price ? (
                <>
                  <span className="text-2xl font-bold">
                    {isPremium && !product.priceVisible
                      ? "Consulte o preço"
                      : storefrontPrice(unitPrice, product.showPriceFrom)}
                  </span>
                  <span className="text-sm text-muted-foreground line-through">
                    {brl(variant?.price ?? product.originalPrice)}
                  </span>
                </>
              ) : (
                <span className="text-2xl font-bold">
                  {isPremium && !product.priceVisible
                    ? "Consulte o preço"
                    : storefrontPrice(unitPrice, product.showPriceFrom)}
                </span>
              )}
              {!(isPremium && !product.priceVisible) ? (
                <InstallmentHint
                  className="w-full text-sm text-muted-foreground"
                  price={
                    effectivePrice(product) === product.price ? unitPrice : effectivePrice(product)
                  }
                  max={product.maxInstallments}
                />
              ) : null}
            </div>
          </div>
          {categoryName ? (
            <p className="text-sm">
              <strong>Categoria:</strong> {categoryName}
            </p>
          ) : null}
          {product.module === "calcados" && (product.shoeBrand || product.shoeModel) ? (
            <div className="grid grid-cols-2 gap-3 rounded-xl border bg-muted/30 p-3 text-sm">
              {product.shoeBrand ? (
                <p>
                  <strong>Marca:</strong> {stripEmoji(product.shoeBrand)}
                </p>
              ) : null}
              {product.shoeModel ? (
                <p>
                  <strong>Modelo:</strong> {stripEmoji(product.shoeModel)}
                </p>
              ) : null}
            </div>
          ) : null}
          {product.description ? (
            <p className="whitespace-pre-line text-sm leading-6 text-muted-foreground">
              {stripEmoji(String(product.description ?? ""))}
            </p>
          ) : null}

          {product.options.map((option) => (
            <div key={option.id} className="space-y-2">
              <p className="text-sm font-semibold">{stripEmoji(option.name)}</p>
              <div className="flex flex-wrap gap-2">
                {option.values.map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={choices[option.name] === value}
                    onClick={() => {
                      setChoices((current) => toggleOptionChoice(current, option.name, value));
                      setQuantity(1);
                    }}
                    className={cn(
                      "min-w-14 rounded-lg border px-4 py-2.5 text-sm font-medium transition",
                      choices[option.name] === value
                        ? "border-transparent text-white"
                        : "border-border bg-card hover:border-foreground",
                    )}
                    style={choices[option.name] === value ? { backgroundColor: color } : undefined}
                  >
                    {stripEmoji(value)}
                  </button>
                ))}
              </div>
            </div>
          ))}

          {!isPremium || product.quantityEnabled ? (
            <div className="flex items-center justify-between rounded-xl border p-3">
              <span className="text-sm font-semibold">Quantidade</span>
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="size-9"
                  disabled={quantity <= 1}
                  onClick={() => setQuantity((current) => Math.max(1, current - 1))}
                >
                  <Minus className="size-4" />
                </Button>
                <span className="w-7 text-center font-semibold">{quantity}</span>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="size-9"
                  disabled={quantity >= maxQuantity}
                  onClick={() => setQuantity((current) => Math.min(maxQuantity, current + 1))}
                >
                  <Plus className="size-4" />
                </Button>
              </div>
            </div>
          ) : null}
          {!isPremium || product.purchaseEnabled ? (
            <Button
              type="button"
              className="h-12 w-full text-sm uppercase tracking-wide"
              style={{ backgroundColor: color }}
              disabled={outOfStock}
              onClick={addToCart}
            >
              {simpleProduct || complete ? "Adicionar ao carrinho" : "Escolha as opções"}
            </Button>
          ) : null}
          {isPremium && product.quoteEnabled ? (
            <Button
              type="button"
              variant="outline"
              className="h-11 w-full"
              onClick={() => {
                if (!simpleProduct && !complete) {
                  const message = missingOptionsMessage(product.options, choices);
                  if (message) toast.error(message);
                  return;
                }
                onQuote(product, choices);
              }}
            >
              <MessageCircle className="mr-2 size-4" /> Fazer orçamento pelo WhatsApp
            </Button>
          ) : null}
          {product.orderEnabled ? (
            <Button type="button" variant="outline" className="h-11 w-full" onClick={onOrder}>
              <PackageOpen className="mr-2 size-4" /> Encomendar pelo WhatsApp
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function VariantDialog({
  product,
  color,
  onClose,
  onOpenGallery,
  onAdd,
}: {
  product: StorefrontProduct | null;
  color: string;
  onClose: () => void;
  onOpenGallery: (product: StorefrontProduct, index?: number) => void;
  onAdd: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
}) {
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(1);

  const variant = product
    ? findVariantForChoices(product.variants, product.options, choices)
    : null;
  const complete = product ? product.options.every((o) => choices[o.name]) : false;
  const outOfStock =
    complete && (!variant || (product?.track_stock && variant.stock <= 0) || !variant.is_available);
  const unitPrice = product
    ? variant?.price != null &&
      product.originalPrice !== null &&
      product.originalPrice > product.price
      ? applyGenericOfferToVariantPrice(variant.price, product.originalPrice, product.price)
      : (variant?.price ?? effectivePrice(product))
    : 0;

  return (
    <Dialog
      open={Boolean(product)}
      onOpenChange={(open) => {
        if (!open) {
          setChoices({});
          setQuantity(1);
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{product ? stripEmoji(product.name) : ""}</DialogTitle>
        </DialogHeader>
        {product ? (
          <div className="space-y-4">
            {product.images.length > 1 ? (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {product.images.map((url, index) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => onOpenGallery(product, index)}
                    aria-label={`Abrir foto ${index + 1} de ${stripEmoji(product.name)}`}
                    className="size-24 shrink-0 overflow-hidden rounded-lg border-2 border-transparent transition hover:border-[var(--store-accent)]"
                  >
                    <img
                      src={url}
                      alt={`${stripEmoji(product.name)} — foto ${index + 1}`}
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  </button>
                ))}
              </div>
            ) : null}
            {product.options.map((option) => (
              <div key={option.id}>
                <p className="mb-2 text-sm font-medium">{stripEmoji(option.name)}</p>
                <div className="flex flex-wrap gap-2">
                  {option.values.map((value) => {
                    const active = choices[option.name] === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setChoices((c) => toggleOptionChoice(c, option.name, value));
                          setQuantity(1);
                        }}
                        className={cn(
                          "min-w-12 rounded-lg border px-3 py-2 text-sm font-medium",
                          active ? "border-transparent text-white" : "border-border bg-card",
                        )}
                        style={active ? { backgroundColor: color } : undefined}
                      >
                        {stripEmoji(value)}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {complete && variant?.image ? (
              <img
                src={variant.image}
                alt={`${stripEmoji(product.name)} — ${stripEmoji(variant.label)}`}
                className="mx-auto max-h-72 w-full rounded-xl object-contain"
              />
            ) : null}
            {complete && variant?.sku ? (
              <p className="text-xs text-muted-foreground">SKU: {variant.sku}</p>
            ) : null}
            <div className="flex items-center justify-between border-t pt-3">
              <span className="text-lg font-bold">
                {product.priceVisible
                  ? storefrontPrice(unitPrice, product.showPriceFrom)
                  : "Consulte o preço"}
              </span>
              {complete ? (
                outOfStock ? (
                  <Badge
                    variant="outline"
                    className="border-destructive/30 bg-destructive/10 text-destructive"
                  >
                    Esgotado
                  </Badge>
                ) : variant && variant.stock === 1 ? (
                  <Badge variant="secondary">Última unidade</Badge>
                ) : (
                  <Badge variant="secondary">
                    <Check className="mr-1 size-3" /> Disponível
                  </Badge>
                )
              ) : null}
            </div>
            {complete && !outOfStock ? (
              <div className="flex items-center justify-between rounded-lg border p-3">
                <span className="text-sm font-medium">Quantidade</span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="size-9"
                    aria-label="Diminuir quantidade"
                    disabled={quantity <= 1}
                    onClick={() => setQuantity((current) => Math.max(1, current - 1))}
                  >
                    <Minus className="size-4" />
                  </Button>
                  <span className="w-8 text-center font-semibold" aria-live="polite">
                    {quantity}
                  </span>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="size-9"
                    aria-label="Aumentar quantidade"
                    disabled={!variant || quantity >= variant.stock}
                    onClick={() =>
                      setQuantity((current) => Math.min(variant?.stock ?? current, current + 1))
                    }
                  >
                    <Plus className="size-4" />
                  </Button>
                </div>
              </div>
            ) : null}
            <Button
              className="h-12 w-full"
              style={{ backgroundColor: color }}
              disabled={outOfStock}
              onClick={() => {
                if (!complete) {
                  const message = missingOptionsMessage(product.options, choices);
                  if (message) toast.error(message);
                  return;
                }
                if (!variant) return;
                onAdd(
                  {
                    key: `${product.id}:${variant.id}`,
                    productId: product.id,
                    variantId: variant.id,
                    variantLabel: variant.label,
                    name: product.name,
                    description: product.description,
                    unitPrice:
                      variant.price !== null &&
                      product.originalPrice !== null &&
                      product.originalPrice > product.price
                        ? applyGenericOfferToVariantPrice(
                            variant.price,
                            product.originalPrice,
                            product.price,
                          )
                        : (variant.price ?? product.price),
                    imageUrl: product.image,
                    couponEligible: product.couponEligible,
                    maxQuantity: variant.stock,
                  },
                  quantity,
                );
                setChoices({});
                setQuantity(1);
              }}
            >
              {complete ? "Adicionar ao carrinho" : "Escolha as opções"}
            </Button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
