import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Camera,
  Eye,
  EyeOff,
  ImageIcon,
  Package,
  Pencil,
  Plus,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useMyStore } from "@/hooks/useAuth";
import { AppShell } from "@/components/AppShell";
import { ProductPhotos } from "@/components/ProductPhotos";
import { CollapsibleSection } from "@/components/CollapsibleSection";
import { getSignedAssetUrl } from "@/lib/images.functions";
import { resolveAsset, uploadAsset } from "@/lib/images";
import { FREE_PLAN_PRODUCT_LIMIT, brl, stripEmoji } from "@/lib/format";
import { CAFETERIA_GUIDED_DESCRIPTION_DEFAULTS } from "@/lib/cafeteria-catalog";
import {
  filterGuidedCategoryProducts,
  getGuidedCatalogSuggestions,
} from "@/lib/guided-product-flow";
import { searchProductDiscovery, type DiscoveryResult } from "@/lib/product-discovery.functions";
import { listSportsNodes, sportsDb, type SportsNode } from "@/lib/sports";
import {
  buildConfectioneryProductRows,
  CONFECTIONERY_CATEGORY_NAMES,
  searchConfectionerySuggestions,
} from "@/lib/confeitaria-catalog";
import {
  getStoreModuleLabel,
  getStoreNicheModule,
  isGuidedPremiumProductFlowEligible,
  isConfectioneryStoreCategory,
  isNeutralCategoryName,
  isPremiumSportswearStore,
  resolveProductModuleForEdit,
  type StoreModule,
} from "@/lib/store-niche";
import { canOwnerEnableProductDelivery } from "@/lib/fashion-delivery";
import { getMissingClothingCategories } from "@/lib/clothing-categories";
import { hasCouponPremiumAccess, isMissingStorewideCouponColumn } from "@/lib/coupons";
import { getStorefrontStockStatus, stockOfProduct } from "@/lib/storefront-stock";
import { filterAndSortProductsByStock, type ProductStockFilter } from "@/lib/product-stock-filter";
import {
  FASHION_BRAND_SUGGESTIONS,
  FASHION_COLOR_PRESETS,
  FASHION_COLOR_SUGGESTIONS,
  FASHION_COLLECTION_SUGGESTIONS,
  FASHION_SIZE_PRESETS,
  FASHION_SIZE_SUGGESTIONS,
  getDefaultFashionOptionGroups,
  getFashionEditOptionGroups,
  mergeFashionSuggestions,
  getProductOptionVariantLabels,
  isFashionProductModule,
  setProductOptionValues,
  toggleProductOptionValue,
  type ProductOptionDraft,
} from "@/lib/fashion-product-options";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/produtos")({
  validateSearch: (search: Record<string, unknown>) =>
    ({
      productId: typeof search["productId"] === "string" ? search["productId"] : undefined,
      source: search["source"] === "estoque" ? "estoque" : undefined,
    }) as { productId?: string; source?: "estoque" },
  head: () => ({
    meta: [
      { title: "Produtos | Vitrini" },
      {
        name: "description",
        content: "Gerencie produtos, fotos, variações e estoque da sua loja no Vitrini.",
      },
      { property: "og:title", content: "Produtos | Vitrini" },
      {
        property: "og:description",
        content: "Gerencie produtos, fotos, variações e estoque da sua loja no Vitrini.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProductsRoute,
});

type ProductRouteSearch = { productId?: string; source?: "estoque" };

function ProductsRoute() {
  return <Products search={Route.useSearch()} />;
}

export function ProductCreationModal({ onClose }: { onClose: () => void }) {
  return <Products search={{ productId: "novo", source: "estoque" }} embedded onClose={onClose} />;
}

type VariantDraft = {
  id?: string;
  label: string;
  price: string;
  stock: string;
  is_available?: boolean;
  sku: string;
  image_url: string | null;
};
type OrderTierDraft = { minQuantity: string; unitPrice: string };
type SmartSuggestion = {
  module: StoreModule;
  brand: string | null;
  model: string | null;
  category: string;
  color: string | null;
  gender: string | null;
  size: string | null;
  name: string;
};

function interpretProductText(
  input: string,
  defaultModule: SmartSuggestion["module"] = "roupas",
): SmartSuggestion {
  const text = input.trim();
  const lower = text.toLocaleLowerCase("pt-BR");
  const module =
    /tênis|tenis|sapato|bota|sandália|sandalia|ch sinelo|nike|adidas|mizuno|puma|vans|olympikus|asics/.test(
      lower,
    )
      ? "calcados"
      : /marmita|marmitex|prato feito|almoço|almoco|janta|refeição|refeicao/.test(lower)
        ? "marmitaria"
        : /anel|aliança|alianca|brinco|colar|corrente|pulseira|pingente|semijoia|joia/.test(lower)
          ? "joias"
          : /café|cafe|bolo|doce|brigadeiro|brownie|empada|pastel|cappuccino|bebida|salgado/.test(
                lower,
              )
            ? "cafeteria"
            : /fitness|academia|legging|top|treino|dry fit/.test(lower)
              ? "roupas_treino"
              : /flamengo|vasco|corinthians|seleção|selecao|camisa de futebol|futebol/.test(lower)
                ? "roupas_esportivas"
                : /informática|informatica|computador|notebook|ssd|hd|memória|memoria|placa|fonte|backup|site|planilha|office/.test(
                      lower,
                    )
                  ? "informatica"
                  : defaultModule;
  const brands = [
    "Nike",
    "adidas",
    "Mizuno",
    "Puma",
    "Vans",
    "Olympikus",
    "ASICS",
    "New Balance",
    "Flamengo",
    "Vasco",
  ];
  const brand = brands.find((item) => lower.includes(item.toLocaleLowerCase("pt-BR"))) ?? null;
  const colors = [
    "preto",
    "branco",
    "vermelho",
    "azul",
    "verde",
    "rosa",
    "cinza",
    "bege",
    "marrom",
    "amarelo",
    "roxo",
    "laranja",
  ];
  const color = colors.find((item) => lower.includes(item));
  const gender = /feminina|feminino/.test(lower)
    ? "feminino"
    : /masculina|masculino/.test(lower)
      ? "masculino"
      : null;
  const sizeMatch = text.match(/(?:tamanho|tam\.?|nº|número)?\s*([0-9]{2}|\b[pmg]\b)/i);
  const size = sizeMatch?.[1]?.toUpperCase() ?? null;
  const model = brand
    ? text
        .replace(new RegExp(brand, "i"), "")
        .replace(
          /\b(preto|branco|vermelho|azul|verde|rosa|cinza|bege|marrom|amarelo|roxo|laranja|masculino|masculina|feminino|feminina|tamanho|tam\.?|[0-9]{2}|\b[pmg]\b)\b/gi,
          " ",
        )
        .replace(/\s+/g, " ")
        .trim() || null
    : null;
  const category =
    module === "calcados"
      ? "Tênis"
      : module === "marmitaria"
        ? "🍱 Marmitas"
        : module === "joias"
          ? lower.includes("alian")
            ? "💎 Alianças"
            : lower.includes("brinc")
              ? "✨ Brincos"
              : lower.includes("colar")
                ? "📿 Colares"
                : lower.includes("corren")
                  ? "⛓️ Correntes"
                  : lower.includes("pulseir")
                    ? "🔗 Pulseiras"
                    : lower.includes("pingent")
                      ? "💎 Pingentes"
                      : lower.includes("conjunt")
                        ? "👑 Conjuntos"
                        : "💍 Anéis"
          : module === "cafeteria"
            ? /café|cafe|cappuccino/.test(lower)
              ? "☕ Cafés"
              : "🍰 Bolos e Doces"
            : module === "roupas_treino"
              ? "Conjuntos / Performance"
              : module === "roupas_esportivas"
                ? "Camisas"
                : "A definir";
  const name =
    [brand, model, color ? color.charAt(0).toUpperCase() + color.slice(1) : null]
      .filter(Boolean)
      .join(" ") || text;
  return {
    module,
    brand,
    model,
    category,
    color: color ? color.charAt(0).toUpperCase() + color.slice(1) : null,
    gender,
    size,
    name,
  };
}

type ProductRow = {
  id: string;
  module: StoreModule;
  name: string;
  description: string;
  service_estimated_time: string | null;
  price: number;
  original_price?: number | null;
  coupon_enabled?: boolean;
  exclude_from_storewide_coupons?: boolean;
  purchase_enabled: boolean;
  quantity_enabled: boolean;
  price_visible: boolean;
  show_price_from: boolean;
  quote_enabled: boolean;
  stock: number;
  track_stock: boolean;
  has_variants: boolean;
  is_available: boolean;
  manual_sold_out: boolean;
  is_hidden: boolean;
  is_featured: boolean;
  image_url: string | null;
  brand?: string | null;
  clothing_model?: string | null;
  clothing_collection?: string | null;
  is_customized?: boolean;
  category_id: string | null;
  product_variants: {
    id: string;
    label: string;
    price: number | null;
    stock: number;
    is_available: boolean;
    sku?: string | null;
    image_url?: string | null;
  }[];
  product_options: {
    id: string;
    name: string;
    position: number;
    product_option_values: { value: string; position: number }[];
  }[];
  max_installments?: number | null;
  order_enabled: boolean;
  order_unit_price: number | null;
  order_min_quantity: number;
  order_max_quantity: number | null;
  order_lead_time: string | null;
  order_notes: string | null;
  order_progressive_pricing: boolean;
  product_order_tiers?: { min_quantity: number; unit_price: number }[];
  sports_product_type?: string | null;
  sports_audience?: string | null;
  sports_is_retro?: boolean;
  sports_is_new_release?: boolean;
  sports_is_customized?: boolean;
  sports_offer_active?: boolean;
  sports_original_price?: number | null;
  sports_offer_price?: number | null;
  sports_offer_percent?: number | null;
  shoe_brand_id?: string | null;
  shoe_model_id?: string | null;
  shoe_authenticity?: "original" | "replica" | null;
  shoe_gender?: string | null;
  shoe_size?: string | null;
  shoe_color?: string | null;
  meal_period?: "lunch" | "dinner" | "both" | null;
  delivery_enabled?: boolean;
  jewelry_material?: string | null;
  jewelry_plating?: string | null;
  jewelry_color?: string | null;
  jewelry_stone?: string | null;
  jewelry_is_new_release?: boolean;
  jewelry_offer_active?: boolean;
  jewelry_original_price?: number | null;
  jewelry_offer_price?: number | null;
  jewelry_offer_percent?: number | null;
  jewelry_offer_expires_at?: string | null;
};

const emptyForm = {
  module: "roupas" as ProductRow["module"],
  name: "",
  brand: "",
  model: "",
  collection: "",
  brand_enabled: true,
  model_enabled: false,
  collection_enabled: false,
  is_customized: false,
  description: "",
  max_installments: "1",
  service_estimated_time: "",
  price: "",
  offer_price: "",
  coupon_enabled: false,
  exclude_from_storewide_coupons: false,
  purchase_enabled: true,
  quantity_enabled: true,
  price_visible: true,
  show_price_from: false,
  quote_enabled: false,
  stock: "",
  track_stock: false,
  is_hidden: false,
  is_available: true,
  manual_sold_out: false,
  is_featured: false,
  category_id: "none",
  order_enabled: false,
  order_unit_price: "",
  order_min_quantity: "1",
  order_max_quantity: "",
  order_lead_time: "",
  order_notes: "",
  order_progressive_pricing: false,
  sports_node_id: "none",
  sports_product_type: "none",
  sports_audience: "none",
  sports_is_retro: false,
  sports_is_new_release: false,
  sports_is_customized: false,
  sports_offer_active: false,
  sports_original_price: "",
  sports_offer_price: "",
  shoe_brand_id: "none",
  shoe_model_id: "none",
  shoe_authenticity: "original",
  shoe_gender: "none",
  shoe_size: "",
  shoe_color: "",
  meal_period: "both" as "lunch" | "dinner" | "both",
  delivery_enabled: false,
  jewelry_material: "",
  jewelry_plating: "",
  jewelry_color: "",
  jewelry_stone: "",
  jewelry_is_new_release: false,
  jewelry_offer_active: false,
  jewelry_original_price: "",
  jewelry_offer_price: "",
  jewelry_offer_expires_at: "",
};

function normalizeCatalogName(value: string) {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR");
}

const guidedCatalogOptionPrefix = "catalog:";

function guidedCatalogOptionValue(item: { category: string; name: string }) {
  return `${guidedCatalogOptionPrefix}${normalizeCatalogName(item.category)}:${normalizeCatalogName(item.name)}`;
}

const guidedDescriptionDefaults: Record<string, Record<string, string>> = {
  informatica: {
    Formatação: "Formatação de computadores e notebooks, com instalação e configuração inicial.",
    Backup: "Backup e recuperação de arquivos importantes de computadores e notebooks.",
    "Instalação de programas": "Instalação e configuração de programas, drivers e pacote Office.",
    "Upgrade para SSD": "Troca de HD antigo por SSD para deixar o computador mais rápido.",
    "Montagem e manutenção": "Montagem, limpeza preventiva e manutenção de computadores.",
    "Redes e Wi-Fi": "Configuração de redes, Wi-Fi, roteadores, impressoras e periféricos.",
    "Criação de sites": "Criação de sites profissionais, responsivos e personalizados.",
    "SaaS sob medida": "Desenvolvimento de sistemas SaaS sob medida para sua empresa.",
    "Planilha inteligente":
      "Criação de planilhas inteligentes com fórmulas, automações e indicadores.",
    "Peças e acessórios": "Venda de peças, acessórios e periféricos para computadores e notebooks.",
    "Suporte técnico":
      "Suporte técnico remoto ou presencial para resolver problemas de informática.",
    "Outro serviço": "Serviço de informática personalizado conforme a necessidade do cliente.",
  },
  joias: {
    Anel: "Anel selecionado para compor looks especiais e presentes marcantes.",
    Aliança: "Aliança para celebrar momentos especiais e histórias únicas.",
    Colar: "Colar elegante para complementar diferentes estilos e ocasiões.",
    Corrente: "Corrente versátil para usar sozinha ou com seu pingente favorito.",
    Brinco: "Brinco delicado e elegante para valorizar o visual.",
    Pulseira: "Pulseira charmosa para completar sua produção com estilo.",
    Pingente: "Pingente especial para personalizar correntes e acessórios.",
    Conjunto: "Conjunto de joias combinando para um visual completo.",
    Outro: "Joia ou semijoia selecionada para surpreender em qualquer ocasião.",
  },
  calcados: {
    Tênis: "Tênis confortável e estiloso para acompanhar sua rotina.",
    Botas: "Bota resistente e confortável para diferentes ocasiões.",
    Sapatos: "Sapato elegante e confortável para completar seu visual.",
    Sandálias: "Sandália leve e confortável para os dias mais quentes.",
    Sapatilhas: "Sapatilha confortável e versátil para o dia a dia.",
    Infantil: "Calçado infantil confortável, seguro e adequado para os pequenos.",
    Esportivos: "Calçado esportivo para treinos, caminhadas e atividades físicas.",
    Personalizados: "Calçado personalizado conforme o estilo e a necessidade do cliente.",
  },
  cafeteria: CAFETERIA_GUIDED_DESCRIPTION_DEFAULTS,
  roupas_treino: {
    "Camiseta de treino": "Camiseta confortável para treinos e atividades físicas.",
    "Camiseta Dry Fit": "Camiseta Dry Fit leve, respirável e de secagem rápida.",
    Regata: "Regata leve e confortável para treinar com liberdade.",
    Top: "Top esportivo com conforto e sustentação para seus treinos.",
    Shorts: "Shorts esportivo leve para treinos e atividades físicas.",
    Legging: "Legging confortável com elasticidade para acompanhar seus movimentos.",
    "Conjunto Fitness": "Conjunto fitness completo para treinar com estilo e conforto.",
    Personalizado: "Peça esportiva personalizada conforme sua preferência.",
  },
  roupas: {
    Camisa: "Camisa versátil e confortável para diferentes ocasiões.",
    Blusa: "Blusa confortável para compor looks do dia a dia.",
    Vestido: "Vestido elegante e confortável para valorizar seu estilo.",
    Calça: "Calça confortável e versátil para completar seu visual.",
    Shorts: "Shorts leve e confortável para os dias mais quentes.",
    Jaqueta: "Jaqueta estilosa para proteger do frio e completar o look.",
    Moletom: "Moletom macio e confortável para os dias frios.",
    Personalizado: "Peça personalizada conforme o estilo e a necessidade do cliente.",
  },
};

const informaticaServiceDefaults: Record<string, { price: string; time: string }> = {
  Formatação: { price: "150", time: "1 dia útil" },
  Backup: { price: "120", time: "4 horas" },
  "Instalação de programas": { price: "100", time: "2 horas" },
  "Upgrade para SSD": { price: "180", time: "4 horas" },
  "Montagem e manutenção": { price: "250", time: "1 dia útil" },
  "Redes e Wi-Fi": { price: "180", time: "4 horas" },
  "Criação de sites": { price: "1200", time: "7 dias úteis" },
  "SaaS sob medida": { price: "3500", time: "30 dias úteis" },
  "Planilha inteligente": { price: "350", time: "3 dias úteis" },
  "Peças e acessórios": { price: "0", time: "Conforme disponibilidade" },
  "Suporte técnico": { price: "100", time: "1 hora" },
  "Outro serviço": { price: "0", time: "A combinar" },
};

function getGuidedDescription(module: ProductRow["module"], label: string) {
  return (
    guidedDescriptionDefaults[module]?.[label] ??
    `${label} selecionado para oferecer qualidade, praticidade e um ótimo atendimento.`
  );
}

function getGuidedServiceDefaults(module: ProductRow["module"], label: string) {
  return module === "informatica"
    ? (informaticaServiceDefaults[label] ?? { price: "0", time: "A combinar" })
    : { price: "", time: "" };
}

function CategoryImagePreview({ path }: { path: string | null | undefined }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void resolveAsset(path).then((resolved) => {
      if (active) setUrl(resolved);
    });
    return () => {
      active = false;
    };
  }, [path]);
  return url ? (
    <img src={url} alt="" className="size-10 rounded-lg object-cover" />
  ) : (
    <span className="flex size-10 items-center justify-center rounded-lg bg-muted">
      <ImageIcon className="size-4" />
    </span>
  );
}

function Products({
  search,
  embedded = false,
  onClose,
}: {
  search: ProductRouteSearch;
  embedded?: boolean;
  onClose?: () => void;
}) {
  const { productId, source } = search;
  const navigate = useNavigate();
  const { data: store } = useMyStore();
  const stockLowThreshold = store?.stock_low_threshold ?? 5;
  const canManageCoupons = hasCouponPremiumAccess(store?.plan, store?.pro_trial_ends_at);
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [storewideCouponColumnsAvailable, setStorewideCouponColumnsAvailable] = useState(false);
  const [variants, setVariants] = useState<VariantDraft[]>([]);
  const [optionName, setOptionName] = useState("Tamanho");
  const [optionGroups, setOptionGroups] = useState<ProductOptionDraft[]>([]);
  const [orderTiers, setOrderTiers] = useState<OrderTierDraft[]>([]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [seedingConfectioneryCatalog, setSeedingConfectioneryCatalog] = useState(false);
  const attemptedClothingCategorySeeds = useRef(new Set<string>());
  const [failedConfectioneryStoreId, setFailedConfectioneryStoreId] = useState<string | null>(null);
  const attemptedConfectioneryStores = useRef(new Set<string>());
  const autoOpenedProductId = useRef<string | null>(null);
  const [newCategory, setNewCategory] = useState("");
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingCategoryName, setEditingCategoryName] = useState("");
  const [categoryImageUploading, setCategoryImageUploading] = useState<string | null>(null);
  const [manualShoeBrand, setManualShoeBrand] = useState("");
  const [manualShoeModel, setManualShoeModel] = useState("");
  const [sportsNodeId, setSportsNodeId] = useState("none");
  const [sportsCollectionId, setSportsCollectionId] = useState("none");
  const [trainingOnly, setTrainingOnly] = useState(false);
  const [shoesOnly, setShoesOnly] = useState(false);
  const [cafeteriaOnly, setCafeteriaOnly] = useState(false);
  const [confectionerySuggestionsOpen, setConfectionerySuggestionsOpen] = useState(false);
  const [marmitariaOnly, setMarmitariaOnly] = useState(false);
  const [jewelryOnly, setJewelryOnly] = useState(false);
  const [informaticaOnly, setInformaticaOnly] = useState(false);
  const [sportsOnly, setSportsOnly] = useState(false);
  const [confectioneryStockFilter, setConfectioneryStockFilter] =
    useState<ProductStockFilter>("all");
  const [routeModule, setRouteModule] = useState<StoreModule | null>(null);
  const [guidedProductOpen, setGuidedProductOpen] = useState(false);
  const [guidedModule, setGuidedModule] = useState<StoreModule>("roupas");
  const [guidedCategoryId, setGuidedCategoryId] = useState("");
  const [guidedProductId, setGuidedProductId] = useState("");
  const [guidedManualName, setGuidedManualName] = useState("");
  const sportsCatalogEnabled =
    isPremiumSportswearStore(store?.plan, store?.category) &&
    ["roupas", "roupas_esportivas", "roupas_treino"].includes(form.module);
  const isConfectioneryStore = isConfectioneryStoreCategory(store?.category);
  const isPremiumConfectioneryStore = store?.plan === "pro" && isConfectioneryStore;
  const guidedProductFlowEligible = isGuidedPremiumProductFlowEligible(
    store?.plan,
    routeModule ?? store?.category,
  );

  const currentCategoryModule = useCallback(() => {
    if (jewelryOnly) return "joias";
    if (cafeteriaOnly) return "cafeteria";
    if (marmitariaOnly) return "marmitaria";
    if (shoesOnly) return "calcados";
    if (trainingOnly) return "roupas_treino";
    if (sportsOnly) return "roupas_esportivas";
    if (informaticaOnly) return "informatica";
    return getStoreNicheModule(store?.category);
  }, [
    jewelryOnly,
    cafeteriaOnly,
    marmitariaOnly,
    shoesOnly,
    trainingOnly,
    sportsOnly,
    informaticaOnly,
    store?.category,
  ]);
  const [guidedOpen, setGuidedOpen] = useState(false);
  const [guidedType, setGuidedType] = useState("");
  const [smartOpen, setSmartOpen] = useState(false);
  const [smartText, setSmartText] = useState("");
  const [smartSuggestion, setSmartSuggestion] = useState<SmartSuggestion | null>(null);
  const [internetOpen, setInternetOpen] = useState(false);
  const [internetQuery, setInternetQuery] = useState("");
  const [internetResults, setInternetResults] = useState<DiscoveryResult[]>([]);
  const [internetSearching, setInternetSearching] = useState(false);
  const [importedDiscovery, setImportedDiscovery] = useState<DiscoveryResult | null>(null);
  const discover = useServerFn(searchProductDiscovery);

  useEffect(() => {
    setTrainingOnly(
      typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).get("module") === "roupas_treino",
    );
  }, []);

  useEffect(() => {
    setShoesOnly(
      typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).get("module") === "calcados",
    );
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const requestedModule = params.get("module");
    const knownModules: StoreModule[] = [
      "roupas",
      "roupas_esportivas",
      "roupas_treino",
      "calcados",
      "cafeteria",
      "marmitaria",
      "joias",
      "pizzaria",
      "informatica",
    ];
    setRouteModule(
      requestedModule && knownModules.includes(requestedModule as StoreModule)
        ? (requestedModule as StoreModule)
        : null,
    );
    setSportsOnly(params.get("module") === "roupas_esportivas");
    setCafeteriaOnly(params.get("module") === "cafeteria");
    setMarmitariaOnly(params.get("module") === "marmitaria");
    setJewelryOnly(params.get("module") === "joias");
    setInformaticaOnly(params.get("module") === "informatica");
    if (params.get("module") === "informatica") {
      setForm((current) => ({ ...current, module: "informatica" }));
    }
    if (params.get("guided") === "1") setGuidedOpen(true);
  }, []);

  const { data: categories } = useQuery({
    queryKey: [
      "categories",
      store?.id,
      store?.category,
      trainingOnly,
      shoesOnly,
      cafeteriaOnly,
      marmitariaOnly,
      jewelryOnly,
      sportsOnly,
      open,
      form.module,
      guidedProductOpen,
      guidedModule,
    ],
    enabled: Boolean(store?.id),
    queryFn: async () => {
      const query = supabase
        .from("categories")
        .select("id, name, module, is_active, position, image_url")
        .eq("store_id", store!.id);
      const { data, error } = await query.order("position");
      if (error) throw error;
      const module = open
        ? form.module
        : guidedProductOpen
          ? guidedModule
          : currentCategoryModule();
      const moduleCategories = (data ?? []).filter(
        (category) =>
          category.module === module ||
          (!category.module && module === getStoreNicheModule(store?.category)),
      );
      const neutralCategory =
        moduleCategories.find(
          (category) => category.is_active !== false && isNeutralCategoryName(category.name),
        ) ??
        (data ?? []).find(
          (category) => category.is_active !== false && isNeutralCategoryName(category.name),
        );
      const visible = [
        ...moduleCategories.filter((category) => !isNeutralCategoryName(category.name)),
        ...(neutralCategory ? [neutralCategory] : []),
      ];
      const unique = new Map<string, (typeof visible)[number]>();
      for (const category of visible) {
        const key = `${category.module ?? "roupas"}:${category.name.trim().toLocaleLowerCase("pt-BR")}`;
        if (!unique.has(key)) unique.set(key, category);
      }
      return [...unique.values()];
    },
  });

  const { data: shoeBrands } = useQuery({
    queryKey: ["shoe-brands", store?.id, form.module],
    enabled: Boolean(store?.id && (shoesOnly || form.module === "calcados")),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("shoe_brands")
        .select("id, name")
        .eq("store_id", store!.id)
        .eq("is_active", true)
        .order("position")
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });
  const { data: shoeModels } = useQuery({
    queryKey: ["shoe-models", store?.id, form.shoe_brand_id],
    enabled: Boolean(store?.id && (shoesOnly || form.module === "calcados")),
    queryFn: async () => {
      let query = supabase
        .from("shoe_models")
        .select("id, name, brand_id")
        .eq("store_id", store!.id);
      if (form.shoe_brand_id !== "none") query = query.eq("brand_id", form.shoe_brand_id);
      const { data, error } = await query.eq("is_active", true).order("position").order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: clothingSettings } = useQuery({
    queryKey: ["clothing-settings", store?.id],
    enabled: Boolean(store?.id && isFashionProductModule(form.module)),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("clothing_store_settings")
        .select(
          "store_id,sell_clothing,sell_accessories,sell_shoes,custom_sizes,custom_colors,custom_collections",
        )
        .eq("store_id", store!.id)
        .maybeSingle();
      if (error) throw error;
      return (
        data ?? {
          store_id: store!.id,
          sell_clothing: true,
          sell_accessories: false,
          sell_shoes: false,
          custom_sizes: [],
          custom_colors: [],
          custom_collections: [],
        }
      );
    },
  });

  async function updateClothingSetting(
    field: "sell_clothing" | "sell_accessories" | "sell_shoes",
    value: boolean,
  ) {
    if (!store) return;
    const { error } = await supabase
      .from("clothing_store_settings")
      .upsert({ store_id: store.id, [field]: value } as never);
    if (error) {
      toast.error("Não foi possível salvar a preferência da loja.");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["clothing-settings", store.id] });
  }

  const clothingSizeOptions = mergeFashionSuggestions(
    FASHION_SIZE_SUGGESTIONS,
    clothingSettings?.custom_sizes,
  );
  const clothingColorOptions = mergeFashionSuggestions(
    FASHION_COLOR_SUGGESTIONS,
    clothingSettings?.custom_colors,
  );
  const clothingCollectionOptions = mergeFashionSuggestions(
    FASHION_COLLECTION_SUGGESTIONS,
    clothingSettings?.custom_collections,
  );

  const { data: products } = useQuery({
    queryKey: [
      "products",
      store?.id,
      trainingOnly,
      shoesOnly,
      cafeteriaOnly,
      marmitariaOnly,
      jewelryOnly,
      informaticaOnly,
      guidedProductOpen,
      guidedModule,
    ],
    enabled: Boolean(store?.id),
    queryFn: async () => {
      const productSelect =
        "id, module, name, description, max_installments, service_estimated_time, price, original_price, coupon_enabled, exclude_from_storewide_coupons, purchase_enabled, quantity_enabled, price_visible, show_price_from, quote_enabled, stock, track_stock, has_variants, is_available, manual_sold_out, is_hidden, is_featured, image_url, brand, clothing_model, clothing_collection, is_customized, category_id, order_enabled, order_unit_price, order_min_quantity, order_max_quantity, order_lead_time, order_notes, order_progressive_pricing, sports_product_type, sports_audience, sports_is_retro, sports_is_new_release, sports_original_price, sports_offer_price, sports_offer_percent, sports_is_customized, sports_offer_active, meal_period, delivery_enabled, shoe_brand_id, shoe_model_id, shoe_authenticity, shoe_gender, shoe_size, shoe_color, jewelry_material, jewelry_plating, jewelry_color, jewelry_stone, jewelry_is_new_release, jewelry_offer_active, jewelry_original_price, jewelry_offer_price, jewelry_offer_percent, jewelry_offer_expires_at, product_variants(id, label, price, stock, is_available, sku, image_url), product_options(id, name, position, product_option_values(value, position)), product_order_tiers(min_quantity, unit_price)";
      const legacyProductSelect = productSelect.replace(", exclude_from_storewide_coupons", "");
      const loadProducts = (selection: string) => {
        let query = supabase.from("products").select(selection).eq("store_id", store!.id);
        if (!guidedProductOpen) {
          if (trainingOnly) query = query.eq("module", "roupas_treino");
          if (shoesOnly) query = query.eq("module", "calcados");
          if (cafeteriaOnly) query = query.eq("module", "cafeteria");
          if (marmitariaOnly) query = query.eq("module", "marmitaria");
          if (jewelryOnly) query = query.eq("module", "joias");
          if (informaticaOnly) query = query.eq("module", "informatica");
        }
        return query.order("created_at", { ascending: false });
      };
      const initialResult = await loadProducts(productSelect);
      let rows: unknown = initialResult.data;
      let queryError: unknown = initialResult.error;
      if (isMissingStorewideCouponColumn(initialResult.error)) {
        setStorewideCouponColumnsAvailable(false);
        const legacyResult = await loadProducts(legacyProductSelect);
        rows = (legacyResult.data as unknown as Record<string, unknown>[] | null)?.map(
          (product) => ({
            ...product,
            exclude_from_storewide_coupons: false,
          }),
        );
        queryError = legacyResult.error;
      } else if (!initialResult.error) {
        setStorewideCouponColumnsAvailable(true);
      }
      if (queryError) throw queryError;
      return rows as ProductRow[];
    },
  });
  const displayedProducts = isPremiumConfectioneryStore
    ? filterAndSortProductsByStock(products ?? [], confectioneryStockFilter)
    : (products ?? []);

  const guidedCategories = (categories ?? []).filter(
    (category) =>
      (category.module === guidedModule ||
        (!category.module && guidedModule === getStoreNicheModule(store?.category))) &&
      category.is_active !== false,
  );
  const guidedCategoryProducts = filterGuidedCategoryProducts(products ?? [], guidedCategoryId);
  const selectedGuidedCategory = guidedCategories.find(
    (category) => category.id === guidedCategoryId,
  );
  const guidedCatalogSuggestions =
    guidedProductFlowEligible && guidedCategoryId
      ? getGuidedCatalogSuggestions(
          guidedModule,
          selectedGuidedCategory?.name,
          guidedCategoryProducts,
        )
      : [];

  const existingConfectioneryProducts = (products ?? [])
    .filter((product) => product.module === "cafeteria")
    .map((product) => ({
      name: product.name,
      category: categories?.find((category) => category.id === product.category_id)?.name ?? null,
      description: product.description,
    }));
  const confectionerySuggestions =
    isConfectioneryStore && form.module === "cafeteria" && confectionerySuggestionsOpen
      ? searchConfectionerySuggestions(form.name, existingConfectioneryProducts)
      : [];
  const missingConfectioneryProductCount =
    isPremiumConfectioneryStore && store && products
      ? buildConfectioneryProductRows(
          store.id,
          categories ?? [],
          products.map((product) => ({ name: product.name, category_id: product.category_id })),
        ).length
      : 0;
  const missingConfectioneryCategoryCount =
    isConfectioneryStore && categories && (!open || form.module === "cafeteria")
      ? CONFECTIONERY_CATEGORY_NAMES.filter(
          (name) =>
            !(categories ?? []).some(
              (category) =>
                category.module === "cafeteria" &&
                normalizeCatalogName(category.name) === normalizeCatalogName(name),
            ),
        ).length
      : 0;

  const ensureConfectioneryCatalog = useCallback(
    async (storeId: string) => {
      setSeedingConfectioneryCatalog(true);
      setFailedConfectioneryStoreId(null);
      try {
        if (typeof navigator === "undefined" || !navigator.locks) {
          throw new Error("Atualize o navegador para preparar o catálogo com segurança.");
        }
        const result = await navigator.locks.request(
          `vitrini-confeitaria-catalog:${storeId}`,
          async () => {
            const { data: existingCategories, error: categoriesReadError } = await supabase
              .from("categories")
              .select("id, name")
              .eq("store_id", storeId)
              .eq("module", "cafeteria");
            if (categoriesReadError) throw categoriesReadError;

            const categoryRows = CONFECTIONERY_CATEGORY_NAMES.map((name, position) => ({
              store_id: storeId,
              name,
              module: "cafeteria",
              position,
            }));
            const knownCategories = new Set(
              (existingCategories ?? []).map((category) => normalizeCatalogName(category.name)),
            );
            const missingCategories = categoryRows.filter(
              (category) => !knownCategories.has(normalizeCatalogName(category.name)),
            );
            if (missingCategories.length) {
              const { error } = await supabase
                .from("categories")
                .insert(missingCategories as never);
              if (error) throw error;
            }

            const { data: allCategories, error: allCategoriesError } = await supabase
              .from("categories")
              .select("id, name")
              .eq("store_id", storeId)
              .eq("module", "cafeteria");
            const { data: existingProducts, error: productsReadError } = await supabase
              .from("products")
              .select("name, category_id")
              .eq("store_id", storeId);
            if (allCategoriesError || productsReadError) {
              throw allCategoriesError ?? productsReadError;
            }

            const seedRows = buildConfectioneryProductRows(
              storeId,
              allCategories ?? [],
              existingProducts ?? [],
            );
            if (seedRows.length) {
              const { error } = await supabase.from("products").insert(seedRows as never);
              if (error) throw error;
            }
            return {
              productCount: seedRows.length,
              categoryCount: missingCategories.length,
            };
          },
        );
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["categories", storeId] }),
          queryClient.invalidateQueries({ queryKey: ["products", storeId] }),
        ]);
        if (result.productCount || result.categoryCount) {
          toast.success(
            result.productCount
              ? `${result.productCount} produtos do catálogo inicial foram adicionados como rascunhos ocultos.`
              : "Categorias do catálogo inicial preparadas.",
          );
        }
      } catch (error) {
        attemptedConfectioneryStores.current.delete(storeId);
        setFailedConfectioneryStoreId(storeId);
        const message = error instanceof Error ? error.message : "erro inesperado";
        toast.error(`Não foi possível preparar o catálogo de confeitaria: ${message}`);
      } finally {
        setSeedingConfectioneryCatalog(false);
      }
    },
    [queryClient],
  );

  useEffect(() => {
    if (
      !store?.id ||
      store.plan !== "pro" ||
      !isConfectioneryStore ||
      attemptedConfectioneryStores.current.has(store.id)
    ) {
      return;
    }
    attemptedConfectioneryStores.current.add(store.id);
    void ensureConfectioneryCatalog(store.id);
  }, [store?.id, store?.plan, isConfectioneryStore, ensureConfectioneryCatalog]);

  const ensureClothingCategories = useCallback(
    async (storeId: string, module: StoreModule) => {
      const seedMissingCategories = async () => {
        const { data: existing, error: readError } = await supabase
          .from("categories")
          .select("name, position")
          .eq("store_id", storeId)
          .eq("module", module);
        if (readError) throw readError;

        const missingNames = getMissingClothingCategories(
          module,
          (existing ?? []).map((category) => category.name),
        );
        if (!missingNames.length) return 0;

        const nextPosition =
          Math.max(-1, ...(existing ?? []).map((category) => category.position ?? -1)) + 1;
        const rows = missingNames.map((name, index) => ({
          store_id: storeId,
          name,
          module,
          position: nextPosition + index,
        }));
        const { error: insertError } = await supabase.from("categories").insert(rows as never);
        if (!insertError) return rows.length;
        if (insertError.code !== "23505") throw insertError;

        // Outra aba pode ter inserido as mesmas categorias entre a leitura e a gravação.
        const { data: latest, error: latestReadError } = await supabase
          .from("categories")
          .select("name, position")
          .eq("store_id", storeId)
          .eq("module", module);
        if (latestReadError) throw latestReadError;
        const stillMissing = getMissingClothingCategories(
          module,
          (latest ?? []).map((category) => category.name),
        );
        if (!stillMissing.length) return 0;
        const retryPosition =
          Math.max(-1, ...(latest ?? []).map((category) => category.position ?? -1)) + 1;
        const { error: retryError } = await supabase.from("categories").insert(
          stillMissing.map((name, index) => ({
            store_id: storeId,
            name,
            module,
            position: retryPosition + index,
          })) as never,
        );
        if (retryError) throw retryError;
        return stillMissing.length;
      };

      try {
        const insertedCount =
          typeof navigator !== "undefined" && navigator.locks
            ? await navigator.locks.request(
                `vitrini-clothing-categories:${storeId}:${module}`,
                seedMissingCategories,
              )
            : await seedMissingCategories();
        await queryClient.invalidateQueries({ queryKey: ["categories", storeId] });
        if (insertedCount) {
          toast.success(`${insertedCount} categorias iniciais foram preparadas para sua loja.`);
        }
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : typeof error === "object" && error !== null && "message" in error
              ? String(error.message)
              : "erro inesperado";
        toast.error(`Não foi possível preparar as categorias de vestuário: ${message}`);
      }
    },
    [queryClient],
  );

  useEffect(() => {
    if (!store?.id || store.plan !== "pro") return;
    const module = getStoreNicheModule(store.category);
    if (!isFashionProductModule(module)) return;
    const seedKey = `${store.id}:${module}`;
    if (attemptedClothingCategorySeeds.current.has(seedKey)) return;
    attemptedClothingCategorySeeds.current.add(seedKey);
    void ensureClothingCategories(store.id, module);
  }, [store?.id, store?.plan, store?.category, ensureClothingCategories]);

  const { data: sportsNodes } = useQuery<SportsNode[]>({
    queryKey: ["sports-nodes", store?.id],
    enabled: Boolean(store?.id && store.plan === "pro" && sportsCatalogEnabled),
    queryFn: () => listSportsNodes(store!.id),
  });
  const { data: sportsCollections } = useQuery<{ id: string; name: string }[]>({
    queryKey: ["sports-collections", store?.id],
    enabled: Boolean(store?.id && store.plan === "pro" && sportsCatalogEnabled),
    queryFn: async () => {
      const { data, error } = await sportsDb
        .from("sports_collections")
        .select("id, name")
        .eq("store_id", store!.id)
        .eq("is_active", true)
        .order("sort_order")
        .order("name");
      if (error) throw error;
      return (data ?? []) as { id: string; name: string }[];
    },
  });

  const limitReached =
    store?.plan !== "pro" &&
    (products?.filter((product) => !product.is_hidden).length ?? 0) >= FREE_PLAN_PRODUCT_LIMIT;
  const selectedFashionColors = optionGroups.find((option) => option.name === "Cor")?.values ?? [];
  const colorPresetSelection =
    selectedFashionColors.length === 0
      ? "none"
      : selectedFashionColors.length === 1
        ? selectedFashionColors[0]!
        : "multiple";

  const openNew = useCallback(() => {
    if (limitReached) {
      toast.error(
        `O plano Básica permite até ${FREE_PLAN_PRODUCT_LIMIT} produtos. Assine o PRO para adicionar mais.`,
      );
      return;
    }
    setEditing(null);
    setImportedDiscovery(null);
    setConfectionerySuggestionsOpen(false);
    setManualShoeBrand("");
    setManualShoeModel("");
    const module = jewelryOnly
      ? "joias"
      : trainingOnly
        ? "roupas_treino"
        : shoesOnly
          ? "calcados"
          : marmitariaOnly
            ? "marmitaria"
            : cafeteriaOnly
              ? "cafeteria"
              : currentCategoryModule();
    setForm({ ...emptyForm, module, delivery_enabled: module === "marmitaria" });
    const initialOptionGroups = isFashionProductModule(module)
      ? [
          {
            name: "Cor",
            values: mergeFashionSuggestions(
              [...getDefaultFashionOptionGroups()[0]!.values],
              clothingSettings?.custom_colors,
            ),
          },
          {
            name: "Tamanho",
            values: mergeFashionSuggestions(
              [...getDefaultFashionOptionGroups()[1]!.values],
              clothingSettings?.custom_sizes,
            ),
          },
        ]
      : [];
    setOptionGroups(initialOptionGroups);
    setOptionName("Tamanho");
    setVariants(
      getProductOptionVariantLabels(initialOptionGroups).map((label) => ({
        label,
        price: "",
        stock: "",
        sku: "",
        image_url: null,
      })),
    );
    setOrderTiers([]);
    setPhotos([]);
    setSportsNodeId("none");
    setSportsCollectionId("none");
    setOpen(true);
  }, [
    limitReached,
    jewelryOnly,
    trainingOnly,
    shoesOnly,
    marmitariaOnly,
    cafeteriaOnly,
    currentCategoryModule,
    clothingSettings?.custom_colors,
    clothingSettings?.custom_sizes,
  ]);

  function startProductCreation() {
    if (!guidedProductFlowEligible) {
      openNew();
      return;
    }
    if (limitReached) {
      toast.error(
        `O plano Básica permite até ${FREE_PLAN_PRODUCT_LIMIT} produtos. Assine o PRO para adicionar mais.`,
      );
      return;
    }

    setGuidedModule(routeModule ?? currentCategoryModule());
    setGuidedCategoryId("");
    setGuidedProductId("");
    setGuidedManualName("");
    setGuidedProductOpen(true);
  }

  function continueGuidedProductCreation() {
    if (!store || !guidedCategoryId) return;
    const selectedProduct = guidedCategoryProducts.find(
      (product) => product.id === guidedProductId,
    );
    if (selectedProduct) {
      setGuidedProductOpen(false);
      openEdit(selectedProduct);
      return;
    }

    const selectedCatalogSuggestion = guidedProductId.startsWith(guidedCatalogOptionPrefix)
      ? getGuidedCatalogSuggestions(guidedModule, selectedGuidedCategory?.name, []).find(
          (item) => guidedCatalogOptionValue(item) === guidedProductId,
        )
      : undefined;
    const name = selectedCatalogSuggestion?.name ?? guidedManualName.trim();
    if (!name) return;
    const matchingProduct = guidedCategoryProducts.find(
      (product) =>
        normalizeCatalogName(product.name) === normalizeCatalogName(name) ||
        (selectedCatalogSuggestion?.name === "Beijinho" &&
          selectedCatalogSuggestion.category === "Doces" &&
          normalizeCatalogName(product.name) === "beijinho gourmet"),
    );
    if (matchingProduct) {
      setGuidedProductOpen(false);
      toast.info("Esse produto já está cadastrado nesta categoria. Abrimos o cadastro existente.");
      openEdit(matchingProduct);
      return;
    }

    setEditing(null);
    setImportedDiscovery(null);
    setConfectionerySuggestionsOpen(false);
    setManualShoeBrand("");
    setManualShoeModel("");
    setForm({
      ...emptyForm,
      module: guidedModule,
      name,
      description: selectedCatalogSuggestion?.description ?? "",
      price: emptyForm.price,
      purchase_enabled: selectedCatalogSuggestion ? false : emptyForm.purchase_enabled,
      quantity_enabled: selectedCatalogSuggestion ? false : emptyForm.quantity_enabled,
      price_visible: selectedCatalogSuggestion ? false : emptyForm.price_visible,
      show_price_from: false,
      quote_enabled: false,
      delivery_enabled: guidedModule === "marmitaria",
      is_available: selectedCatalogSuggestion ? false : emptyForm.is_available,
      is_hidden: selectedCatalogSuggestion ? true : emptyForm.is_hidden,
      category_id: guidedCategoryId,
    });
    const initialOptionGroups = isFashionProductModule(guidedModule)
      ? getDefaultFashionOptionGroups()
      : [];
    setOptionGroups(initialOptionGroups);
    setOptionName("Tamanho");
    setVariants(
      getProductOptionVariantLabels(initialOptionGroups).map((label) => ({
        label,
        price: "",
        stock: "",
        is_available: true,
        sku: "",
        image_url: null,
      })),
    );
    setOrderTiers([]);
    setPhotos(selectedCatalogSuggestion?.imageUrl ? [selectedCatalogSuggestion.imageUrl] : []);
    setSportsNodeId("none");
    setSportsCollectionId("none");
    setGuidedProductOpen(false);
    setOpen(true);
    if (selectedCatalogSuggestion) {
      toast.info("Sugestão preenchida como rascunho oculto. Revise os dados antes de publicar.");
    }
  }

  const openEdit = useCallback(
    (product: ProductRow) => {
      const productModule = resolveProductModuleForEdit(
        product.module,
        getStoreNicheModule(store?.category),
      );
      setEditing(product);
      setImportedDiscovery(null);
      setConfectionerySuggestionsOpen(false);
      setManualShoeBrand("");
      setManualShoeModel("");
      if (product.shoe_brand_id) {
        void supabase
          .from("shoe_brands")
          .select("name")
          .eq("id", product.shoe_brand_id)
          .eq("store_id", store!.id)
          .maybeSingle()
          .then(({ data }) => setManualShoeBrand(data?.name ?? ""));
      }
      if (product.shoe_model_id) {
        void supabase
          .from("shoe_models")
          .select("name")
          .eq("id", product.shoe_model_id)
          .eq("store_id", store!.id)
          .maybeSingle()
          .then(({ data }) => setManualShoeModel(data?.name ?? ""));
      }
      setForm({
        module: productModule,
        name: product.name,
        brand: product.brand ?? "",
        model: product.clothing_model ?? "",
        collection: product.clothing_collection ?? "",
        brand_enabled: Boolean(product.brand),
        model_enabled: Boolean(product.clothing_model),
        collection_enabled: Boolean(product.clothing_collection),
        is_customized: Boolean(product.is_customized),
        description: product.description,
        max_installments: String(product.max_installments ?? 1),
        service_estimated_time: product.service_estimated_time ?? "",
        price:
          product.original_price != null && product.original_price > product.price
            ? String(product.original_price)
            : String(product.price),
        offer_price:
          product.original_price != null && product.original_price > product.price
            ? String(product.price)
            : "",
        coupon_enabled: Boolean(product.coupon_enabled),
        exclude_from_storewide_coupons: Boolean(product.exclude_from_storewide_coupons),
        purchase_enabled: product.purchase_enabled ?? true,
        quantity_enabled: product.quantity_enabled ?? true,
        price_visible: product.price_visible ?? true,
        show_price_from: product.show_price_from ?? false,
        quote_enabled: product.quote_enabled ?? false,
        stock: String(product.stock),
        track_stock: product.track_stock,
        is_available: product.is_available ?? true,
        manual_sold_out: Boolean(product.manual_sold_out),
        is_hidden: product.is_hidden,
        is_featured: product.is_featured,
        category_id: product.category_id ?? "none",
        order_enabled: product.order_enabled,
        order_unit_price: product.order_unit_price === null ? "" : String(product.order_unit_price),
        order_min_quantity: String(product.order_min_quantity ?? 1),
        order_max_quantity:
          product.order_max_quantity === null ? "" : String(product.order_max_quantity),
        order_lead_time: product.order_lead_time ?? "",
        order_notes: product.order_notes ?? "",
        order_progressive_pricing: product.order_progressive_pricing,
        sports_node_id: "none",
        sports_product_type: product.sports_product_type ?? "none",
        sports_audience: product.sports_audience ?? "none",
        sports_is_retro: Boolean(product.sports_is_retro),
        sports_is_new_release: Boolean(product.sports_is_new_release),
        sports_is_customized: Boolean(product.sports_is_customized),
        sports_offer_active: Boolean(product.sports_offer_active),
        sports_original_price:
          product.sports_original_price == null ? "" : String(product.sports_original_price),
        sports_offer_price:
          product.sports_offer_price == null ? "" : String(product.sports_offer_price),
        shoe_brand_id: product.shoe_brand_id ?? "none",
        shoe_model_id: product.shoe_model_id ?? "none",
        shoe_authenticity: product.shoe_authenticity ?? "original",
        shoe_gender: product.shoe_gender ?? "unissex",
        shoe_size: product.shoe_size ?? "",
        shoe_color: product.shoe_color ?? "",
        meal_period: product.meal_period ?? "both",
        delivery_enabled: product.delivery_enabled ?? productModule === "marmitaria",
        jewelry_material: product.jewelry_material ?? "",
        jewelry_plating: product.jewelry_plating ?? "",
        jewelry_color: product.jewelry_color ?? "",
        jewelry_stone: product.jewelry_stone ?? "",
        jewelry_is_new_release: Boolean(product.jewelry_is_new_release),
        jewelry_offer_active: Boolean(product.jewelry_offer_active),
        jewelry_original_price:
          product.jewelry_original_price == null ? "" : String(product.jewelry_original_price),
        jewelry_offer_price:
          product.jewelry_offer_price == null ? "" : String(product.jewelry_offer_price),
        jewelry_offer_expires_at: product.jewelry_offer_expires_at ?? "",
      });
      setSportsNodeId("none");
      setSportsCollectionId("none");
      void sportsDb
        .from("product_sports")
        .select("node_id")
        .eq("product_id", product.id)
        .maybeSingle()
        .then(({ data }: { data: { node_id?: string | null } | null }) =>
          setSportsNodeId(data?.node_id ?? "none"),
        );
      void sportsDb
        .from("sports_collection_products")
        .select("collection_id")
        .eq("product_id", product.id)
        .maybeSingle()
        .then(({ data }: { data: { collection_id?: string | null } | null }) =>
          setSportsCollectionId(data?.collection_id ?? "none"),
        );
      setVariants(
        product.product_variants.map((v) => ({
          id: v.id,
          label: v.label,
          price: v.price === null ? "" : String(v.price),
          stock: String(v.stock),
          is_available: v.is_available,
          sku: v.sku ?? "",
          image_url: v.image_url ?? null,
        })),
      );
      const sortedOptions = [...(product.product_options ?? [])].sort(
        (a, b) => a.position - b.position,
      );
      const savedOptionGroups = sortedOptions.map((option) => ({
        name: option.name,
        values: [...option.product_option_values]
          .sort((a, b) => a.position - b.position)
          .map((value) => value.value),
      }));
      setOptionGroups(
        isFashionProductModule(productModule)
          ? getFashionEditOptionGroups(
              savedOptionGroups,
              product.product_variants.map((variant) => variant.label),
            )
          : savedOptionGroups,
      );
      setOptionName(sortedOptions[0]?.name ?? "Tamanho");
      setOrderTiers(
        (product.product_order_tiers ?? []).map((tier) => ({
          minQuantity: String(tier.min_quantity),
          unitPrice: String(tier.unit_price),
        })),
      );
      setPhotos(product.image_url ? [product.image_url] : []);
      supabase
        .from("product_images")
        .select("image_url, position")
        .eq("product_id", product.id)
        .eq("store_id", store!.id)
        .order("position")
        .then(({ data }) => {
          const list = (data ?? []).map((row) => row.image_url as string);
          if (list.length) setPhotos(list);
        });
      setOpen(true);
    },
    [store],
  );

  useEffect(() => {
    if (!productId || !products || autoOpenedProductId.current === productId) return;
    if (productId === "novo" && source === "estoque") {
      autoOpenedProductId.current = productId;
      openNew();
      return;
    }
    const product = products.find((row) => row.id === productId);
    if (!product) return;
    autoOpenedProductId.current = productId;
    openEdit(product);
  }, [productId, products, source, openEdit, openNew]);

  async function uploadVariantImage(index: number, file: File) {
    if (!store?.owner_id) return;
    try {
      const path = await uploadAsset(store.owner_id, file);
      setVariants((current) =>
        current.map((item, i) => (i === index ? { ...item, image_url: path } : item)),
      );
      toast.success("Imagem da variação adicionada.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Não foi possível enviar a imagem da variação.",
      );
    }
  }

  function toggleFashionOption(optionName: string, value: string) {
    const nextGroups = toggleProductOptionValue(optionGroups, optionName, value);
    const existingVariants = new Map(variants.map((variant) => [variant.label, variant]));
    setOptionGroups(nextGroups);
    setVariants(
      getProductOptionVariantLabels(nextGroups).map(
        (label) =>
          existingVariants.get(label) ?? {
            label,
            price: "",
            stock: "",
            sku: "",
            image_url: null,
          },
      ),
    );
  }

  function chooseFashionColor(value: string) {
    const nextGroups = setProductOptionValues(optionGroups, "Cor", value === "none" ? [] : [value]);
    const existingVariants = new Map(variants.map((variant) => [variant.label, variant]));
    setOptionGroups(nextGroups);
    setVariants(
      getProductOptionVariantLabels(nextGroups).map(
        (label) =>
          existingVariants.get(label) ?? {
            label,
            price: "",
            stock: "",
            sku: "",
            image_url: null,
          },
      ),
    );
  }

  function removeVariant(index: number) {
    if (optionGroups.length > 0) {
      setOptionGroups([]);
      setOptionName("Variação");
    }
    setVariants((current) => current.filter((_, i) => i !== index));
  }

  function addVariant() {
    if (optionGroups.length > 0) {
      setOptionGroups([]);
      setOptionName("Variação");
      setVariants((current) => [
        ...current,
        { label: "", price: "", stock: "", sku: "", image_url: null },
      ]);
      toast.info(
        "As combinações atuais foram mantidas. Agora você pode editar os nomes e adicionar variações manualmente.",
      );
      return;
    }
    setVariants((current) => [
      ...current,
      { label: "", price: "", stock: "", sku: "", image_url: null },
    ]);
  }

  async function save() {
    if (!store) {
      toast.error("Crie sua loja antes de cadastrar produtos.");
      return;
    }
    if (form.module === "joias" && store.plan !== "pro") {
      toast.error("Joias e Semijoias é exclusivo do Vitrini PRO.");
      return;
    }
    if (
      canManageCoupons &&
      form.exclude_from_storewide_coupons &&
      !storewideCouponColumnsAvailable
    ) {
      toast.error(
        "A exclusão de cupons globais ficará disponível após aplicar a migration SQL revisada.",
      );
      return;
    }
    if (!form.name.trim()) {
      toast.error("Informe o nome do produto.");
      return;
    }
    if (form.module === "joias" && form.jewelry_offer_active) {
      const original = Number(String(form.jewelry_original_price).replace(",", "."));
      const offer = Number(String(form.jewelry_offer_price).replace(",", "."));
      if (
        !Number.isFinite(original) ||
        !Number.isFinite(offer) ||
        original <= 0 ||
        offer < 0 ||
        offer >= original
      ) {
        toast.error("Informe um preço promocional menor que o preço original.");
        return;
      }
    }
    const regularProductPrice = Number(String(form.price).replace(",", ".")) || 0;
    const typedGenericOfferPrice = Number(String(form.offer_price).replace(",", "."));
    const usesGenericOffer =
      form.module !== "joias" && !form.sports_offer_active && Boolean(form.offer_price.trim());
    if (
      usesGenericOffer &&
      (!Number.isFinite(typedGenericOfferPrice) ||
        regularProductPrice <= 0 ||
        typedGenericOfferPrice <= 0 ||
        typedGenericOfferPrice >= regularProductPrice)
    ) {
      toast.error("O preço promocional precisa ser maior que zero e menor que o preço normal.");
      return;
    }
    const savedProductPrice = usesGenericOffer ? typedGenericOfferPrice : regularProductPrice;
    const savedOriginalPrice = usesGenericOffer ? regularProductPrice : null;
    const normalizedTiers = orderTiers.map((tier) => ({
      minQuantity: Number(tier.minQuantity),
      unitPrice: Number(String(tier.unitPrice).replace(",", ".")),
    }));
    if (form.order_enabled) {
      const unitPrice = Number(String(form.order_unit_price).replace(",", "."));
      const minQuantity = Number(form.order_min_quantity);
      const maxQuantity = form.order_max_quantity ? Number(form.order_max_quantity) : null;
      if (
        unitPrice <= 0 ||
        minQuantity < 1 ||
        (maxQuantity !== null && maxQuantity < minQuantity)
      ) {
        toast.error("Informe preço e quantidades válidos para a encomenda.");
        return;
      }
      if (normalizedTiers.some((tier) => tier.minQuantity < minQuantity || tier.unitPrice <= 0)) {
        toast.error("Revise as faixas de preço da encomenda.");
        return;
      }
      if (
        new Set(normalizedTiers.map((tier) => tier.minQuantity)).size !== normalizedTiers.length ||
        normalizedTiers.some(
          (tier, index) => index > 0 && tier.unitPrice > normalizedTiers[index - 1]!.unitPrice,
        )
      ) {
        toast.error("As faixas não podem repetir quantidades nem aumentar o preço por unidade.");
        return;
      }
    }
    setSaving(true);
    const imagePath = photos[0] ?? null;

    let shoeBrandId = form.shoe_brand_id === "none" ? null : form.shoe_brand_id;
    let shoeModelId = form.shoe_model_id === "none" ? null : form.shoe_model_id;
    if (form.module === "calcados") {
      const { data: storeShoeBrands, error: shoeBrandLookupError } = await supabase
        .from("shoe_brands")
        .select("id, name")
        .eq("store_id", store.id)
        .eq("is_active", true);
      if (shoeBrandLookupError) {
        setSaving(false);
        toast.error(`Não foi possível verificar as marcas: ${shoeBrandLookupError.message}`);
        return;
      }
      const requestedBrand = manualShoeBrand.trim();
      if (requestedBrand) {
        if (!shoeBrandId) {
          const existingBrand = (storeShoeBrands ?? []).find(
            (brand) =>
              brand.name.trim().toLocaleLowerCase("pt-BR") ===
              requestedBrand.toLocaleLowerCase("pt-BR"),
          );
          if (existingBrand) shoeBrandId = existingBrand.id;
        }
        if (!shoeBrandId) {
          const { data, error: brandError } = await supabase
            .from("shoe_brands")
            .insert({ store_id: store.id, name: requestedBrand })
            .select("id")
            .single();
          if (brandError || !data) {
            setSaving(false);
            toast.error(
              `Não foi possível salvar a marca: ${brandError?.message ?? "erro desconhecido"}`,
            );
            return;
          }
          shoeBrandId = data.id;
        }
      }

      const requestedModel = manualShoeModel.trim();
      if (requestedModel) {
        if (!shoeBrandId) {
          const genericBrand = (storeShoeBrands ?? []).find(
            (brand) => brand.name.trim().toLocaleLowerCase("pt-BR") === "sem marca",
          );
          if (genericBrand) {
            shoeBrandId = genericBrand.id;
          } else {
            const { data, error: brandError } = await supabase
              .from("shoe_brands")
              .insert({ store_id: store.id, name: "Sem marca" })
              .select("id")
              .single();
            if (brandError || !data) {
              setSaving(false);
              toast.error(
                `Não foi possível salvar o modelo: ${brandError?.message ?? "erro desconhecido"}`,
              );
              return;
            }
            shoeBrandId = data.id;
          }
        }
        const { data: modelsForBrand, error: modelsError } = await supabase
          .from("shoe_models")
          .select("id, name")
          .eq("store_id", store.id)
          .eq("brand_id", shoeBrandId)
          .eq("is_active", true);
        if (modelsError) {
          setSaving(false);
          toast.error(`Não foi possível verificar o modelo: ${modelsError.message}`);
          return;
        }
        const existingModel = (modelsForBrand ?? []).find(
          (model) =>
            model.name.trim().toLocaleLowerCase("pt-BR") ===
            requestedModel.toLocaleLowerCase("pt-BR"),
        );
        if (existingModel) {
          shoeModelId = existingModel.id;
        } else {
          const { data, error: modelError } = await supabase
            .from("shoe_models")
            .insert({ store_id: store.id, brand_id: shoeBrandId, name: requestedModel })
            .select("id")
            .single();
          if (modelError || !data) {
            setSaving(false);
            toast.error(
              `Não foi possível salvar o modelo: ${modelError?.message ?? "erro desconhecido"}`,
            );
            return;
          }
          shoeModelId = data.id;
        }
      }
    }

    if (shoeBrandId) {
      const { data: brand } = await supabase
        .from("shoe_brands")
        .select("id")
        .eq("id", shoeBrandId)
        .eq("store_id", store.id)
        .maybeSingle();
      if (!brand) {
        setSaving(false);
        toast.error("A marca selecionada não pertence a esta loja.");
        return;
      }
    }
    if (shoeModelId) {
      const { data: model } = await supabase
        .from("shoe_models")
        .select("id")
        .eq("id", shoeModelId)
        .eq("store_id", store.id)
        .maybeSingle();
      if (!model) {
        setSaving(false);
        toast.error("O modelo selecionado não pertence a esta loja.");
        return;
      }
    }
    let selectedCategoryId: string | null = null;
    if (form.category_id !== "none") {
      const { data: category } = await supabase
        .from("categories")
        .select("id")
        .eq("id", form.category_id)
        .eq("store_id", store.id)
        .maybeSingle();
      if (!category) {
        setSaving(false);
        toast.error("A categoria selecionada não pertence a esta loja.");
        return;
      }
      selectedCategoryId = category.id;
    }
    if (sportsNodeId !== "none" && store.plan === "pro") {
      const { data: node } = await sportsDb
        .from("sports_nodes")
        .select("id")
        .eq("id", sportsNodeId)
        .eq("store_id", store.id)
        .maybeSingle();
      if (!node) {
        setSaving(false);
        toast.error("A classificação esportiva não pertence a esta loja.");
        return;
      }
    }
    if (sportsCollectionId !== "none" && store.plan === "pro") {
      const { data: collection } = await sportsDb
        .from("sports_collections")
        .select("id")
        .eq("id", sportsCollectionId)
        .eq("store_id", store.id)
        .maybeSingle();
      if (!collection) {
        setSaving(false);
        toast.error("A coleção esportiva não pertence a esta loja.");
        return;
      }
    }

    const cleanVariants = variants.filter((v) => v.label.trim());
    const cleanOptionGroups = optionGroups
      .map((option) => ({
        ...option,
        values: option.values.map((value) => value.trim()).filter(Boolean),
      }))
      .filter((option) => option.name.trim() && option.values.length > 0);
    const optionsToSave = cleanOptionGroups.length
      ? cleanOptionGroups
      : cleanVariants.length
        ? [
            {
              name: optionName.trim() || "Opção",
              values: [...new Set(cleanVariants.map((variant) => variant.label.trim()))],
            },
          ]
        : [];
    const productModule = jewelryOnly
      ? "joias"
      : trainingOnly
        ? "roupas_treino"
        : shoesOnly
          ? "calcados"
          : marmitariaOnly
            ? "marmitaria"
            : cafeteriaOnly
              ? "cafeteria"
              : form.module;
    const payload = {
      store_id: store.id,
      module: productModule,
      name: form.name.trim(),
      brand: form.brand_enabled ? form.brand.trim() || null : null,
      clothing_model:
        isFashionProductModule(productModule) && form.model_enabled
          ? form.model.trim() || null
          : null,
      clothing_collection:
        isFashionProductModule(productModule) && form.collection_enabled
          ? form.collection.trim() || null
          : null,
      is_customized: isFashionProductModule(productModule) && Boolean(form.is_customized),
      service_estimated_time:
        form.module === "informatica" ? form.service_estimated_time.trim() || null : null,
      purchase_enabled: store.plan === "pro" ? Boolean(form.purchase_enabled) : true,
      quantity_enabled: store.plan === "pro" ? Boolean(form.quantity_enabled) : true,
      price_visible: store.plan === "pro" ? Boolean(form.price_visible) : true,
      show_price_from: store.plan === "pro" ? Boolean(form.show_price_from) : false,
      quote_enabled: store.plan === "pro" ? Boolean(form.quote_enabled) : false,
      meal_period: form.module === "marmitaria" || marmitariaOnly ? form.meal_period : "both",
      delivery_enabled:
        canOwnerEnableProductDelivery(productModule) && Boolean(form.delivery_enabled),
      jewelry_material: form.module === "joias" ? form.jewelry_material.trim() || null : null,
      jewelry_plating: form.module === "joias" ? form.jewelry_plating.trim() || null : null,
      jewelry_color: form.module === "joias" ? form.jewelry_color.trim() || null : null,
      jewelry_stone: form.module === "joias" ? form.jewelry_stone.trim() || null : null,
      jewelry_is_new_release: form.module === "joias" && Boolean(form.jewelry_is_new_release),
      jewelry_offer_active: form.module === "joias" && Boolean(form.jewelry_offer_active),
      jewelry_original_price:
        form.module === "joias" && form.jewelry_offer_active && form.jewelry_original_price
          ? Number(String(form.jewelry_original_price).replace(",", "."))
          : null,
      jewelry_offer_price:
        form.module === "joias" && form.jewelry_offer_active && form.jewelry_offer_price
          ? Number(String(form.jewelry_offer_price).replace(",", "."))
          : null,
      jewelry_offer_percent:
        form.module === "joias" &&
        form.jewelry_offer_active &&
        form.jewelry_original_price &&
        form.jewelry_offer_price
          ? Math.max(
              0,
              Math.min(
                100,
                Math.round(
                  (1 -
                    Number(String(form.jewelry_offer_price).replace(",", ".")) /
                      Number(String(form.jewelry_original_price).replace(",", "."))) *
                    100,
                ),
              ),
            )
          : null,
      jewelry_offer_expires_at:
        form.module === "joias" && form.jewelry_offer_active && form.jewelry_offer_expires_at
          ? form.jewelry_offer_expires_at
          : null,
      description: form.description ?? "",
      max_installments: Math.min(24, Math.max(1, Math.floor(Number(form.max_installments) || 1))),
      price: savedProductPrice,
      original_price: savedOriginalPrice,
      coupon_enabled: canManageCoupons && Boolean(form.coupon_enabled),
      ...(canManageCoupons && storewideCouponColumnsAvailable
        ? { exclude_from_storewide_coupons: Boolean(form.exclude_from_storewide_coupons) }
        : {}),
      stock: Number(form.stock) || 0,
      track_stock: form.track_stock,
      is_available: Boolean(form.is_available),
      manual_sold_out: Boolean(form.manual_sold_out),
      is_hidden: form.is_hidden,
      is_featured: form.is_featured,
      has_variants: cleanVariants.length > 0,
      category_id: selectedCategoryId,
      ...(photos.length || editing ? { image_url: imagePath } : {}),
      updated_at: new Date().toISOString(),
      order_enabled: form.order_enabled,
      order_unit_price: form.order_enabled
        ? Number(String(form.order_unit_price).replace(",", "."))
        : null,
      order_min_quantity: form.order_enabled ? Number(form.order_min_quantity) : 1,
      order_max_quantity:
        form.order_enabled && form.order_max_quantity ? Number(form.order_max_quantity) : null,
      order_lead_time: form.order_enabled ? form.order_lead_time.trim() || null : null,
      order_notes: form.order_enabled ? form.order_notes.trim() || null : null,
      order_progressive_pricing: form.order_enabled && form.order_progressive_pricing,
      sports_product_type: form.sports_product_type === "none" ? null : form.sports_product_type,
      sports_audience: form.sports_audience === "none" ? null : form.sports_audience,
      sports_is_retro: Boolean(form.sports_is_retro),
      sports_is_new_release: Boolean(form.sports_is_new_release),
      sports_is_customized: Boolean(form.sports_is_customized),
      sports_offer_active: Boolean(form.sports_offer_active),
      sports_original_price:
        form.sports_offer_active && form.sports_original_price
          ? Number(String(form.sports_original_price).replace(",", "."))
          : null,
      sports_offer_price:
        form.sports_offer_active && form.sports_offer_price
          ? Number(String(form.sports_offer_price).replace(",", "."))
          : null,
      shoe_brand_id: form.module === "calcados" ? shoeBrandId : null,
      shoe_model_id: form.module === "calcados" ? shoeModelId : null,
      shoe_authenticity: form.module === "calcados" ? form.shoe_authenticity : "original",
      shoe_gender: form.module === "calcados" ? form.shoe_gender : null,
      shoe_size: form.module === "calcados" ? form.shoe_size.trim() || null : null,
      shoe_color: form.module === "calcados" ? form.shoe_color.trim() || null : null,
      discovery_source_name: importedDiscovery?.sourceName ?? null,
      discovery_source_url: importedDiscovery?.sourceUrl ?? null,
      discovery_imported_at: importedDiscovery ? new Date().toISOString() : null,
      discovery_imported_fields: importedDiscovery
        ? {
            name: true,
            brand: Boolean(importedDiscovery.brand),
            model: Boolean(importedDiscovery.model),
            category: Boolean(importedDiscovery.category),
            description: Boolean(importedDiscovery.description),
          }
        : {},
      sports_offer_percent:
        form.sports_offer_active && form.sports_original_price && form.sports_offer_price
          ? Math.max(
              0,
              Math.round(
                (1 -
                  Number(String(form.sports_offer_price).replace(",", ".")) /
                    Number(String(form.sports_original_price).replace(",", "."))) *
                  100,
              ),
            )
          : null,
    };

    const { data: saved, error } = editing
      ? await supabase
          .from("products")
          .update(payload as never)
          .eq("id", editing.id)
          .eq("store_id", store.id)
          .select("id")
          .single()
      : await supabase
          .from("products")
          .insert(payload as never)
          .select("id")
          .single();

    if (error || !saved) {
      setSaving(false);
      toast.error(error?.message || "Não foi possível salvar o produto.");
      return;
    }

    const { error: deleteImagesError } = await supabase
      .from("product_images")
      .delete()
      .eq("product_id", saved.id)
      .eq("store_id", store.id);
    if (deleteImagesError) {
      setSaving(false);
      toast.error(`Não foi possível atualizar as fotos: ${deleteImagesError.message}`);
      return;
    }
    if (photos.length) {
      const { error: insertImagesError } = await supabase.from("product_images").insert(
        photos.map((path, position) => ({
          product_id: saved.id,
          store_id: store.id,
          image_url: path,
          position,
        })),
      );
      if (insertImagesError) {
        setSaving(false);
        toast.error(`Não foi possível salvar as fotos: ${insertImagesError.message}`);
        return;
      }
    }
    await supabase.from("product_order_tiers").delete().eq("product_id", saved.id);
    if (form.order_enabled && form.order_progressive_pricing && normalizedTiers.length) {
      const { error: tierError } = await supabase.from("product_order_tiers").insert(
        normalizedTiers.map((tier) => ({
          product_id: saved.id,
          min_quantity: tier.minQuantity,
          unit_price: tier.unitPrice,
        })),
      );
      if (tierError) {
        setSaving(false);
        toast.error(`Não foi possível salvar as faixas: ${tierError.message}`);
        return;
      }
    }

    await supabase.from("product_variants").delete().eq("product_id", saved.id);
    await supabase.from("product_options").delete().eq("product_id", saved.id);

    if (cleanVariants.length) {
      for (const [optionIndex, optionDraft] of optionsToSave.entries()) {
        const { data: option, error: optionError } = await supabase
          .from("product_options")
          .insert({ product_id: saved.id, name: optionDraft.name.trim(), position: optionIndex })
          .select("id")
          .single();
        if (optionError || !option) {
          setSaving(false);
          toast.error(optionError?.message || "Não foi possível salvar as opções do produto.");
          return;
        }
        const { error: valuesError } = await supabase.from("product_option_values").insert(
          optionDraft.values.map((value, index) => ({
            option_id: option.id,
            value,
            position: index,
          })),
        );
        if (valuesError) {
          setSaving(false);
          toast.error(valuesError.message);
          return;
        }
      }
      const { error: variantsError } = await supabase.from("product_variants").insert(
        cleanVariants.map((v) => ({
          product_id: saved.id,
          label: v.label.trim(),
          price: v.price ? Number(v.price.replace(",", ".")) : null,
          stock: Number(v.stock) || 0,
          is_available: v.is_available ?? true,
          sku: v.sku.trim() || null,
          image_url: v.image_url,
        })),
      );
      if (variantsError) {
        setSaving(false);
        toast.error(variantsError.message);
        return;
      }
    }

    await sportsDb.from("product_sports").delete().eq("product_id", saved.id);
    if (sportsNodeId !== "none" && store.plan === "pro") {
      const { error: sportsError } = await sportsDb.from("product_sports").insert({
        product_id: saved.id,
        node_id: sportsNodeId,
        is_primary: true,
      });
      if (sportsError) {
        setSaving(false);
        toast.error("Produto salvo, mas não foi possível vincular a classificação esportiva.");
        return;
      }
    }
    await sportsDb.from("sports_collection_products").delete().eq("product_id", saved.id);
    if (sportsCollectionId !== "none" && store.plan === "pro") {
      await sportsDb
        .from("sports_collection_products")
        .insert({ collection_id: sportsCollectionId, product_id: saved.id });
    }

    setSaving(false);
    setOpen(false);
    toast.success(editing ? "Produto atualizado!" : "Produto criado!");
    queryClient.invalidateQueries({ queryKey: ["products", store.id] });
    queryClient.invalidateQueries({ queryKey: ["dashboard", store.id] });
    queryClient.invalidateQueries({ queryKey: ["shoe-brands", store.id] });
    queryClient.invalidateQueries({ queryKey: ["shoe-models", store.id] });
    if (embedded) {
      queryClient.invalidateQueries({ queryKey: ["inventory-products", store.id] });
      onClose?.();
    } else if (source === "estoque") {
      void navigate({ to: "/estoque" });
    }
  }

  async function remove(product: ProductRow) {
    if (!store) return;
    if (!confirm(`Excluir "${product.name}"?`)) return;
    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", product.id)
      .eq("store_id", store.id);
    if (!error) {
      toast.success("Produto excluído.");
      queryClient.invalidateQueries({ queryKey: ["products", store?.id] });
      return;
    }

    // Produtos presentes em pedidos não podem ser apagados sem quebrar o
    // histórico. Nesse caso, arquivamos o produto e o retiramos da vitrine.
    const { error: archiveError } = await supabase
      .from("products")
      .update({ is_hidden: true } as never)
      .eq("id", product.id)
      .eq("store_id", store.id);
    if (archiveError) {
      toast.error(`Não foi possível excluir o produto: ${archiveError.message}`);
      return;
    }
    toast.success(
      "Produto arquivado e removido da vitrine. O histórico de pedidos foi preservado.",
    );
    queryClient.invalidateQueries({ queryKey: ["products", store?.id] });
  }

  async function toggle(product: ProductRow, field: "is_hidden" | "is_featured") {
    if (!store) return;
    await supabase
      .from("products")
      .update({ [field]: !product[field] } as never)
      .eq("id", product.id)
      .eq("store_id", store.id);
    queryClient.invalidateQueries({ queryKey: ["products", store?.id] });
  }

  async function addCategory() {
    const name = newCategory.trim();
    if (!name || !store) return;
    const module = currentCategoryModule();
    const { data: existing, error: lookupError } = await supabase
      .from("categories")
      .select("name, position")
      .eq("store_id", store.id)
      .eq("module", module);
    if (lookupError) {
      toast.error(`Não foi possível verificar as categorias: ${lookupError.message}`);
      return;
    }
    if (
      (existing ?? []).some(
        (category) => normalizeCatalogName(category.name) === normalizeCatalogName(name),
      )
    ) {
      toast.error("Já existe uma categoria com esse nome neste módulo.");
      return;
    }
    const position =
      Math.max(-1, ...(existing ?? []).map((category) => category.position ?? -1)) + 1;
    const { error } = await supabase
      .from("categories")
      .insert({ store_id: store.id, name, module, position });
    if (error) {
      toast.error(
        error.code === "23505"
          ? "Já existe uma categoria com esse nome neste módulo."
          : `Não foi possível criar a categoria: ${error.message}`,
      );
      return;
    }
    setNewCategory("");
    await queryClient.invalidateQueries({ queryKey: ["categories", store.id] });
    toast.success("Categoria criada.");
  }

  async function saveCategoryName(categoryId: string) {
    if (!store || !editingCategoryName.trim()) return;
    const { error } = await supabase
      .from("categories")
      .update({ name: editingCategoryName.trim() })
      .eq("id", categoryId)
      .eq("store_id", store.id);
    if (error) {
      toast.error(
        "Não foi possível renomear a categoria. Verifique se já existe outra com esse nome.",
      );
      return;
    }
    setEditingCategoryId(null);
    await queryClient.invalidateQueries({ queryKey: ["categories", store.id] });
  }

  async function removeCategory(category: { id: string; name: string }) {
    if (
      !store ||
      !window.confirm(
        `Excluir a categoria “${stripEmoji(category.name)}”? Os produtos serão mantidos sem categoria.`,
      )
    )
      return;
    const { error } = await supabase
      .from("categories")
      .delete()
      .eq("id", category.id)
      .eq("store_id", store.id);
    if (error) {
      toast.error("Não foi possível excluir esta categoria.");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["categories", store.id] });
    await queryClient.invalidateQueries({ queryKey: ["products", store.id] });
  }

  async function moveCategory(
    category: { id: string; module: string; position: number },
    direction: -1 | 1,
  ) {
    if (!store) return;
    const siblings = (categories ?? [])
      .filter((item) => item.module === category.module && item.is_active !== false)
      .sort((a, b) => a.position - b.position);
    const index = siblings.findIndex((item) => item.id === category.id);
    const other = siblings[index + direction];
    if (!other) return;
    const { error } = await supabase
      .from("categories")
      .update({ position: other.position })
      .eq("id", category.id)
      .eq("store_id", store.id);
    if (error) {
      toast.error("Não foi possível reordenar as categorias.");
      return;
    }
    const { error: otherError } = await supabase
      .from("categories")
      .update({ position: category.position })
      .eq("id", other.id)
      .eq("store_id", store.id);
    if (otherError) {
      toast.error("Não foi possível concluir a reordenação.");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["categories", store.id] });
  }

  async function uploadCategoryImage(categoryId: string, file: File) {
    if (!store?.owner_id) return;
    setCategoryImageUploading(categoryId);
    try {
      const path = await uploadAsset(store.owner_id, file);
      const { error } = await supabase
        .from("categories")
        .update({ image_url: path })
        .eq("id", categoryId)
        .eq("store_id", store.id);
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ["categories", store.id] });
      toast.success("Imagem da categoria atualizada.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar a imagem.");
    } finally {
      setCategoryImageUploading(null);
    }
  }

  async function toggleCategory(category: { id: string; name: string; is_active: boolean | null }) {
    const next = category.is_active === false;
    const { error } = await supabase
      .from("categories")
      .update({ is_active: next } as never)
      .eq("id", category.id)
      .eq("store_id", store!.id);
    if (error) {
      toast.error("Não foi possível alterar a categoria. Publique a migração SQL primeiro.");
      return;
    }
    queryClient.invalidateQueries({ queryKey: ["categories", store?.id] });
    toast.success(`${stripEmoji(category.name)} ${next ? "ativada" : "desativada"}.`);
  }

  function renderProductDialog() {
    return (
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen && embedded) onClose?.();
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar produto" : "Novo produto"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <CollapsibleSection
              title="Informações básicas"
              description="Módulo, nome, descrição, preço, estoque e categoria"
              icon={<Package className="size-4" />}
              defaultOpen
            >
              <div className="space-y-1.5 rounded-lg border border-primary/20 bg-primary/5 p-3">
                <Label>Módulo da loja</Label>
                {trainingOnly ||
                shoesOnly ||
                cafeteriaOnly ||
                marmitariaOnly ||
                jewelryOnly ||
                informaticaOnly ? (
                  <div className="rounded-md border bg-background px-3 py-2 text-sm font-medium">
                    {informaticaOnly
                      ? "Informática & Tecnologia"
                      : jewelryOnly
                        ? "Joias e Semijoias"
                        : marmitariaOnly
                          ? "Marmitaria"
                          : cafeteriaOnly
                            ? getStoreModuleLabel(store?.category, "cafeteria")
                            : trainingOnly
                              ? "Roupas de Treino / Academia"
                              : "Calçados"}
                  </div>
                ) : (
                  <Select
                    value={form.module}
                    onValueChange={(
                      value:
                        | "roupas"
                        | "roupas_esportivas"
                        | "roupas_treino"
                        | "calcados"
                        | "cafeteria"
                        | "marmitaria"
                        | "joias"
                        | "informatica",
                    ) => {
                      if (!editing) {
                        const wasFashionModule = isFashionProductModule(form.module);
                        const isFashionModule = isFashionProductModule(value);
                        if (wasFashionModule !== isFashionModule) {
                          const nextGroups = isFashionModule ? getDefaultFashionOptionGroups() : [];
                          setOptionGroups(nextGroups);
                          setVariants(
                            getProductOptionVariantLabels(nextGroups).map((label) => ({
                              label,
                              price: "",
                              stock: "",
                              sku: "",
                              image_url: null,
                            })),
                          );
                        }
                      }
                      setForm((current) => ({ ...current, module: value }));
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="roupas">Roupas</SelectItem>
                      <SelectItem value="roupas_esportivas">Roupas Esportivas</SelectItem>
                      <SelectItem value="roupas_treino">Roupas de Treino / Academia</SelectItem>
                      <SelectItem value="calcados">Calçados</SelectItem>
                      <SelectItem value="cafeteria">
                        {getStoreModuleLabel(store?.category, "cafeteria")}
                      </SelectItem>
                      <SelectItem value="marmitaria">Marmitaria</SelectItem>
                      {store?.plan === "pro" ? (
                        <>
                          <SelectItem value="joias">Joias e Semijoias</SelectItem>
                          <SelectItem value="informatica">Informática & Tecnologia</SelectItem>
                        </>
                      ) : null}
                    </SelectContent>
                  </Select>
                )}
                <p className="text-xs text-muted-foreground">
                  O produto aparecerá somente no módulo escolhido.
                </p>
              </div>
              {form.module === "marmitaria" || marmitariaOnly ? (
                <div className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 p-3">
                  <Label>Período da refeição</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        ["lunch", "Almoço"],
                        ["dinner", "Janta"],
                        ["both", "Almoço e Janta"],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setForm({ ...form, meal_period: value })}
                        className={`rounded-lg border p-2 text-xs ${form.meal_period === value ? "border-primary bg-primary/10 font-semibold" : ""}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="space-y-1.5">
                <Label>Nome</Label>
                <Input
                  value={form.name}
                  placeholder={isConfectioneryStore ? "Digite ou escolha um sabor..." : undefined}
                  onFocus={() => setConfectionerySuggestionsOpen(true)}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
                {confectionerySuggestions.length ? (
                  <div className="overflow-hidden rounded-md border bg-background">
                    <p className="border-b px-3 py-2 text-xs font-medium text-muted-foreground">
                      Sugestões de sabores
                    </p>
                    <div className="max-h-48 overflow-y-auto p-1">
                      {confectionerySuggestions.map((suggestion) => {
                        const existingProduct = (products ?? []).find(
                          (item) =>
                            item.module === "cafeteria" &&
                            normalizeCatalogName(item.name) ===
                              normalizeCatalogName(suggestion.name),
                        );
                        const matchingCategory = suggestion.category
                          ? (categories ?? []).find(
                              (category) =>
                                category.module === "cafeteria" &&
                                normalizeCatalogName(category.name) ===
                                  normalizeCatalogName(suggestion.category!),
                            )
                          : undefined;
                        return (
                          <button
                            key={suggestion.name}
                            type="button"
                            className="flex w-full items-center justify-between gap-3 rounded px-2 py-2 text-left text-sm hover:bg-muted"
                            onClick={() => {
                              if (existingProduct) {
                                openEdit(existingProduct);
                                return;
                              }
                              setForm((current) => ({
                                ...current,
                                name: suggestion.name,
                                description: suggestion.description,
                                category_id: matchingCategory?.id ?? "none",
                              }));
                              setConfectionerySuggestionsOpen(false);
                            }}
                          >
                            <span className="font-medium">{suggestion.name}</span>
                            <span className="shrink-0 text-xs text-muted-foreground">
                              {existingProduct
                                ? "Já cadastrado · editar"
                                : (suggestion.category ?? "Sugestão do catálogo")}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>Descrição</Label>
                  <span className="text-xs text-muted-foreground">
                    {form.description.length}/300
                  </span>
                </div>
                <Textarea
                  rows={4}
                  maxLength={300}
                  placeholder="Ex.: Anel de prata 925 com zircônia, tamanho ajustável"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Preço normal ou original (R$)</Label>
                  <Input
                    inputMode="decimal"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Estoque</Label>
                  <Input
                    inputMode="numeric"
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                  />
                </div>
              </div>
              {form.module !== "joias" && !form.sports_offer_active ? (
                <div className="space-y-1.5 rounded-lg border border-emerald-300/50 bg-emerald-50/40 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/10">
                  <Label htmlFor="product-offer-price">Preço promocional (R$) — opcional</Label>
                  <Input
                    id="product-offer-price"
                    inputMode="decimal"
                    value={form.offer_price}
                    onChange={(event) => setForm({ ...form, offer_price: event.target.value })}
                    placeholder="Informe um valor menor para criar uma oferta"
                  />
                  <p className="text-xs text-muted-foreground">
                    Quando preenchido, o preço normal aparecerá riscado na vitrine e este será o
                    valor cobrado.
                  </p>
                </div>
              ) : null}
              {canManageCoupons ? (
                <div className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 p-3">
                  <ToggleRow
                    label="Este produto aceita cupons de desconto"
                    checked={form.coupon_enabled}
                    onChange={(value) => setForm({ ...form, coupon_enabled: value })}
                  />
                  <p className="text-xs text-muted-foreground">
                    O desconto de um cupom será calculado somente sobre os produtos habilitados.
                  </p>
                  <div className="flex items-start justify-between gap-3 rounded-md border bg-background p-2">
                    <div className="space-y-1">
                      <Label htmlFor="product-exclude-storewide-coupons" className="text-sm">
                        Excluir este produto dos cupons da loja inteira
                      </Label>
                      <p className="text-xs text-muted-foreground">
                        Afeta cupons globais; a opção acima continua valendo para cupons seletivos.
                      </p>
                    </div>
                    <Switch
                      id="product-exclude-storewide-coupons"
                      checked={Boolean(form.exclude_from_storewide_coupons)}
                      disabled={!storewideCouponColumnsAvailable}
                      onCheckedChange={(checked) =>
                        setForm({ ...form, exclude_from_storewide_coupons: checked })
                      }
                      aria-label="Excluir produto dos cupons aplicados à loja inteira"
                    />
                  </div>
                  {!storewideCouponColumnsAvailable ? (
                    <p className="text-xs text-muted-foreground">
                      Esta configuração será habilitada após aplicar a migration SQL revisada.
                    </p>
                  ) : null}
                </div>
              ) : null}
              <div className="space-y-1.5">
                <Label>Parcelar em até</Label>
                <Select
                  value={form.max_installments}
                  onValueChange={(v) => setForm({ ...form, max_installments: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((n) => (
                      <SelectItem key={n} value={n}>
                        {n === "1" ? "Sem parcelamento" : `${n}x`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {form.module === "informatica" ? (
                <div className="space-y-1.5 rounded-lg border border-primary/20 bg-primary/5 p-3">
                  <Label>Tempo estimado de execução</Label>
                  <Input
                    value={form.service_estimated_time}
                    onChange={(e) => setForm({ ...form, service_estimated_time: e.target.value })}
                    placeholder="Ex.: 1 dia útil, 4 horas ou a combinar"
                  />
                  <p className="text-xs text-muted-foreground">
                    Você pode ajustar o prazo sugerido antes de salvar o serviço.
                  </p>
                </div>
              ) : null}
              {store?.plan === "pro" ? (
                <div className="space-y-2 rounded-lg border border-amber-300/60 bg-amber-50/50 p-3 dark:border-amber-900/60 dark:bg-amber-950/20">
                  <div>
                    <p className="text-sm font-semibold">Opções da loja Premium</p>
                    <p className="text-xs text-muted-foreground">
                      Escolha como este produto ou serviço será apresentado ao cliente.
                    </p>
                  </div>
                  <ToggleRow
                    label="Permitir botão Comprar"
                    checked={form.purchase_enabled}
                    onChange={(value) => setForm({ ...form, purchase_enabled: value })}
                  />
                  <ToggleRow
                    label="Permitir escolha de quantidade"
                    checked={form.quantity_enabled}
                    onChange={(value) => setForm({ ...form, quantity_enabled: value })}
                  />
                  <ToggleRow
                    label="Exibir preço para o cliente"
                    checked={form.price_visible}
                    onChange={(value) => setForm({ ...form, price_visible: value })}
                  />
                  <ToggleRow
                    label='Exibir "A partir de" antes do preço'
                    checked={form.show_price_from}
                    onChange={(value) => setForm({ ...form, show_price_from: value })}
                  />
                  {form.show_price_from ? (
                    <p className="text-xs text-muted-foreground">
                      O cliente verá, por exemplo, “A partir de R$ 150,00”.
                    </p>
                  ) : null}
                  <ToggleRow
                    label="Permitir Fazer orçamento"
                    checked={form.quote_enabled}
                    onChange={(value) => setForm({ ...form, quote_enabled: value })}
                  />
                  {!form.price_visible ? (
                    <p className="text-xs text-amber-700 dark:text-amber-300">
                      Ideal para serviços sob orçamento. Ative “Fazer orçamento” para o cliente
                      entrar em contato pelo WhatsApp.
                    </p>
                  ) : null}
                </div>
              ) : null}
              <div className="space-y-1.5">
                <Label>Categoria</Label>
                <Select
                  value={form.category_id}
                  onValueChange={(v) => setForm({ ...form, category_id: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sem categoria</SelectItem>
                    {(categories ?? []).map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        {stripEmoji(category.name)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {isFashionProductModule(form.module) ? (
                <>
                  <div className="space-y-3 rounded-lg border border-primary/20 bg-primary/5 p-3">
                    <div>
                      <p className="text-sm font-semibold">Preferências gerais desta loja</p>
                      <p className="text-xs text-muted-foreground">
                        Estas opções valem para a loja inteira, não apenas para este produto.
                      </p>
                    </div>
                    <ToggleRow
                      label="Vender roupas"
                      checked={clothingSettings?.sell_clothing ?? true}
                      onChange={(value) => void updateClothingSetting("sell_clothing", value)}
                    />
                    <ToggleRow
                      label="Vender acessórios"
                      checked={clothingSettings?.sell_accessories ?? false}
                      onChange={(value) => void updateClothingSetting("sell_accessories", value)}
                    />
                    <ToggleRow
                      label="Vender calçados"
                      checked={clothingSettings?.sell_shoes ?? false}
                      onChange={(value) => void updateClothingSetting("sell_shoes", value)}
                    />
                  </div>
                  <div className="space-y-3 rounded-lg border p-3">
                    <div>
                      <p className="text-sm font-semibold">Atributos deste produto</p>
                      <p className="text-xs text-muted-foreground">
                        Ative somente os campos úteis. Marca usa o cadastro existente; modelo e
                        coleção são opcionais.
                      </p>
                    </div>
                    <ToggleRow
                      label="Usar marca"
                      checked={form.brand_enabled}
                      onChange={(value) => setForm({ ...form, brand_enabled: value })}
                    />
                    {form.brand_enabled ? (
                      <div className="space-y-1.5">
                        <Label htmlFor="fashion-brand">Marca (opcional)</Label>
                        <Input
                          id="fashion-brand"
                          list="fashion-brand-suggestions"
                          placeholder="Digite ou escolha uma sugestão"
                          value={form.brand}
                          onChange={(event) => setForm({ ...form, brand: event.target.value })}
                        />
                        <datalist id="fashion-brand-suggestions">
                          {FASHION_BRAND_SUGGESTIONS.map((brand) => (
                            <option key={brand} value={brand} />
                          ))}
                        </datalist>
                      </div>
                    ) : null}
                    <ToggleRow
                      label="Usar modelo"
                      checked={form.model_enabled}
                      onChange={(value) => setForm({ ...form, model_enabled: value })}
                    />
                    {form.model_enabled ? (
                      <div className="space-y-1.5">
                        <Label htmlFor="fashion-model">Modelo (opcional)</Label>
                        <Input
                          id="fashion-model"
                          placeholder="Ex.: Cropped, Classic, Air Max 90"
                          value={form.model}
                          onChange={(event) => setForm({ ...form, model: event.target.value })}
                        />
                      </div>
                    ) : null}
                    <ToggleRow
                      label="Usar coleção"
                      checked={form.collection_enabled}
                      onChange={(value) => setForm({ ...form, collection_enabled: value })}
                    />
                    {form.collection_enabled ? (
                      <div className="space-y-1.5">
                        <Label htmlFor="fashion-collection">Coleção (opcional)</Label>
                        <Input
                          id="fashion-collection"
                          list="fashion-collection-suggestions"
                          placeholder="Digite ou escolha uma sugestão"
                          value={form.collection}
                          onChange={(event) => setForm({ ...form, collection: event.target.value })}
                        />
                        <datalist id="fashion-collection-suggestions">
                          {clothingCollectionOptions.map((collection) => (
                            <option key={collection} value={collection} />
                          ))}
                        </datalist>
                      </div>
                    ) : null}
                    <ToggleRow
                      label="Produto personalizado sob encomenda"
                      checked={form.is_customized}
                      onChange={(value) => setForm({ ...form, is_customized: value })}
                    />
                  </div>
                </>
              ) : null}
              {form.module === "joias" || jewelryOnly ? (
                <div className="space-y-3 rounded-xl border border-amber-300/60 bg-gradient-to-br from-amber-50/70 to-background p-4 dark:border-amber-900/60 dark:from-amber-950/20">
                  <div>
                    <p className="font-semibold">Detalhes da joia</p>
                    <p className="text-xs text-muted-foreground">
                      Material, banho, cor e pedra são opcionais.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {(
                      [
                        ["jewelry_material", "Material", "Ouro, prata, aço"],
                        ["jewelry_plating", "Banho", "Ouro 18K, ródio"],
                        ["jewelry_color", "Cor", "Dourado, rosé"],
                        ["jewelry_stone", "Pedra", "Zircônia, pérola"],
                      ] as const
                    ).map(([field, label, placeholder]) => (
                      <div key={field} className="space-y-1.5">
                        <Label>{label}</Label>
                        <Input
                          placeholder={placeholder}
                          value={form[field]}
                          onChange={(event) => setForm({ ...form, [field]: event.target.value })}
                        />
                      </div>
                    ))}
                  </div>
                  <ToggleRow
                    label="Exibir nos Lançamentos"
                    checked={form.jewelry_is_new_release}
                    onChange={(value) => setForm({ ...form, jewelry_is_new_release: value })}
                  />
                  <ToggleRow
                    label="Ativar oferta"
                    checked={form.jewelry_offer_active}
                    onChange={(value) => setForm({ ...form, jewelry_offer_active: value })}
                  />
                  {form.jewelry_offer_active ? (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label>Preço original</Label>
                        <Input
                          inputMode="decimal"
                          value={form.jewelry_original_price}
                          onChange={(event) =>
                            setForm({ ...form, jewelry_original_price: event.target.value })
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Preço promocional</Label>
                        <Input
                          inputMode="decimal"
                          value={form.jewelry_offer_price}
                          onChange={(event) =>
                            setForm({ ...form, jewelry_offer_price: event.target.value })
                          }
                        />
                      </div>
                      <div className="col-span-2 space-y-1.5">
                        <Label>Validade (opcional)</Label>
                        <Input
                          type="date"
                          value={form.jewelry_offer_expires_at}
                          onChange={(event) =>
                            setForm({ ...form, jewelry_offer_expires_at: event.target.value })
                          }
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </CollapsibleSection>
            {form.module === "calcados" ? (
              <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/50 p-3 dark:border-amber-900 dark:bg-amber-950/20">
                <p className="text-sm font-semibold">Dados do Calçado</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="shoe-brand-input">Marca</Label>
                    <Input
                      id="shoe-brand-input"
                      list="shoe-brand-suggestions"
                      placeholder="Digite ou escolha uma sugestão"
                      value={manualShoeBrand}
                      onChange={(event) => {
                        const value = event.target.value;
                        const matchedBrand = (shoeBrands ?? []).find(
                          (brand) =>
                            brand.name.toLocaleLowerCase("pt-BR") ===
                            value.trim().toLocaleLowerCase("pt-BR"),
                        );
                        setManualShoeBrand(value);
                        setForm({
                          ...form,
                          shoe_brand_id: matchedBrand?.id ?? "none",
                          shoe_model_id: "none",
                        });
                        setManualShoeModel("");
                      }}
                    />
                    <datalist id="shoe-brand-suggestions">
                      {(shoeBrands ?? []).map((brand) => (
                        <option key={brand.id} value={brand.name} />
                      ))}
                    </datalist>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="shoe-model-input">Modelo</Label>
                    <Input
                      id="shoe-model-input"
                      list="shoe-model-suggestions"
                      placeholder="Digite ou escolha uma sugestão"
                      value={manualShoeModel}
                      onChange={(event) => {
                        const value = event.target.value;
                        const matchedModel = (shoeModels ?? []).find(
                          (model) =>
                            model.name.toLocaleLowerCase("pt-BR") ===
                            value.trim().toLocaleLowerCase("pt-BR"),
                        );
                        setManualShoeModel(value);
                        const matchedBrand = matchedModel
                          ? (shoeBrands ?? []).find((brand) => brand.id === matchedModel.brand_id)
                          : undefined;
                        if (matchedBrand) setManualShoeBrand(matchedBrand.name);
                        setForm({
                          ...form,
                          shoe_brand_id: matchedBrand?.id ?? form.shoe_brand_id,
                          shoe_model_id: matchedModel?.id ?? "none",
                        });
                      }}
                    />
                    <datalist id="shoe-model-suggestions">
                      {(shoeModels ?? []).map((model) => (
                        <option key={model.id} value={model.name} />
                      ))}
                    </datalist>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Novas marcas e modelos digitados ficam salvos como sugestões para os próximos
                  cadastros.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Tamanho</Label>
                    <Input
                      value={form.shoe_size}
                      placeholder="BR 38 ou personalizado"
                      onChange={(e) => setForm({ ...form, shoe_size: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Cor</Label>
                    <Input
                      value={form.shoe_color}
                      placeholder="Ex.: Preto"
                      onChange={(e) => setForm({ ...form, shoe_color: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Gênero</Label>
                    <Select
                      value={form.shoe_gender}
                      onValueChange={(value) => setForm({ ...form, shoe_gender: value })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {["Masculino", "Feminino", "Unissex", "Infantil", "Juvenil"].map(
                          (value) => (
                            <SelectItem key={value} value={value.toLowerCase()}>
                              {value}
                            </SelectItem>
                          ),
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Tipo</Label>
                    <Select
                      value={form.shoe_authenticity}
                      onValueChange={(value) =>
                        setForm({ ...form, shoe_authenticity: value as "original" | "replica" })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="original">Original</SelectItem>
                        <SelectItem value="replica">Réplica</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  O Vitrini registra a declaração do vendedor e não autentica automaticamente.{" "}
                  {form.shoe_authenticity === "original"
                    ? "A declaração de originalidade é responsabilidade do vendedor."
                    : "Informe corretamente a natureza do produto e observe a legislação aplicável."}
                </p>
              </div>
            ) : null}
            {sportsCatalogEnabled && store?.plan === "pro" && sportsNodes?.length ? (
              <div className="space-y-1.5 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-900 dark:bg-emerald-950/20">
                <Label>Classificação esportiva</Label>
                <Select value={sportsNodeId} onValueChange={setSportsNodeId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sem classificação esportiva" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sem classificação esportiva</SelectItem>
                    {sportsNodes.map((node) => (
                      <SelectItem key={node.id} value={node.id}>
                        {node.parent_id ? "↳ " : ""}
                        {node.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  O produto continua usando as categorias e o fluxo de pedidos atuais.
                </p>
              </div>
            ) : null}
            {sportsCatalogEnabled && store?.plan === "pro" && sportsCollections?.length ? (
              <div className="space-y-1.5">
                <Label>Coleção esportiva</Label>
                <Select value={sportsCollectionId} onValueChange={setSportsCollectionId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sem coleção" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sem coleção</SelectItem>
                    {sportsCollections.map((collection) => (
                      <SelectItem key={collection.id} value={collection.id}>
                        {collection.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            {sportsCatalogEnabled && store?.plan === "pro" ? (
              <div className="space-y-3 rounded-lg border border-border p-3">
                <p className="text-sm font-semibold">Catálogo esportivo</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Tipo</Label>
                    <Select
                      value={form.sports_product_type}
                      onValueChange={(value) => setForm({ ...form, sports_product_type: value })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Sem tipo</SelectItem>
                        {[
                          "Camisa",
                          "Camiseta",
                          "Regata",
                          "Bermuda",
                          "Calça",
                          "Agasalho",
                          "Moletom",
                          "Boné",
                          "Meia",
                          "Chuteira",
                          "Bolsa",
                          "Mochila",
                          "Bola",
                          "Acessórios",
                          "Personalizado",
                          "Outros",
                        ].map((type) => (
                          <SelectItem key={type} value={type}>
                            {type}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Público</Label>
                    <Select
                      value={form.sports_audience}
                      onValueChange={(value) => setForm({ ...form, sports_audience: value })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Sem público</SelectItem>
                        {["Masculino", "Feminino", "Unissex", "Infantil", "Juvenil"].map(
                          (audience) => (
                            <SelectItem key={audience} value={audience}>
                              {audience}
                            </SelectItem>
                          ),
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <ToggleRow
                  label="Retrô"
                  checked={form.sports_is_retro}
                  onChange={(value) => setForm({ ...form, sports_is_retro: value })}
                />
                <ToggleRow
                  label="Lançamento"
                  checked={form.sports_is_new_release}
                  onChange={(value) => setForm({ ...form, sports_is_new_release: value })}
                />
                <ToggleRow
                  label="Produto personalizado"
                  checked={form.sports_is_customized}
                  onChange={(value) => setForm({ ...form, sports_is_customized: value })}
                />
                <ToggleRow
                  label="Oferta"
                  checked={form.sports_offer_active}
                  onChange={(value) => setForm({ ...form, sports_offer_active: value })}
                />
                {form.sports_offer_active ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Preço original</Label>
                      <Input
                        inputMode="decimal"
                        value={form.sports_original_price}
                        onChange={(e) =>
                          setForm({ ...form, sports_original_price: e.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Preço promocional</Label>
                      <Input
                        inputMode="decimal"
                        value={form.sports_offer_price}
                        onChange={(e) => setForm({ ...form, sports_offer_price: e.target.value })}
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
            <CollapsibleSection
              title="Fotos do produto"
              description="Anexe imagens ou tire uma foto com a câmera do celular"
              icon={<ImageIcon className="size-4" />}
            >
              <ProductPhotos
                paths={photos}
                onChange={setPhotos}
                onUploadingChange={setUploadingPhoto}
              />
            </CollapsibleSection>

            <div className="space-y-3 rounded-lg border border-border p-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Variações</p>
                  <p className="text-xs text-muted-foreground">
                    Ex.: tamanhos, volumes, sabores ou cores com preço e estoque próprios.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  aria-label="Adicionar variação"
                  title={
                    optionGroups.length > 0
                      ? "Adicionar uma variação personalizada; as combinações atuais ficarão editáveis"
                      : undefined
                  }
                  onClick={addVariant}
                >
                  <Plus className="size-4" />
                  Adicionar
                </Button>
              </div>
              {isFashionProductModule(form.module) &&
              optionGroups.some((option) => option.name === "Cor" || option.name === "Tamanho") ? (
                <div className="space-y-3 rounded-md bg-muted/40 p-3">
                  <p className="text-sm font-medium">Opções pré-selecionadas</p>
                  <p className="text-xs text-muted-foreground">
                    Marque os tamanhos e as cores que você vende. Ao editar, combinações mantidas
                    preservam preço e estoque.
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Preencha o preço e o estoque de cada combinação; variações com estoque zero não
                    poderão ser compradas.
                  </p>
                  <div className="space-y-1.5 rounded-md border bg-background p-3">
                    <Label>Escolher cor predefinida (opcional)</Label>
                    <Select value={colorPresetSelection} onValueChange={chooseFashionColor}>
                      <SelectTrigger>
                        <SelectValue placeholder="Sem cor" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Sem cor</SelectItem>
                        {colorPresetSelection === "multiple" ? (
                          <SelectItem value="multiple" disabled>
                            Várias cores selecionadas abaixo
                          </SelectItem>
                        ) : null}
                        {clothingColorOptions.map((color) => (
                          <SelectItem key={color} value={color}>
                            {color}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      A cor é opcional. Escolher aqui deixa uma cor selecionada; para usar várias,
                      marque as cores desejadas logo abaixo.
                    </p>
                  </div>
                  {[
                    { name: "Cor", values: clothingColorOptions },
                    { name: "Tamanho", values: clothingSizeOptions },
                  ].map((group) => (
                    <fieldset key={group.name} className="space-y-2">
                      <legend className="text-xs font-medium">{group.name}</legend>
                      <div className="flex flex-wrap gap-x-4 gap-y-2">
                        {group.values.map((value) => {
                          const checked = Boolean(
                            optionGroups
                              .find((option) => option.name === group.name)
                              ?.values.includes(value),
                          );
                          return (
                            <label
                              key={value}
                              className="inline-flex cursor-pointer items-center gap-2 text-sm"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleFashionOption(group.name, value)}
                                className="size-4 accent-primary"
                              />
                              {value}
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  ))}
                </div>
              ) : null}
              {!editing && isFashionProductModule(form.module) && optionGroups.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Modo manual: as combinações existentes foram mantidas como variações editáveis.
                </p>
              ) : null}
              {variants.length && optionGroups.length === 0 ? (
                <div className="space-y-1.5">
                  <Label>Nome do grupo</Label>
                  <Input
                    value={optionName}
                    onChange={(e) => setOptionName(e.target.value)}
                    placeholder="Tamanho"
                  />
                </div>
              ) : null}
              {variants.map((variant, index) => (
                <div
                  key={index}
                  className="grid grid-cols-2 gap-2 rounded-lg border p-2 sm:grid-cols-[minmax(0,1fr)_minmax(90px,0.7fr)_minmax(125px,0.9fr)_auto] sm:items-end"
                >
                  <div className="col-span-2 space-y-2 sm:col-span-1">
                    <Input
                      placeholder="Opção"
                      value={variant.label}
                      disabled={optionGroups.length > 0}
                      onChange={(e) => {
                        const next = [...variants];
                        next[index] = { ...variant, label: e.target.value };
                        setVariants(next);
                      }}
                    />
                    <Input
                      placeholder="SKU (opcional)"
                      title="Código interno para identificar a variação."
                      aria-label="SKU opcional: código interno da variação"
                      value={variant.sku}
                      onChange={(e) => {
                        const next = [...variants];
                        next[index] = { ...variant, sku: e.target.value };
                        setVariants(next);
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`variant-price-${index}`} className="text-xs">
                      Preço (R$)
                    </Label>
                    <Input
                      id={`variant-price-${index}`}
                      placeholder="0,00"
                      aria-label={`Preço em reais da variação ${variant.label || index + 1}`}
                      inputMode="decimal"
                      value={variant.price}
                      onChange={(e) => {
                        const next = [...variants];
                        next[index] = { ...variant, price: e.target.value };
                        setVariants(next);
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`variant-stock-${index}`} className="text-xs">
                      Quantidade em estoque
                    </Label>
                    <Input
                      id={`variant-stock-${index}`}
                      placeholder="0 un."
                      aria-label={`Quantidade em estoque da variação ${variant.label || index + 1}`}
                      inputMode="numeric"
                      value={variant.stock}
                      onChange={(e) => {
                        const next = [...variants];
                        next[index] = { ...variant, stock: e.target.value };
                        setVariants(next);
                      }}
                    />
                  </div>
                  <label
                    className="col-span-1 inline-flex items-center gap-1 text-xs text-muted-foreground sm:col-span-1"
                    title="Imagem própria da variação"
                  >
                    <CategoryImagePreview path={variant.image_url} />
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void uploadVariantImage(index, file);
                        e.currentTarget.value = "";
                      }}
                    />
                  </label>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="col-span-1 justify-self-end sm:col-span-1"
                    aria-label="Remover variação"
                    onClick={() => removeVariant(index)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
            </div>

            <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-3">
              {canOwnerEnableProductDelivery(form.module) || marmitariaOnly ? (
                <ToggleRow
                  label={
                    form.module === "marmitaria" || marmitariaOnly
                      ? "Habilitar entrega neste produto (solicita CEP e endereço)"
                      : "Permitir entrega para este produto"
                  }
                  checked={form.delivery_enabled}
                  onChange={(v) => setForm({ ...form, delivery_enabled: v })}
                />
              ) : null}
              {canOwnerEnableProductDelivery(form.module) && form.module !== "marmitaria" ? (
                <p className="text-xs text-muted-foreground">
                  Se desativada em algum item do carrinho, a entrega não estará disponível para o
                  pedido inteiro.
                </p>
              ) : null}
              <ToggleRow
                label="Disponibilizar para encomenda"
                checked={form.order_enabled}
                onChange={(v) => setForm({ ...form, order_enabled: v })}
              />
              {form.order_enabled ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Preço por unidade (R$)</Label>
                      <Input
                        inputMode="decimal"
                        value={form.order_unit_price}
                        onChange={(e) => setForm({ ...form, order_unit_price: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Quantidade mínima</Label>
                      <Input
                        inputMode="numeric"
                        value={form.order_min_quantity}
                        onChange={(e) => setForm({ ...form, order_min_quantity: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Quantidade máxima</Label>
                      <Input
                        inputMode="numeric"
                        value={form.order_max_quantity}
                        onChange={(e) => setForm({ ...form, order_max_quantity: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Prazo de produção</Label>
                      <Input
                        placeholder="Ex.: 7 dias úteis"
                        value={form.order_lead_time}
                        onChange={(e) => setForm({ ...form, order_lead_time: e.target.value })}
                      />
                    </div>
                  </div>
                  <Textarea
                    rows={2}
                    placeholder="Observações: cores, tamanhos, sabores..."
                    value={form.order_notes}
                    onChange={(e) => setForm({ ...form, order_notes: e.target.value })}
                  />
                  <ToggleRow
                    label="Ativar preço progressivo por quantidade"
                    checked={form.order_progressive_pricing}
                    onChange={(v) => setForm({ ...form, order_progressive_pricing: v })}
                  />
                  {form.order_progressive_pricing ? (
                    <div className="space-y-2">
                      {orderTiers.map((tier, index) => (
                        <div key={index} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                          <Input
                            placeholder="A partir de"
                            inputMode="numeric"
                            value={tier.minQuantity}
                            onChange={(e) =>
                              setOrderTiers(
                                orderTiers.map((item, i) =>
                                  i === index ? { ...item, minQuantity: e.target.value } : item,
                                ),
                              )
                            }
                          />
                          <Input
                            placeholder="Preço/unidade"
                            inputMode="decimal"
                            value={tier.unitPrice}
                            onChange={(e) =>
                              setOrderTiers(
                                orderTiers.map((item, i) =>
                                  i === index ? { ...item, unitPrice: e.target.value } : item,
                                ),
                              )
                            }
                          />
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => setOrderTiers(orderTiers.filter((_, i) => i !== index))}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      ))}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setOrderTiers([...orderTiers, { minQuantity: "", unitPrice: "" }])
                        }
                      >
                        <Plus className="mr-1 size-4" /> Adicionar faixa
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            <ToggleRow
              label="Disponível para venda"
              checked={form.is_available}
              onChange={(v) => setForm({ ...form, is_available: v })}
            />
            <div className="space-y-1.5">
              <ToggleRow
                label="Marcar como esgotado manualmente"
                checked={form.manual_sold_out}
                onChange={(v) => setForm({ ...form, manual_sold_out: v })}
              />
              <p className="text-xs text-muted-foreground">
                Mostra “Esgotado” na vitrine pública sem alterar a quantidade cadastrada no estoque.
              </p>
            </div>
            <div className="space-y-1.5">
              <ToggleRow
                label="Controlar estoque"
                checked={form.track_stock}
                onChange={(v) => setForm({ ...form, track_stock: v })}
              />
              <p className="text-xs text-muted-foreground">
                {form.track_stock
                  ? "Com estoque controlado, o produto aparece como Esgotado quando o saldo chega a zero; em produtos com variações, o estado considera o estoque das opções disponíveis."
                  : "Com o controle desligado, o saldo numérico não bloqueia a compra. Produtos sem controle de estoque não são marcados automaticamente como esgotados."}
              </p>
            </div>
            <ToggleRow
              label="Destacar na vitrine"
              checked={form.is_featured}
              onChange={(v) => setForm({ ...form, is_featured: v })}
            />
            <ToggleRow
              label="Ocultar da vitrine"
              checked={form.is_hidden}
              onChange={(v) => setForm({ ...form, is_hidden: v })}
            />
          </div>

          <DialogFooter>
            <Button className="w-full" disabled={saving || uploadingPhoto} onClick={save}>
              {saving ? "Salvando..." : uploadingPhoto ? "Aguardando foto..." : "Salvar produto"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  if (embedded) return renderProductDialog();

  if ((jewelryOnly || currentCategoryModule() === "joias") && store && store.plan !== "pro") {
    return (
      <AppShell title="Joias e Semijoias" description="Loja especializada do catálogo Premium">
        <div className="surface mx-auto mt-8 max-w-xl p-8 text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-amber-500/10 text-3xl">
            🔒
          </div>
          <h2 className="mt-4 text-2xl font-bold">Recurso exclusivo PRO</h2>
          <p className="mx-auto mt-2 max-w-md text-muted-foreground">
            Crie uma loja especializada em joias e semijoias com categorias prontas, personalização
            completa e uma vitrine profissional.
          </p>
          <Button className="mt-5" asChild>
            <Link to="/assinatura">Conhecer o Vitrini PRO</Link>
          </Button>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Produtos"
      description={`${products?.length ?? 0} produto(s) na sua vitrine`}
      action={
        <div className="flex min-w-0 shrink-0 flex-wrap justify-end gap-1.5">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setSmartText("");
              setSmartSuggestion(null);
              setSmartOpen(true);
            }}
            aria-label="Cadastro inteligente"
          >
            <Sparkles className="size-4 sm:mr-1.5" />
            <span className="hidden sm:inline">Cadastro rápido</span>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <Link to="/produtos-ia" aria-label="Cadastrar com IA">
              <Camera className="size-4 sm:mr-1.5" />
              <span className="hidden sm:inline">Cadastrar com IA</span>
            </Link>
          </Button>
          <Button
            size="sm"
            onClick={startProductCreation}
            aria-label={
              guidedProductFlowEligible ? "Adicionar produto" : "Cadastrar produto manualmente"
            }
          >
            <Plus className="size-4 sm:mr-1.5" />
            <span className="whitespace-nowrap">
              {guidedProductFlowEligible ? (
                "Adicionar produto"
              ) : (
                <span className="hidden sm:inline">Manual</span>
              )}
            </span>
          </Button>
        </div>
      }
    >
      {limitReached ? (
        <div className="surface mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm">
            Você atingiu o limite de {FREE_PLAN_PRODUCT_LIMIT} produtos do plano Básica.
          </p>
          <Button size="sm" asChild>
            <Link to="/assinatura">Assinar o Pro</Link>
          </Button>
        </div>
      ) : null}

      <CollapsibleSection
        title="Categorias"
        description={`${categories?.length ?? 0} ${(categories?.length ?? 0) === 1 ? "categoria" : "categorias"}`}
        className="mb-4"
      >
        <div className="space-y-2">
          {(categories ?? []).map((category, index) => {
            const active = category.is_active !== false;
            const siblings = (categories ?? []).filter(
              (item) => item.module === category.module && item.is_active !== false,
            );
            return (
              <div
                key={category.id}
                className={`flex flex-wrap items-center gap-2 rounded-xl border p-2 ${active ? "" : "opacity-60"}`}
              >
                <CategoryImagePreview path={category.image_url} />
                {editingCategoryId === category.id ? (
                  <Input
                    className="min-w-36 flex-1"
                    autoFocus
                    value={editingCategoryName}
                    onChange={(event) => setEditingCategoryName(event.target.value)}
                  />
                ) : (
                  <button
                    type="button"
                    className={`min-w-36 flex-1 text-left text-sm font-medium ${active ? "" : "line-through"}`}
                    onClick={() => void toggleCategory(category)}
                  >
                    {stripEmoji(category.name)}
                    {active ? " ✓" : " · desativada"}
                  </button>
                )}
                <div className="flex items-center gap-1">
                  {editingCategoryId === category.id ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void saveCategoryName(category.id)}
                      >
                        Salvar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingCategoryId(null)}
                      >
                        Cancelar
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        title="Renomear"
                        onClick={() => {
                          setEditingCategoryId(category.id);
                          setEditingCategoryName(category.name);
                        }}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <label
                        className="inline-flex size-9 cursor-pointer items-center justify-center rounded-md hover:bg-muted"
                        title="Alterar imagem"
                      >
                        <ImageIcon className="size-4" />
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          disabled={categoryImageUploading === category.id}
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (file) void uploadCategoryImage(category.id, file);
                            event.currentTarget.value = "";
                          }}
                        />
                      </label>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        title="Mover para cima"
                        disabled={!active || index === 0}
                        onClick={() => void moveCategory(category, -1)}
                      >
                        ↑
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        title="Mover para baixo"
                        disabled={!active || index >= siblings.length - 1}
                        onClick={() => void moveCategory(category, 1)}
                      >
                        ↓
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        title="Excluir categoria"
                        onClick={() => void removeCategory(category)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
          {!categories?.length ? (
            <p className="text-xs text-muted-foreground">Nenhuma categoria criada.</p>
          ) : null}
        </div>
        <div className="mt-3 flex gap-2">
          <Input
            placeholder="Nova categoria"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
          />
          <Button variant="outline" onClick={addCategory}>
            Adicionar
          </Button>
        </div>
      </CollapsibleSection>

      {isConfectioneryStore &&
      (missingConfectioneryProductCount > 0 ||
        missingConfectioneryCategoryCount > 0 ||
        failedConfectioneryStoreId === store?.id ||
        seedingConfectioneryCatalog) ? (
        <div className="surface mb-3 flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="text-sm font-semibold">Catálogo inicial incompleto</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {missingConfectioneryProductCount > 0
                ? `Faltam ${missingConfectioneryProductCount} sabores pré-cadastrados nesta loja. Eles serão adicionados como rascunhos ocultos, sem preço definido.`
                : missingConfectioneryCategoryCount > 0
                  ? `Faltam ${missingConfectioneryCategoryCount} categorias do catálogo nesta loja.`
                  : "A preparação do catálogo não foi concluída. Tente novamente."}
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={seedingConfectioneryCatalog}
            onClick={() => {
              if (store) void ensureConfectioneryCatalog(store.id);
            }}
          >
            {seedingConfectioneryCatalog
              ? "Preparando catálogo..."
              : failedConfectioneryStoreId === store?.id
                ? "Tentar novamente"
                : "Completar catálogo"}
          </Button>
        </div>
      ) : null}

      {isPremiumConfectioneryStore ? (
        <div className="surface mb-3 flex flex-wrap items-center gap-3 p-3">
          <Label htmlFor="confectionery-product-stock-filter">Filtrar produtos</Label>
          <Select
            value={confectioneryStockFilter}
            onValueChange={(value) => setConfectioneryStockFilter(value as ProductStockFilter)}
          >
            <SelectTrigger id="confectionery-product-stock-filter" className="w-full sm:w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="available">Disponíveis</SelectItem>
              <SelectItem value="unavailable">Indisponíveis</SelectItem>
              <SelectItem value="sold_out">Sem estoque</SelectItem>
            </SelectContent>
          </Select>
          <span className="text-xs text-muted-foreground">
            Produtos com estoque aparecem antes dos esgotados.
          </span>
        </div>
      ) : null}

      <div className="space-y-3">
        {displayedProducts.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            stockLowThreshold={stockLowThreshold}
            onEdit={() => openEdit(product)}
            onRemove={() => remove(product)}
            onToggle={(field) => toggle(product, field)}
          />
        ))}
        {!products?.length ? (
          <div className="surface p-10 text-center text-sm text-muted-foreground">
            Você ainda não cadastrou produtos.
          </div>
        ) : isPremiumConfectioneryStore && !displayedProducts.length ? (
          <div className="surface p-6 text-center text-sm text-muted-foreground">
            Nenhum produto corresponde a este filtro.
          </div>
        ) : null}
      </div>

      <Dialog open={guidedOpen} onOpenChange={setGuidedOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>O que você deseja cadastrar?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Escolha o tipo e mostraremos somente as informações relevantes para esta loja.
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {(jewelryOnly || getStoreNicheModule(store?.category) === "joias"
              ? [
                  ["💍", "Anel"],
                  ["💎", "Aliança"],
                  ["📿", "Colar"],
                  ["⛓️", "Corrente"],
                  ["✨", "Brinco"],
                  ["🔗", "Pulseira"],
                  ["💎", "Pingente"],
                  ["👑", "Conjunto"],
                  ["🎁", "Outro"],
                ]
              : shoesOnly
                ? [
                    ["👟", "Tênis"],
                    ["👢", "Botas"],
                    ["👞", "Sapatos"],
                    ["🩴", "Sandálias"],
                    ["🥿", "Sapatilhas"],
                    ["🧒", "Infantil"],
                    ["⚽", "Esportivos"],
                    ["🎯", "Personalizados"],
                  ]
                : cafeteriaOnly
                  ? [
                      ["☕", "Café"],
                      ["🥛", "Cappuccino"],
                      ["🥟", "Empada"],
                      ["🥐", "Pastel Assado"],
                      ["🥧", "Tortinha"],
                      ["🍰", "Bolo"],
                      ["🍪", "Doce"],
                      ["🥤", "Bebida"],
                      ["⭐", "Combo"],
                    ]
                  : informaticaOnly
                    ? [
                        ["🛠️", "Formatação"],
                        ["💾", "Backup"],
                        ["📦", "Instalação de programas"],
                        ["⚡", "Upgrade para SSD"],
                        ["🧰", "Montagem e manutenção"],
                        ["🌐", "Redes e Wi-Fi"],
                        ["🖥️", "Criação de sites"],
                        ["🚀", "SaaS sob medida"],
                        ["📊", "Planilha inteligente"],
                        ["🧩", "Peças e acessórios"],
                        ["🎧", "Suporte técnico"],
                        ["✨", "Outro serviço"],
                      ]
                    : trainingOnly
                      ? [
                          ["👕", "Camiseta de treino"],
                          ["💨", "Camiseta Dry Fit"],
                          ["🏃", "Regata"],
                          ["👚", "Top"],
                          ["🩳", "Shorts"],
                          ["🦵", "Legging"],
                          ["🏋️", "Conjunto Fitness"],
                          ["🎯", "Personalizado"],
                        ]
                      : [
                          ["👕", "Camisa"],
                          ["👚", "Blusa"],
                          ["👗", "Vestido"],
                          ["👖", "Calça"],
                          ["🩳", "Shorts"],
                          ["🧥", "Jaqueta"],
                          ["🧶", "Moletom"],
                          ["✨", "Personalizado"],
                        ]
            )
              .map(([icon, label]) => [icon ?? "", label ?? ""] as const)
              .map(([icon, label]) => (
                <button
                  key={label}
                  type="button"
                  className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl border p-2 text-center text-sm transition hover:border-primary hover:bg-primary/5"
                  onClick={() => {
                    setGuidedType(label);
                    const module =
                      jewelryOnly || getStoreNicheModule(store?.category) === "joias"
                        ? "joias"
                        : cafeteriaOnly
                          ? "cafeteria"
                          : marmitariaOnly
                            ? "marmitaria"
                            : informaticaOnly
                              ? "informatica"
                              : shoesOnly
                                ? "calcados"
                                : sportsOnly
                                  ? "roupas_esportivas"
                                  : trainingOnly
                                    ? "roupas_treino"
                                    : currentCategoryModule();
                    const jewelryCategoryByType: Record<string, string> = {
                      Anel: "aneis",
                      Aliança: "aliancas",
                      Colar: "colares",
                      Corrente: "correntes",
                      Brinco: "brincos",
                      Pulseira: "pulseiras",
                      Pingente: "pingentes",
                      Conjunto: "conjuntos",
                    };
                    const normalizeCategory = (value: string) =>
                      value
                        .normalize("NFD")
                        .replace(/[\u0300-\u036f]/g, "")
                        .toLocaleLowerCase("pt-BR");
                    const matchingCategory = categories?.find((category) => {
                      const target = module === "joias" ? jewelryCategoryByType[label] : label;
                      return Boolean(
                        target &&
                        normalizeCategory(category.name).includes(normalizeCategory(target)),
                      );
                    });
                    const serviceDefaults = getGuidedServiceDefaults(module, label);
                    setForm({
                      ...emptyForm,
                      module,
                      name: module === "joias" || module === "informatica" ? label : "",
                      description: getGuidedDescription(module, label),
                      price: serviceDefaults.price,
                      service_estimated_time: serviceDefaults.time,
                      category_id: matchingCategory?.id ?? "none",
                      sports_product_type:
                        module === "joias" || module === "informatica" ? "none" : label,
                    });
                    setEditing(null);
                    setVariants([]);
                    setOrderTiers([]);
                    setPhotos([]);
                    setGuidedOpen(false);
                    setOpen(true);
                  }}
                >
                  {icon}
                  <span>{label}</span>
                </button>
              ))}
          </div>
          <div className="flex justify-end">
            <Button
              variant="outline"
              onClick={() => {
                setGuidedOpen(false);
                openNew();
              }}
            >
              Cadastrar manualmente
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={guidedProductOpen} onOpenChange={setGuidedProductOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Adicionar produto à loja</DialogTitle>
          </DialogHeader>
          <ol className="grid grid-cols-3 gap-2 text-center text-xs">
            {[
              ["1", "Módulo"],
              ["2", "Categoria"],
              ["3", "Produto"],
            ].map(([step, label]) => (
              <li key={step} className="rounded-lg border bg-muted/40 px-2 py-2">
                <span className="font-semibold">
                  {step}. {label}
                </span>
              </li>
            ))}
          </ol>

          <div className="space-y-1.5 rounded-lg border border-primary/20 bg-primary/5 p-3">
            <Label>Módulo da loja</Label>
            <div className="rounded-md border bg-background px-3 py-2 text-sm font-medium">
              {getStoreModuleLabel(store?.category, guidedModule)}
            </div>
            <p className="text-xs text-muted-foreground">
              Definido pela loja/módulo que você acessou. Para outro módulo, volte a Lojas Premium e
              acesse-o primeiro.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label>2. Escolha uma categoria existente</Label>
            <Select
              value={guidedCategoryId}
              onValueChange={(value) => {
                setGuidedCategoryId(value);
                setGuidedProductId("");
                setGuidedManualName("");
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione a categoria" />
              </SelectTrigger>
              <SelectContent>
                {guidedCategories.map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    {stripEmoji(category.name)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!guidedCategories.length ? (
              <p className="text-xs text-muted-foreground">
                Não há categorias ativas neste módulo. Crie uma na seção Categorias e tente
                novamente.
              </p>
            ) : null}
          </div>

          <div className="space-y-3 rounded-lg border p-3">
            <div>
              <Label>3. Escolha um produto ou digite o nome</Label>
              <p className="mt-1 text-xs text-muted-foreground">
                Primeiro aparecem os produtos já cadastrados nesta categoria e loja. Para
                confeitaria e cafeteria, também há sugestões iniciais do catálogo; você pode digitar
                outro nome.
              </p>
            </div>
            <Select
              value={guidedProductId}
              disabled={!guidedCategoryId}
              onValueChange={(value) => {
                setGuidedProductId(value);
                setGuidedManualName("");
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione um produto cadastrado ou sugestão (opcional)" />
              </SelectTrigger>
              <SelectContent>
                {guidedCategoryProducts.map((product) => (
                  <SelectItem key={product.id} value={product.id}>
                    {product.name}
                    {product.is_hidden ? " · rascunho/oculto" : ""}
                  </SelectItem>
                ))}
                {guidedCatalogSuggestions.map((item) => (
                  <SelectItem
                    key={guidedCatalogOptionValue(item)}
                    value={guidedCatalogOptionValue(item)}
                  >
                    {item.name} · sugestão do catálogo
                  </SelectItem>
                ))}
                {guidedCategoryId &&
                !guidedCategoryProducts.length &&
                !guidedCatalogSuggestions.length ? (
                  <SelectItem value="__guided_no_products" disabled>
                    Sem opções cadastradas nesta categoria
                  </SelectItem>
                ) : null}
              </SelectContent>
            </Select>
            {guidedCatalogSuggestions.length ? (
              <p className="text-xs text-muted-foreground">
                Sugestões locais são apenas um ponto de partida. Elas serão abertas como rascunho
                oculto, sem preço nem compra ativos, para revisão da loja.
              </p>
            ) : null}
            {guidedCategoryId &&
            !guidedCategoryProducts.length &&
            !guidedCatalogSuggestions.length ? (
              <p className="text-xs text-muted-foreground">
                Ainda não há produtos cadastrados nesta categoria. Digite o nome abaixo para
                começar.
              </p>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="guided-product-name">Ou digite manualmente</Label>
              <Input
                id="guided-product-name"
                value={guidedManualName}
                disabled={!guidedCategoryId}
                placeholder="Nome do produto ou serviço"
                onChange={(event) => {
                  setGuidedManualName(event.target.value);
                  if (event.target.value) setGuidedProductId("");
                }}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setGuidedProductOpen(false)}>
              Cancelar
            </Button>
            <Button
              disabled={!guidedCategoryId || (!guidedProductId && !guidedManualName.trim())}
              onClick={continueGuidedProductCreation}
            >
              {guidedProductId.startsWith(guidedCatalogOptionPrefix)
                ? "Continuar com sugestão (rascunho)"
                : guidedProductId
                  ? "Abrir cadastro para editar"
                  : "Continuar para os detalhes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={internetOpen} onOpenChange={setInternetOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Buscar produto na Internet</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>O que você está procurando?</Label>
              <Textarea
                className="mt-1.5"
                rows={3}
                placeholder="Nike Air Force 1 branco, Camisa Flamengo 2026..."
                value={internetQuery}
                onChange={(event) => setInternetQuery(event.target.value)}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                A busca mostra sugestões. Você escolherá o resultado e revisará tudo antes de
                salvar.
              </p>
            </div>
            <Button
              disabled={internetSearching || internetQuery.trim().length < 2 || !store?.id}
              onClick={async () => {
                setInternetSearching(true);
                try {
                  const result = await discover({
                    data: { query: internetQuery, storeId: store!.id },
                  });
                  setInternetResults(result.results);
                  if (!result.results.length)
                    toast.info(
                      "Não encontramos uma correspondência confiável. Tente outra busca ou cadastre manualmente.",
                    );
                } catch {
                  toast.error("Não foi possível buscar agora. Tente novamente.");
                } finally {
                  setInternetSearching(false);
                }
              }}
            >
              {internetSearching ? "Buscando..." : "Buscar produto"}
            </Button>
            {internetResults.length ? (
              <div>
                <p className="mb-2 text-sm font-semibold">Encontramos estes produtos</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {internetResults.map((result) => (
                    <article key={result.id} className="rounded-xl border p-3">
                      <div className="flex gap-3">
                        {result.image ? (
                          <img
                            src={result.image}
                            alt=""
                            className="size-16 rounded-lg object-cover"
                          />
                        ) : (
                          <div className="flex size-16 shrink-0 items-center justify-center rounded-lg bg-muted text-2xl">
                            📦
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-medium">{result.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {result.category ?? "Categoria a confirmar"}
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Fonte: {result.sourceName}
                          </p>
                        </div>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-muted-foreground">Sugestão editável</span>
                        <Button
                          size="sm"
                          onClick={() => {
                            const suggestion = interpretProductText(
                              result.name,
                              currentCategoryModule(),
                            );
                            if (suggestion.module === "joias" && store?.plan !== "pro") {
                              toast.error("Joias e Semijoias é exclusivo do Vitrini PRO.");
                              return;
                            }
                            setEditing(null);
                            setImportedDiscovery(result);
                            setVariants([]);
                            setOrderTiers([]);
                            setPhotos(result.image ? [result.image] : []);
                            setForm({
                              ...emptyForm,
                              module: suggestion.module,
                              name: result.name,
                              description: result.description ?? "",
                              shoe_size: suggestion.size ?? "",
                              shoe_color: suggestion.color ?? "",
                              shoe_gender: suggestion.gender ?? "unissex",
                              shoe_authenticity: "original",
                            });
                            setManualShoeBrand("");
                            setManualShoeModel("");
                            setInternetOpen(false);
                            setOpen(true);
                            toast.success(
                              "Dados importados para revisão. Nada foi publicado automaticamente.",
                            );
                          }}
                        >
                          Usar este produto
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Imagens e informações encontradas na internet podem ter restrições de uso. Confira a
              fonte e prefira fotos próprias. O Vitrini não confirma autenticidade, preço ou
              autorização comercial.
            </p>
            <div className="flex justify-end">
              <Button
                variant="outline"
                onClick={() => {
                  setInternetOpen(false);
                  openNew();
                }}
              >
                Fazer manualmente
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={smartOpen} onOpenChange={setSmartOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Vamos cadastrar seu produto</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>O que você está vendendo?</Label>
              <Textarea
                className="mt-1.5"
                rows={3}
                autoFocus
                placeholder="Ex.: Nike Air Force 1 branco feminino 37"
                value={smartText}
                onChange={(event) => {
                  setSmartText(event.target.value);
                  setSmartSuggestion(null);
                }}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Escreva do seu jeito. O Vitrini vai organizar as informações sem inventar dados.
              </p>
            </div>
            {smartSuggestion ? (
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
                <p className="mb-3 text-sm font-semibold">
                  Entendemos estas informações. Está correto?
                </p>
                <div className="grid gap-2 text-sm sm:grid-cols-2">
                  {[
                    [
                      "Módulo",
                      smartSuggestion.module === "calcados"
                        ? "Calçados"
                        : smartSuggestion.module === "roupas_treino"
                          ? "Treino"
                          : smartSuggestion.module === "roupas_esportivas"
                            ? "Esportivas"
                            : smartSuggestion.module === "cafeteria"
                              ? "Cafeteria"
                              : smartSuggestion.module === "marmitaria"
                                ? "Marmitaria"
                                : smartSuggestion.module === "joias"
                                  ? "Joias e Semijoias"
                                  : "Roupas",
                    ],
                    ["Marca", smartSuggestion.brand],
                    ["Modelo", smartSuggestion.model],
                    ["Categoria", smartSuggestion.category],
                    ["Cor", smartSuggestion.color],
                    ["Público", smartSuggestion.gender],
                    ["Tamanho", smartSuggestion.size],
                  ]
                    .filter(([, value]) => value)
                    .map(([label, value]) => (
                      <div key={label}>
                        <span className="text-muted-foreground">{label}:</span>{" "}
                        {stripEmoji(String(value))}
                      </div>
                    ))}
                </div>
              </div>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setSmartOpen(false);
                  openNew();
                }}
              >
                Cadastro manual
              </Button>
              {smartSuggestion ? (
                <Button
                  onClick={() => {
                    setForm({
                      ...emptyForm,
                      module: smartSuggestion.module,
                      name: smartSuggestion.name,
                      shoe_authenticity: "original",
                      shoe_size: smartSuggestion.size ?? "",
                      shoe_color: smartSuggestion.color ?? "",
                      shoe_gender: smartSuggestion.gender ?? "unissex",
                    });
                    setSmartOpen(false);
                    setOpen(true);
                  }}
                >
                  ✓ Usar sugestões e continuar
                </Button>
              ) : (
                <Button
                  disabled={!smartText.trim()}
                  onClick={() => {
                    const suggestion = interpretProductText(smartText, currentCategoryModule());
                    if (suggestion.module === "joias" && store?.plan !== "pro") {
                      toast.error("Joias e Semijoias é exclusivo do Vitrini PRO.");
                      return;
                    }
                    setSmartSuggestion(suggestion);
                  }}
                >
                  Continuar <span className="ml-1">→</span>
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {renderProductDialog()}
    </AppShell>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
      <span className="text-sm">{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

function ProductCard({
  product,
  stockLowThreshold,
  onEdit,
  onRemove,
  onToggle,
}: {
  product: ProductRow;
  stockLowThreshold: number;
  onEdit: () => void;
  onRemove: () => void;
  onToggle: (field: "is_hidden" | "is_featured") => void;
}) {
  const [image, setImage] = useState<string | null>(null);
  const signAsset = useServerFn(getSignedAssetUrl);
  useEffect(() => {
    if (!product.image_url) {
      setImage(null);
      return;
    }
    if (product.image_url.startsWith("http")) {
      setImage(product.image_url);
      return;
    }
    if (/^\/assets\/confeitaria\/[a-z0-9-]+\.webp$/i.test(product.image_url)) {
      setImage(product.image_url);
      return;
    }
    void signAsset({ data: { path: product.image_url } })
      .then((result) => setImage(result.url))
      .catch(() => setImage(null));
  }, [product.image_url, signAsset]);

  const stockProduct = {
    stock: product.stock,
    track_stock: product.track_stock,
    is_available: product.is_available,
    manual_sold_out: product.manual_sold_out,
    has_variants: product.has_variants,
    order_enabled: product.order_enabled,
    variants: product.product_variants,
  };
  const productStock = stockOfProduct(stockProduct);
  const stockStatus = getStorefrontStockStatus(stockProduct);
  const noAvailableVariants =
    product.has_variants && !product.product_variants.some((variant) => variant.is_available);
  const isLowStock = product.track_stock && productStock > 0 && productStock <= stockLowThreshold;

  return (
    <div
      className="surface flex items-center gap-3 p-3"
      onContextMenu={(e) => {
        e.preventDefault();
        onEdit();
      }}
      title="Clique com o botão direito para editar"
    >
      <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
        {image ? (
          <img src={image} alt={product.name} className="size-full object-cover" />
        ) : (
          <ImageIcon className="size-5 text-muted-foreground" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate font-medium">{product.name}</p>
          {product.is_featured ? <Star className="size-3.5 fill-primary text-primary" /> : null}
        </div>
        <p className="text-sm text-muted-foreground">
          {brl(Number(product.price))}
          {product.has_variants ? ` · ${product.product_variants.length} variações` : ""}
          {product.track_stock && !isLowStock ? ` · ${productStock} em estoque` : ""}
        </p>
        {isLowStock ? (
          <Badge
            variant="secondary"
            className="mt-1 ml-1 border-red-200 bg-red-50 text-red-700 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300"
          >
            {productStock} em estoque
          </Badge>
        ) : null}
        {product.is_hidden ? (
          <Badge variant="secondary" className="mt-1">
            Oculto
          </Badge>
        ) : null}
        {!product.is_available || noAvailableVariants ? (
          <Badge variant="outline" className="mt-1 ml-1">
            Indisponível
          </Badge>
        ) : null}
        {product.manual_sold_out ||
        (product.track_stock &&
          (stockStatus === "sold_out" || stockStatus === "sold_out_with_order")) ? (
          <Badge variant="destructive" className="mt-1 ml-1">
            Esgotado
          </Badge>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center">
        <Button
          size="icon"
          variant="ghost"
          aria-label="Destacar"
          onClick={() => onToggle("is_featured")}
        >
          <Star className="size-4" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Ocultar"
          onClick={() => onToggle("is_hidden")}
        >
          {product.is_hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </Button>
        <Button size="icon" variant="ghost" aria-label="Editar" onClick={onEdit}>
          <Pencil className="size-4" />
        </Button>
        <Button size="icon" variant="ghost" aria-label="Excluir" onClick={onRemove}>
          <Trash2 className="size-4" />
        </Button>
      </div>
    </div>
  );
}
