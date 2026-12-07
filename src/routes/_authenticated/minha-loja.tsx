import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { setActiveStoreId, useMyStore } from "@/hooks/useAuth";
import { AppShell } from "@/components/AppShell";
import { CollapsibleSection } from "@/components/CollapsibleSection";
import { StoreCouponsManager } from "@/components/StoreCouponsManager";
import { uploadAsset } from "@/lib/images";
import { hasCouponPremiumAccess } from "@/lib/coupons";
import { PIX_KEY_TYPES, STORE_CATEGORIES, slugify, stripEmoji } from "@/lib/format";
import { getDefaultClothingCategories } from "@/lib/clothing-categories";
import {
  getFashionStoreDefaultBanner,
  getStoreNicheModule,
  isFashionStoreCategory,
  isNeutralCategoryName,
} from "@/lib/store-niche";
import { deleteMyStore } from "@/lib/store.functions";
import {
  isTechnologyCatalogVisible,
  isTechnologyStorefront,
  TECHNOLOGY_CATALOG_VISIBILITY_KEY,
} from "@/lib/technology-storefront";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DEFAULT_SHARE_MESSAGE,
  StoreWhatsAppShare,
  buildStoreShareMessage,
  getStorePublicUrl,
} from "@/components/StoreWhatsAppShare";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  disconnectMarketplace,
  getMarketplaceConnection,
  startMarketplaceConnection,
} from "@/lib/mercadopago-marketplace.functions";

export const Route = createFileRoute("/_authenticated/minha-loja")({
  component: MyStore,
});

const COLORS = ["#111827", "#0f766e", "#e11d48", "#7c3aed", "#ea580c", "#2563eb", "#16a34a"];
const AVAILABLE_NICHES = [
  ["roupas", "Roupas"],
  ["esportes", "Roupas Esportivas"],
  ["treino", "Roupas de Treino / Academia"],
  ["calcados", "Calçados"],
  ["cafeteria", "Cafeteria"],
  ["marmitaria", "Marmitaria"],
  ["joias", "Joias e Semijoias"],
  ["acessorios", "Acessórios"],
  ["beleza", "Beleza"],
  ["casa", "Casa e Decoração"],
  ["presentes", "Presentes"],
] as const;
const CAFETERIA_CATEGORIES = [
  "☕ Cafés",
  "🥛 Cappuccinos",
  "🥟 Empadas",
  "🥐 Pastéis Assados",
  "🥧 Tortinhas",
  "🍰 Bolos e Doces",
  "🥤 Bebidas",
  "🍪 Acompanhamentos",
  "⭐ Combos",
  "🔥 Ofertas",
];
const MARMITARIA_CATEGORIES = [
  "🍱 Marmitas",
  "🥗 Acompanhamentos",
  "🥤 Bebidas",
  "🍰 Sobremesas",
  "⭐ Combos",
  "🔥 Promoções",
];
const VITRINI_PALETTE = {
  primary_color: "#0f172a",
  secondary_color: "#475569",
  accent_color: "#0f9f9a",
  background_color: "#f8fafc",
  text_color: "#0f172a",
  button_color: "#0f172a",
};
const ADVANCED_PALETTE = {
  text_secondary: "#64748b",
  header: "#0f172a",
  menu: "#ffffff",
  links: "#0f9f9a",
  prices: "#0f172a",
  offers: "#e11d48",
  badges: "#0f9f9a",
  cards: "#ffffff",
  borders: "#e2e8f0",
  footer: "#111827",
  filters: "#f1f5f9",
};
function createEmptyStoreForm() {
  return {
    name: "",
    seller_name: "",
    slug: "",
    description: "",
    category: "Doces",
    whatsapp: "",
    default_ddd: "31",
    instagram: "",
    welcome_message: "",
    share_message: DEFAULT_SHARE_MESSAGE,
    primary_color: "#111827",
    pix_key_type: "email",
    pix_key: "",
    is_active: true,
    accept_pix: true,
    allow_installments: false,
    max_installments: 3,
    min_installment_amount: 20,
    secondary_color: VITRINI_PALETTE.secondary_color,
    accent_color: VITRINI_PALETTE.accent_color,
    background_color: VITRINI_PALETTE.background_color,
    text_color: VITRINI_PALETTE.text_color,
    button_color: VITRINI_PALETTE.button_color,
    theme_palette: { ...ADVANCED_PALETTE, custom_colors: [] as { name: string; hex: string }[] },
  };
}
const PALETTE_LABELS: Record<keyof typeof ADVANCED_PALETTE, string> = {
  text_secondary: "Cor do texto secundário",
  header: "Cor do cabeçalho",
  menu: "Cor do menu",
  links: "Cor dos links",
  prices: "Cor dos preços",
  offers: "Cor das ofertas",
  badges: "Cor dos badges",
  cards: "Cor dos cards",
  borders: "Cor das bordas",
  footer: "Cor do rodapé",
  filters: "Cor dos filtros",
};
const STORE_THEMES = [
  {
    key: "fashion",
    name: "🌸 Fashion",
    colors: {
      primary_color: "#be185d",
      secondary_color: "#9d174d",
      accent_color: "#f9a8d4",
      background_color: "#fff7fb",
      text_color: "#3b0a24",
      button_color: "#be185d",
    },
  },
  {
    key: "elegant",
    name: "🖤 Elegante",
    colors: {
      primary_color: "#111827",
      secondary_color: "#374151",
      accent_color: "#d4af37",
      background_color: "#f9fafb",
      text_color: "#111827",
      button_color: "#111827",
    },
  },
  {
    key: "minimal",
    name: "🤍 Minimalista",
    colors: {
      primary_color: "#334155",
      secondary_color: "#64748b",
      accent_color: "#cbd5e1",
      background_color: "#ffffff",
      text_color: "#0f172a",
      button_color: "#334155",
    },
  },
  {
    key: "vibrant",
    name: "🔥 Vibrante",
    colors: {
      primary_color: "#dc2626",
      secondary_color: "#ea580c",
      accent_color: "#facc15",
      background_color: "#fff7ed",
      text_color: "#431407",
      button_color: "#dc2626",
    },
  },
  {
    key: "natural",
    name: "🌿 Natural",
    colors: {
      primary_color: "#166534",
      secondary_color: "#15803d",
      accent_color: "#a3e635",
      background_color: "#f7fee7",
      text_color: "#14532d",
      button_color: "#166534",
    },
  },
  {
    key: "modern",
    name: "💜 Moderno",
    colors: {
      primary_color: "#6d28d9",
      secondary_color: "#7c3aed",
      accent_color: "#c084fc",
      background_color: "#faf5ff",
      text_color: "#2e1065",
      button_color: "#6d28d9",
    },
  },
  {
    key: "sport",
    name: "⚡ Esportivo",
    colors: {
      primary_color: "#1d4ed8",
      secondary_color: "#0369a1",
      accent_color: "#22c55e",
      background_color: "#eff6ff",
      text_color: "#172554",
      button_color: "#1d4ed8",
    },
  },
];
type EditableBanner = {
  id: string;
  title: string;
  subtitle: string;
  cta_label: string;
  cta_href: string;
  content_visible: boolean;
  cta_visible: boolean;
  is_active: boolean;
  position: number;
  duration_seconds: number;
};

const BANNER_SUGGESTIONS = [
  {
    key: "clothing-new",
    niche: "Roupas",
    title: "Nova coleção",
    subtitle: "Descubra as novidades da loja",
    cta: "Ver coleção",
    gradient: "linear-gradient(120deg,#111827,#0f766e)",
  },
  {
    key: "clothing-offers",
    niche: "Roupas",
    title: "Ofertas especiais",
    subtitle: "Escolhas especiais para você",
    cta: "Ver ofertas",
    gradient: "linear-gradient(120deg,#7c2d12,#f59e0b)",
  },
  {
    key: "sports-season",
    niche: "Roupas Esportivas",
    title: "Nova temporada",
    subtitle: "Vista sua paixão pelo esporte",
    cta: "Explorar agora",
    gradient: "linear-gradient(120deg,#172554,#2563eb)",
  },
  {
    key: "training-performance",
    niche: "Treino / Academia",
    title: "Performance em movimento",
    subtitle: "Prepare-se para o seu próximo desafio",
    cta: "Ver coleção",
    gradient: "linear-gradient(120deg,#14532d,#16a34a)",
  },
  {
    key: "shoes-launch",
    niche: "Calçados",
    title: "Novidades",
    subtitle: "Encontre seu próximo par",
    cta: "Ver novidades",
    gradient: "linear-gradient(120deg,#3b0764,#a855f7)",
  },
  {
    key: "cafe-fresh",
    niche: "Cafeteria",
    title: "Café fresquinho todos os dias",
    subtitle: "Seu momento especial começa aqui",
    cta: "Ver cardápio",
    gradient: "linear-gradient(120deg,#78350f,#d97706)",
  },
  {
    key: "cafe-combos",
    niche: "Cafeteria",
    title: "Combos especiais",
    subtitle: "Café, salgados e doces preparados com carinho",
    cta: "Conhecer cardápio",
    gradient: "linear-gradient(120deg,#92400e,#f59e0b)",
  },
  {
    key: "jewelry-details",
    niche: "Joias e Semijoias",
    title: "Sua beleza em cada detalhe",
    subtitle: "Joias que combinam com você",
    cta: "Descobrir joias",
    gradient: "linear-gradient(120deg,#111827,#d4af37)",
  },
  {
    key: "jewelry-gifts",
    niche: "Joias e Semijoias",
    title: "Presenteie quem você ama",
    subtitle: "Encontre uma peça especial para cada momento",
    cta: "Ver presentes",
    gradient: "linear-gradient(120deg,#581c87,#d4af37)",
  },
  {
    key: "jewelry-offers",
    niche: "Joias e Semijoias",
    title: "Ofertas especiais",
    subtitle: "Descubra nossas joias e lançamentos",
    cta: "Ver ofertas",
    gradient: "linear-gradient(120deg,#7f1d1d,#d4af37)",
  },
];

function MyStore() {
  const { data: store, refetch } = useMyStore();
  const queryClient = useQueryClient();
  const deleteStoreRequest = useServerFn(deleteMyStore);
  const startMarketplaceRequest = useServerFn(startMarketplaceConnection);
  const getMarketplaceRequest = useServerFn(getMarketplaceConnection);
  const disconnectMarketplaceRequest = useServerFn(disconnectMarketplace);
  const [saving, setSaving] = useState(false);
  const [deletingStore, setDeletingStore] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );
  const [palettePreview, setPalettePreview] = useState(false);
  const [customColorName, setCustomColorName] = useState("");
  const [customColorHex, setCustomColorHex] = useState("#90ee90");
  const [suggestionOpen, setSuggestionOpen] = useState(false);
  const [suggestionStep, setSuggestionStep] = useState(1);
  const [suggestionName, setSuggestionName] = useState("");
  const [suggestionColors, setSuggestionColors] = useState(["#111827"]);
  const [suggestionColorInput, setSuggestionColorInput] = useState("#0f766e");
  const [suggestionNiche, setSuggestionNiche] = useState("roupas");
  const [generating, setGenerating] = useState(false);
  const [generationStep, setGenerationStep] = useState(0);
  const [selectedBanner, setSelectedBanner] = useState<EditableBanner | null>(null);
  const [bannerDraft, setBannerDraft] = useState<EditableBanner | null>(null);
  const [uploadingBannerImages, setUploadingBannerImages] = useState(false);
  const [nicheOpen, setNicheOpen] = useState(false);
  const [selectedNiche, setSelectedNiche] = useState("cafeteria");
  const [customNiche, setCustomNiche] = useState("");
  const isPro = store?.plan === "pro";
  const isFashionPremiumStore = isPro && isFashionStoreCategory(store?.category);
  const [form, setForm] = useState(createEmptyStoreForm);
  const defaultFashionStoreBanner = getFashionStoreDefaultBanner(form.category);
  const [technologyCatalogVisible, setTechnologyCatalogVisible] = useState(true);
  const [savingCatalogVisibility, setSavingCatalogVisibility] = useState(false);
  const [marketplaceBusy, setMarketplaceBusy] = useState(false);
  const banners = useQuery({
    queryKey: ["storefront-banners", store?.id],
    enabled: Boolean(store?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("storefront_banners")
        .select("*")
        .eq("store_id", store!.id)
        .order("position")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const marketplaceConnection = useQuery({
    queryKey: ["mercadopago-marketplace-connection", store?.id],
    enabled: Boolean(store?.id && isFashionPremiumStore),
    queryFn: async () => {
      try {
        return await getMarketplaceRequest({ data: { storeId: store!.id } });
      } catch {
        return {
          connected: false,
          merchantId: null,
          nickname: null,
          status: "disconnected" as const,
        };
      }
    },
  });

  async function connectMarketplace() {
    if (!store || marketplaceBusy) return;
    setMarketplaceBusy(true);
    try {
      const result = await startMarketplaceRequest({ data: { storeId: store.id } });
      window.location.assign(result.authorizationUrl);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Não foi possível conectar o Mercado Pago.",
      );
      setMarketplaceBusy(false);
    }
  }

  async function disconnectStoreMarketplace() {
    if (!store || marketplaceBusy) return;
    setMarketplaceBusy(true);
    try {
      await disconnectMarketplaceRequest({ data: { storeId: store.id } });
      await queryClient.invalidateQueries({
        queryKey: ["mercadopago-marketplace-connection", store.id],
      });
      toast.success("Conta Mercado Pago desconectada.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Não foi possível desconectar o Mercado Pago.",
      );
    } finally {
      setMarketplaceBusy(false);
    }
  }

  useEffect(() => {
    if (!store) return;
    const savedThemePalette = (store as typeof store & { theme_palette?: Record<string, unknown> })
      .theme_palette;
    setTechnologyCatalogVisible(isTechnologyCatalogVisible(savedThemePalette));
    setForm({
      name: store.name,
      seller_name: store.seller_name,
      slug: store.slug,
      description: store.description,
      category: store.category,
      whatsapp: store.whatsapp,
      default_ddd: (store as { default_ddd?: string }).default_ddd ?? "31",
      instagram: store.instagram ?? "",
      welcome_message: store.welcome_message,
      share_message: store.share_message?.trim() || DEFAULT_SHARE_MESSAGE,
      primary_color: store.primary_color,
      pix_key_type: store.pix_key_type,
      pix_key: store.pix_key,
      is_active: store.is_active,
      accept_pix: store.accept_pix,
      allow_installments: store.allow_installments,
      max_installments: store.max_installments,
      min_installment_amount: Number(store.min_installment_amount),
      secondary_color:
        (store as typeof store & { secondary_color?: string }).secondary_color ??
        VITRINI_PALETTE.secondary_color,
      accent_color:
        (store as typeof store & { accent_color?: string }).accent_color ??
        VITRINI_PALETTE.accent_color,
      background_color:
        (store as typeof store & { background_color?: string }).background_color ??
        VITRINI_PALETTE.background_color,
      text_color:
        (store as typeof store & { text_color?: string }).text_color ?? VITRINI_PALETTE.text_color,
      button_color:
        (store as typeof store & { button_color?: string }).button_color ??
        VITRINI_PALETTE.button_color,
      theme_palette: {
        ...ADVANCED_PALETTE,
        custom_colors: [],
        ...((store as typeof store & { theme_palette?: Record<string, unknown> }).theme_palette ??
          {}),
      },
    });
  }, [store]);

  async function uploadImage(kind: "logo_url" | "banner_url", file: File) {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user || !store) return;
    try {
      const path = await uploadAsset(userData.user.id, file);
      const { error } = await supabase
        .from("stores")
        .update({ [kind]: path } as never)
        .eq("id", store.id);
      if (error) throw error;
      toast.success("Imagem atualizada.");
      queryClient.invalidateQueries({ queryKey: ["my-store"] });
    } catch {
      toast.error("Não foi possível enviar a imagem.");
    }
  }

  async function save() {
    setFeedback(null);

    if (!form.name.trim() || !form.seller_name.trim()) {
      const text = "Preencha o nome da loja e o nome do vendedor.";
      setFeedback({ type: "error", text });
      toast.error(text);
      return;
    }
    if (!form.whatsapp.trim()) {
      const text = "Informe o WhatsApp da loja.";
      setFeedback({ type: "error", text });
      toast.error(text);
      return;
    }

    setSaving(true);
    let current = store;
    if (!current) {
      const { data: fresh } = await refetch();
      current = fresh ?? null;
    }

    const payload = {
      ...form,
      default_ddd: /^[1-9][0-9]$/.test(form.default_ddd) ? form.default_ddd : "31",
      slug: slugify(form.slug) || slugify(form.name),
      instagram: form.instagram || null,
    };

    let error = null as { message: string } | null;
    if (current) {
      const res = await supabase
        .from("stores")
        .update({ ...payload, slug: payload.slug || current.slug } as never)
        .eq("id", current.id);
      error = res.error;
    } else {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        setSaving(false);
        const text = "Sessão expirada. Entre novamente para salvar.";
        setFeedback({ type: "error", text });
        toast.error(text);
        return;
      }
      const res = await supabase.from("stores").insert({
        ...payload,
        owner_id: userData.user.id,
        onboarding_done: true,
        plan: "basica",
        pro_trial_ends_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        pro_trial_used: true,
      } as never);
      error = res.error;
    }
    setSaving(false);
    if (error) {
      const text =
        error.message.includes("duplicate") || error.message.includes("unique")
          ? "Esse endereço de loja já está em uso. Escolha outro."
          : `Não foi possível salvar: ${error.message}`;
      setFeedback({ type: "error", text });
      toast.error(text);
      return;
    }
    setFeedback({ type: "success", text: "Alterações salvas com sucesso." });
    toast.success("Loja atualizada!");
    queryClient.invalidateQueries({ queryKey: ["my-store"] });
  }

  async function confirmDeleteStore() {
    if (!store || deletingStore) return;
    setDeletingStore(true);
    try {
      await deleteStoreRequest({ data: { storeId: store.id } });
      setDeleteDialogOpen(false);
      setActiveStoreId(null);
      setForm(createEmptyStoreForm());
      await queryClient.invalidateQueries({ queryKey: ["my-stores"] });
      await queryClient.invalidateQueries({ queryKey: ["my-store"] });
      toast.success("Sua loja foi excluída.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível excluir a loja.");
    } finally {
      setDeletingStore(false);
    }
  }

  async function saveCatalogVisibility() {
    if (!store || !isTechnologyStorefront(store.slug)) return;
    setSavingCatalogVisibility(true);
    const savedThemePalette = (store as typeof store & { theme_palette?: Record<string, unknown> })
      .theme_palette;
    const visibilityValue = technologyCatalogVisible ? "true" : "false";

    try {
      const { error } = await supabase
        .from("stores")
        .update({
          theme_palette: {
            ...(savedThemePalette ?? {}),
            [TECHNOLOGY_CATALOG_VISIBILITY_KEY]: visibilityValue,
          },
        } as never)
        .eq("id", store.id);
      if (error) {
        toast.error("Não foi possível salvar a visibilidade do catálogo.");
        return;
      }

      setForm((current) => ({
        ...current,
        theme_palette: {
          ...current.theme_palette,
          [TECHNOLOGY_CATALOG_VISIBILITY_KEY]: visibilityValue,
        } as typeof current.theme_palette,
      }));
      toast.success(
        technologyCatalogVisible
          ? "Catálogo e filtros reexibidos na vitrine."
          : "Catálogo e filtros ocultos na vitrine.",
      );
    } catch {
      toast.error("Não foi possível salvar a visibilidade do catálogo.");
    } finally {
      setSavingCatalogVisibility(false);
    }
  }

  async function restorePalette() {
    if (
      !store ||
      !window.confirm(
        "Restaurar cores padrão? Suas cores personalizadas serão substituídas pela paleta padrão Vitrini.",
      )
    )
      return;
    const { error } = await supabase
      .from("stores")
      .update(VITRINI_PALETTE as never)
      .eq("id", store.id);
    if (error) {
      toast.error("Não foi possível restaurar a paleta.");
      return;
    }
    setForm((current) => ({
      ...current,
      ...VITRINI_PALETTE,
      theme_palette: { ...ADVANCED_PALETTE, custom_colors: [] },
    }));
    setPalettePreview(false);
    queryClient.invalidateQueries({ queryKey: ["my-store"] });
    toast.success("Paleta padrão Vitrini aplicada.");
  }

  async function addBannerSuggestion(suggestion: (typeof BANNER_SUGGESTIONS)[number]) {
    if (!store) return;
    const { error } = await supabase.from("storefront_banners").insert({
      store_id: store.id,
      title: stripEmoji(suggestion.title),
      subtitle: stripEmoji(suggestion.subtitle),
      cta_label: suggestion.cta,
      cta_href: isFashionPremiumStore ? "#catalogo" : "#produtos",
      cta_visible: false,
      template_key: suggestion.key,
      is_active: true,
      position: banners.data?.length ?? 0,
      duration_seconds: 5,
    });
    if (error) {
      toast.error("Não foi possível adicionar o banner.");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["storefront-banners", store.id] });
    toast.success("Banner copiado para sua loja. Agora você pode editá-lo.");
  }

  async function addBannerImages(files: FileList | null) {
    if (!store || !files?.length) return;
    const selectedFiles = Array.from(files);
    if (selectedFiles.some((file) => !file.type.startsWith("image/"))) {
      toast.error("Selecione somente arquivos de imagem.");
      return;
    }
    if (selectedFiles.some((file) => file.size > 10 * 1024 * 1024)) {
      toast.error("Cada imagem deve ter no máximo 10 MB.");
      return;
    }

    setUploadingBannerImages(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error("Faça login novamente para enviar imagens.");

      const firstPosition =
        Math.max(-1, ...(banners.data ?? []).map((banner) => banner.position)) + 1;
      const newBanners = await Promise.all(
        selectedFiles.map(async (file, index) => ({
          store_id: store.id,
          title: file.name.replace(/\.[^.]+$/, "").trim() || `Banner ${index + 1}`,
          subtitle: "",
          cta_label: "Ver produtos",
          cta_href: isFashionPremiumStore ? "#catalogo" : "#produtos",
          cta_visible: false,
          image_url: await uploadAsset(userData.user.id, file),
          template_key: "custom",
          is_active: true,
          position: firstPosition + index,
          duration_seconds: 5,
        })),
      );
      const { error } = await supabase.from("storefront_banners").insert(newBanners as never);
      if (error) throw error;

      await queryClient.invalidateQueries({ queryKey: ["storefront-banners", store.id] });
      toast.success(
        selectedFiles.length === 1
          ? "Imagem adicionada ao carrossel principal."
          : `${selectedFiles.length} imagens adicionadas ao carrossel principal.`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar as imagens.");
    } finally {
      setUploadingBannerImages(false);
    }
  }

  async function replaceBannerImage(bannerId: string, file: File) {
    if (!store) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Selecione um arquivo de imagem.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("A imagem deve ter no máximo 10 MB.");
      return;
    }

    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error("Faça login novamente para enviar imagens.");
      const imageUrl = await uploadAsset(userData.user.id, file);
      const { error } = await supabase
        .from("storefront_banners")
        .update({ image_url: imageUrl })
        .eq("id", bannerId)
        .eq("store_id", store.id);
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ["storefront-banners", store.id] });
      toast.success("Imagem do banner substituída. A descrição foi preservada.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível substituir a imagem.");
    }
  }

  async function saveBannerDraft() {
    if (!bannerDraft || !store) return;
    const duration = Number(bannerDraft.duration_seconds);
    if (!Number.isInteger(duration) || duration < 2 || duration > 60) {
      toast.error("O tempo de exibição deve ficar entre 2 e 60 segundos.");
      return;
    }
    const { error } = await supabase
      .from("storefront_banners")
      .update({
        title: bannerDraft.title.trim(),
        subtitle: bannerDraft.subtitle.trim(),
        cta_label: bannerDraft.cta_label.trim(),
        cta_href:
          bannerDraft.cta_href.trim() || (isFashionPremiumStore ? "#catalogo" : "#produtos"),
        content_visible: bannerDraft.content_visible,
        ...(isFashionPremiumStore ? { cta_visible: bannerDraft.cta_visible } : {}),
        is_active: bannerDraft.is_active,
        duration_seconds: duration,
      } as never)
      .eq("id", bannerDraft.id)
      .eq("store_id", store.id);
    if (error) {
      toast.error("Não foi possível salvar o banner.");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["storefront-banners", store.id] });
    setSelectedBanner(null);
    setBannerDraft(null);
    toast.success("Banner atualizado.");
  }

  async function deleteBanner(bannerId: string, title: string) {
    if (
      !store ||
      !window.confirm(
        `Excluir o banner "${title || "sem título"}"? Essa ação não pode ser desfeita.`,
      )
    )
      return;
    const { error } = await supabase
      .from("storefront_banners")
      .delete()
      .eq("id", bannerId)
      .eq("store_id", store.id);
    if (error) {
      toast.error("Não foi possível excluir o banner.");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["storefront-banners", store.id] });
    setSelectedBanner((current) => (current?.id === bannerId ? null : current));
    setBannerDraft((current) => (current?.id === bannerId ? null : current));
    toast.success("Banner excluído.");
  }

  async function toggleBannerActive(bannerId: string, isActive: boolean) {
    if (!store) return;
    const { error } = await supabase
      .from("storefront_banners")
      .update({ is_active: isActive })
      .eq("id", bannerId)
      .eq("store_id", store.id);
    if (error) {
      toast.error("Não foi possível alterar a ativação do banner.");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["storefront-banners", store.id] });
    toast.success(isActive ? "Banner ativado." : "Banner desativado.");
  }

  function applyStoreTheme(theme: (typeof STORE_THEMES)[number]) {
    const primary = theme.colors.primary_color;
    const secondary = theme.colors.secondary_color;
    const accent = theme.colors.accent_color;
    setForm((current) => ({
      ...current,
      ...theme.colors,
      theme_palette: {
        ...current.theme_palette,
        header: primary,
        links: secondary,
        prices: primary,
        offers: accent,
        badges: accent,
        cards: "#ffffff",
        borders: "#e2e8f0",
      },
    }));
    toast.success(`${theme.name} aplicado. Clique em “Salvar modificações” para publicar.`);
  }

  async function changeStoreNiche() {
    if (!store) return;
    const selected = customNiche.trim() || selectedNiche;
    const label = stripEmoji(
      AVAILABLE_NICHES.find(([value]) => value === selected)?.[1] ?? selected,
    );
    if (getStoreNicheModule(label) === "joias" && store.plan !== "pro") {
      toast.error("Joias e Semijoias é exclusivo do Vitrini PRO.");
      return;
    }
    const { error } = await supabase
      .from("stores")
      .update({ category: label } as never)
      .eq("id", store.id);
    if (error) {
      toast.error("Não foi possível alterar o nicho.");
      return;
    }
    const module = getStoreNicheModule(label);
    if (module === "joias") {
      const { error: activationError } = await supabase.from("store_modules").upsert(
        {
          store_id: store.id,
          module: "joias",
          name: "Joias e Semijoias",
          is_active: true,
          sort_order: 70,
        },
        { onConflict: "store_id,module" },
      );
      if (activationError) {
        toast.error(
          "O nicho mudou, mas não foi possível ativar Joias. Confira o acesso PRO e a migration SQL.",
        );
        return;
      }
    }
    const { data: currentCategories } = await supabase
      .from("categories")
      .select("name")
      .eq("store_id", store.id)
      .eq("module", module);
    if (!(currentCategories ?? []).some((category) => isNeutralCategoryName(category.name))) {
      const { error: categoryError } = await supabase
        .from("categories")
        .insert({ store_id: store.id, name: "Geral", module, position: -1 } as never);
      if (categoryError) {
        toast.error("O nicho foi alterado, mas não foi possível criar a categoria Geral.");
      }
    }
    if (module === "joias") {
      const { data: jewelryCategories } = await supabase
        .from("categories")
        .select("name")
        .eq("store_id", store.id)
        .eq("module", "joias");
      const known = new Set((jewelryCategories ?? []).map((item) => item.name));
      const defaults = [
        "Geral",
        "💍 Anéis",
        "💎 Alianças",
        "📿 Colares",
        "⛓️ Correntes",
        "✨ Brincos",
        "🔗 Pulseiras",
        "💎 Pingentes",
        "👑 Conjuntos",
        "⌚ Relógios e Acessórios",
        "Presentes",
        "⭐ Lançamentos",
        "🔥 Ofertas",
      ];
      const additions = defaults
        .filter((name) => !known.has(name))
        .map((name, position) => ({ store_id: store.id, name, module: "joias", position }));
      if (additions.length) await supabase.from("categories").insert(additions as never);
    }
    if (
      (selected === "cafeteria" || selected === "marmitaria") &&
      window.confirm(
        "Deseja adicionar a estrutura sugerida de Cafeteria? Os dados existentes serão preservados.",
      )
    ) {
      const existing = await supabase
        .from("categories")
        .select("name")
        .eq("store_id", store.id)
        .eq("module", selected === "marmitaria" ? "marmitaria" : "cafeteria");
      const known = new Set((existing.data ?? []).map((item) => item.name));
      const suggested = selected === "marmitaria" ? MARMITARIA_CATEGORIES : CAFETERIA_CATEGORIES;
      await supabase.from("categories").insert(
        suggested
          .filter((name) => !known.has(name))
          .map((name, position) => ({
            store_id: store.id,
            name,
            module: selected === "marmitaria" ? "marmitaria" : "cafeteria",
            position,
          })) as never,
      );
    }
    setNicheOpen(false);
    setCustomNiche("");
    await queryClient.invalidateQueries({ queryKey: ["my-store"] });
    toast.success(`Nicho alterado para ${label}. Nenhum dado existente foi apagado.`);
  }

  async function generateStoreSuggestion() {
    if (!store || !suggestionName.trim() || !suggestionColors.length || !suggestionNiche) return;
    if (suggestionNiche === "joias" && store.plan !== "pro") {
      toast.error("A Sugestão de Loja para Joias e Semijoias é exclusiva do Vitrini PRO.");
      return;
    }
    setGenerating(true);
    const steps = [
      "Analisando seu nicho...",
      "Criando identidade visual...",
      "Criando sua paleta...",
      "Preparando banners...",
      "Organizando categorias...",
      "Montando sua página...",
    ];
    for (let index = 0; index < steps.length; index += 1) {
      setGenerationStep(index + 1);
      await new Promise((resolve) => window.setTimeout(resolve, 280));
    }
    const colors = [...suggestionColors, "#ffffff", "#111827"];
    const module = getStoreNicheModule(suggestionNiche);
    const categoriesByNiche: Record<string, string[]> = {
      roupas: getDefaultClothingCategories("roupas"),
      esportes: getDefaultClothingCategories("roupas_esportivas"),
      treino: getDefaultClothingCategories("roupas_treino"),
      calcados: [
        "Tênis",
        "Casual",
        "Running",
        "Academia",
        "Futebol",
        "Botas",
        "Sandálias",
        "Infantil",
      ],
      cafeteria: [
        "☕ Cafés",
        "🥛 Cappuccinos",
        "🥟 Empadas",
        "🥐 Pastéis Assados",
        "🥧 Tortinhas",
        "🍰 Bolos e Doces",
        "🥤 Bebidas",
        "🍪 Acompanhamentos",
        "⭐ Combos",
        "🔥 Ofertas",
      ],
      marmitaria: MARMITARIA_CATEGORIES,
      joias: [
        "Geral",
        "💍 Anéis",
        "💎 Alianças",
        "📿 Colares",
        "⛓️ Correntes",
        "✨ Brincos",
        "🔗 Pulseiras",
        "💎 Pingentes",
        "👑 Conjuntos",
        "⌚ Relógios e Acessórios",
        "Presentes",
        "⭐ Lançamentos",
        "🔥 Ofertas",
      ],
    };
    const palette = {
      primary_color: colors[0],
      secondary_color: colors[1],
      accent_color: colors[2],
      background_color: colors[3],
      text_color: colors[4],
      button_color: colors[0],
      theme_palette: {
        ...ADVANCED_PALETTE,
        header: colors[0],
        links: colors[1],
        prices: colors[0],
        offers: colors[2],
        badges: colors[2],
        custom_colors: suggestionColors.map((hex, index) => ({
          name: `Cor da marca ${index + 1}`,
          hex,
        })),
      },
    };
    const storeUpdate = await supabase
      .from("stores")
      .update({
        name: suggestionName.trim(),
        category:
          suggestionNiche === "esportes"
            ? "Roupas Esportivas"
            : suggestionNiche === "treino"
              ? "Roupas de Treino / Academia"
              : suggestionNiche === "calcados"
                ? "Calçados"
                : suggestionNiche === "cafeteria"
                  ? "Cafeteria"
                  : suggestionNiche === "marmitaria"
                    ? "Marmitaria"
                    : suggestionNiche === "joias"
                      ? "Joias e Semijoias"
                      : suggestionNiche === "roupas"
                        ? "Roupas"
                        : suggestionNiche,
        ...palette,
      } as never)
      .eq("id", store.id);
    if (storeUpdate.error) {
      setGenerating(false);
      {
        toast.error("Não foi possível criar a sugestão da loja.");
        return;
      }
    }
    if (suggestionNiche === "joias") {
      const { error: activationError } = await supabase.from("store_modules").upsert(
        {
          store_id: store.id,
          module: "joias",
          name: "Joias e Semijoias",
          is_active: true,
          sort_order: 70,
        },
        { onConflict: "store_id,module" },
      );
      if (activationError) {
        setGenerating(false);
        toast.error("Não foi possível ativar Joias; confira a migration SQL e o acesso PRO.");
        return;
      }
    }
    const categoryNames = categoriesByNiche[suggestionNiche] ?? ["Geral"];
    const { data: existingCategories } = await supabase
      .from("categories")
      .select("name")
      .eq("store_id", store.id)
      .eq("module", module);
    const knownCategoryNames = new Set(
      (existingCategories ?? []).map((category) => category.name.trim().toLocaleLowerCase("pt-BR")),
    );
    const categoriesToCreate = categoryNames
      .filter((name) => !knownCategoryNames.has(name.trim().toLocaleLowerCase("pt-BR")))
      .map((name, position) => ({ store_id: store.id, name, module, position }));
    const { data: createdCategories } = categoriesToCreate.length
      ? await supabase.from("categories").insert(categoriesToCreate).select("id, name")
      : { data: [] as { id: string; name: string }[] };
    if (suggestionNiche === "cafeteria" && createdCategories?.length) {
      const productsByCategory: Record<string, string[]> = {
        "☕ Cafés": [
          "☕ Café Espresso",
          "☕ Café Espresso Duplo",
          "☕ Café Coado",
          "☕ Café Americano",
          "☕ Café com Leite",
          "☕ Café Latte",
          "☕ Café Mocha",
          "☕ Café Gelado",
        ],
        "🥛 Cappuccinos": [
          "🥛 Cappuccino Tradicional",
          "🥛 Cappuccino de Chocolate",
          "🥛 Cappuccino de Canela",
          "🥛 Cappuccino de Baunilha",
          "🥛 Cappuccino de Caramelo",
          "🥛 Cappuccino de Avelã",
        ],
        "🥟 Empadas": [
          "🥟 Frango",
          "🥟 Frango com Catupiry",
          "🥟 Palmito",
          "🥟 Carne",
          "🥟 Camarão",
          "🥟 Queijo",
          "🥟 Calabresa com Queijo",
        ],
        "🥐 Pastéis Assados": [
          "🥐 Frango",
          "🥐 Frango com Catupiry",
          "🥐 Carne",
          "🥐 Carne com Queijo",
          "🥐 Palmito",
          "🥐 Queijo",
          "🥐 Pizza",
        ],
        "🥧 Tortinhas": [
          "🥧 Tortinha de Frango",
          "🥧 Tortinha de Palmito",
          "🍓 Tortinha de Morango",
          "🍋 Tortinha de Limão",
          "🍫 Tortinha de Chocolate",
        ],
        "🍰 Bolos e Doces": [
          "🍰 Bolo de Chocolate",
          "🍰 Bolo de Cenoura",
          "🍰 Bolo de Fubá",
          "🍰 Bolo de Laranja",
          "🍫 Brownie",
          "🍪 Cookie",
          "🍮 Pudim",
          "🍓 Cheesecake",
        ],
        "🥤 Bebidas": [
          "🥤 Suco Natural",
          "🥤 Suco de Laranja",
          "🥤 Limonada",
          "🧋 Milk-shake",
          "🥛 Chocolate Quente",
          "🧊 Chá Gelado",
          "💧 Água",
        ],
        "🍪 Acompanhamentos": [
          "🍪 Cookie",
          "🍞 Pão de Queijo",
          "🥐 Croissant",
          "🥪 Sanduíche",
          "🍞 Torrada",
          "🥯 Bagel",
        ],
        "⭐ Combos": [
          "☕ Combo Café da Manhã",
          "☕ Combo Café + Doce",
          "🥟 Combo Salgado",
          "☕ Combo Cappuccino",
        ],
      };
      const suggestedProducts = createdCategories.flatMap((category) =>
        (productsByCategory[category.name] ?? []).map((name, position) => ({
          store_id: store.id,
          category_id: category.id,
          module,
          name,
          description: "Sugestão editável — personalize descrição, foto, preço e disponibilidade.",
          price: 0,
          stock: 0,
          track_stock: false,
          is_available: false,
          is_hidden: true,
          is_featured: false,
          position,
        })),
      );
      if (suggestedProducts.length)
        await supabase.from("products").insert(suggestedProducts as never);
    }
    const suggestions = BANNER_SUGGESTIONS.filter((banner) =>
      suggestionNiche === "esportes"
        ? banner.key === "sports-season"
        : suggestionNiche === "treino"
          ? banner.key === "training-performance"
          : suggestionNiche === "calcados"
            ? banner.key === "shoes-launch"
            : suggestionNiche === "cafeteria"
              ? banner.niche === "Cafeteria"
              : suggestionNiche === "joias"
                ? banner.niche === "Joias e Semijoias"
                : banner.niche === "Roupas",
    ).slice(0, 3);
    if (suggestions.length)
      await supabase.from("storefront_banners").insert(
        suggestions.map((banner, position) => ({
          store_id: store.id,
          title: banner.title,
          subtitle: banner.subtitle,
          cta_label: banner.cta,
          template_key: banner.key,
          position,
          is_active: false,
        })),
      );
    setGenerating(false);
    setSuggestionOpen(false);
    setSuggestionStep(1);
    queryClient.invalidateQueries({ queryKey: ["my-store"] });
    toast.success("Sua primeira sugestão de loja foi criada. Tudo continua editável.");
  }

  return (
    <AppShell title="Minha loja" description="Personalize sua vitrine">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-300/60 bg-gradient-to-r from-amber-50 to-orange-50 p-5 dark:from-amber-950/30 dark:to-orange-950/20">
        <div>
          <p className="text-base font-bold">Sugestão de Loja</p>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            Informe o nome, escolha suas cores e diga o que vende. O Vitrini prepara uma primeira
            versão profissional para você.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => {
            setSuggestionName(form.name);
            setSuggestionOpen(true);
          }}
          className="bg-amber-500 text-white hover:bg-amber-600"
        >
          Criar minha loja
        </Button>
      </div>
      <Dialog open={suggestionOpen} onOpenChange={(open) => !generating && setSuggestionOpen(open)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Sugestão de Loja</DialogTitle>
          </DialogHeader>
          {generating ? (
            <div className="space-y-3 py-5">
              {[
                "Analisando seu nicho...",
                "Criando identidade visual...",
                "Criando sua paleta...",
                "Preparando banners...",
                "Organizando categorias...",
                "Montando sua página...",
              ].map((label, index) => (
                <div key={label} className="flex items-center gap-2 text-sm">
                  {index < generationStep ? (
                    <span className="text-emerald-600">✓</span>
                  ) : (
                    <span className="size-4 rounded-full border" />
                  )}
                  {label}
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-5">
              {suggestionStep === 1 ? (
                <div className="space-y-3">
                  <p className="font-semibold">Qual é o nome da sua marca?</p>
                  <Input
                    autoFocus
                    placeholder="Ex.: Tiago Camisas BR"
                    value={suggestionName}
                    onChange={(event) => setSuggestionName(event.target.value)}
                  />
                  <Button
                    className="w-full"
                    disabled={!suggestionName.trim()}
                    onClick={() => setSuggestionStep(2)}
                  >
                    Próximo
                  </Button>
                </div>
              ) : null}
              {suggestionStep === 2 ? (
                <div className="space-y-3">
                  <p className="font-semibold">Quais são as cores da sua marca?</p>
                  <p className="text-xs text-muted-foreground">
                    Escolha de 1 a 5 cores. O Vitrini organiza as funções sem substituir suas
                    escolhas.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {suggestionColors.map((color) => (
                      <span
                        key={color}
                        className="inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs"
                      >
                        <span className="size-3 rounded-full" style={{ backgroundColor: color }} />
                        {color}
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="color"
                      value={suggestionColorInput}
                      onChange={(event) => setSuggestionColorInput(event.target.value)}
                      className="size-10 rounded border p-0.5"
                    />
                    <Input
                      value={suggestionColorInput}
                      maxLength={7}
                      onChange={(event) => setSuggestionColorInput(event.target.value)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={
                        suggestionColors.length >= 5 ||
                        !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(suggestionColorInput)
                      }
                      onClick={() => {
                        if (!suggestionColors.includes(suggestionColorInput.toUpperCase()))
                          setSuggestionColors((current) => [
                            ...current,
                            suggestionColorInput.toUpperCase(),
                          ]);
                      }}
                    >
                      Adicionar
                    </Button>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" onClick={() => setSuggestionStep(1)}>
                      Voltar
                    </Button>
                    <Button
                      className="flex-1"
                      disabled={!suggestionColors.length}
                      onClick={() => setSuggestionStep(3)}
                    >
                      Próximo
                    </Button>
                  </div>
                </div>
              ) : null}
              {suggestionStep === 3 ? (
                <div className="space-y-3">
                  <p className="font-semibold">Qual é o nicho da sua loja?</p>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      ["roupas", "Roupas"],
                      ["esportes", "Roupas Esportivas"],
                      ["treino", "Treino / Academia"],
                      ["calcados", "Calçados"],
                      ["cafeteria", "Cafeteria"],
                      ["marmitaria", "Marmitaria"],
                      ["joias", "Joias e Semijoias"],
                    ].map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setSuggestionNiche(value ?? "roupas")}
                        className={`rounded-xl border p-3 text-left text-sm ${suggestionNiche === value ? "border-primary bg-primary/10" : ""}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <Input
                    placeholder="Ou digite outro nicho"
                    value={
                      ![
                        "roupas",
                        "esportes",
                        "treino",
                        "calcados",
                        "cafeteria",
                        "marmitaria",
                        "joias",
                      ].includes(suggestionNiche)
                        ? suggestionNiche
                        : ""
                    }
                    onChange={(event) => setSuggestionNiche(event.target.value || "roupas")}
                  />
                  <div className="rounded-lg bg-muted/40 p-3 text-sm">
                    <p className="font-semibold">Tudo pronto para criar sua loja!</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {suggestionName} · {suggestionColors.join(" ")} ·{" "}
                      {stripEmoji(suggestionNiche)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" onClick={() => setSuggestionStep(2)}>
                      Voltar
                    </Button>
                    <Button className="flex-1" onClick={() => void generateStoreSuggestion()}>
                      Criar minha loja
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </DialogContent>
      </Dialog>
      <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
        <div>
          <p className="font-semibold">
            Nicho atual: {stripEmoji(store?.category || "Não definido")}
          </p>
          <p className="text-xs text-muted-foreground">
            O nicho orienta sugestões, mas não limita seus produtos.
          </p>
        </div>
        <Button type="button" variant="outline" onClick={() => setNicheOpen(true)}>
          Alterar nicho
        </Button>
      </div>
      <Dialog open={nicheOpen} onOpenChange={setNicheOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Alterar nicho</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Escolha o segmento principal. Produtos, categorias, imagens, banners e pedidos
            existentes serão preservados.
          </p>
          <div className="grid grid-cols-2 gap-2">
            {AVAILABLE_NICHES.map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setSelectedNiche(value);
                  setCustomNiche("");
                }}
                className={`rounded-xl border p-3 text-left text-sm ${selectedNiche === value && !customNiche ? "border-primary bg-primary/10" : ""}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div>
            <Label>Outro nicho</Label>
            <Input
              placeholder="Ex.: Padaria"
              value={customNiche}
              onChange={(event) => setCustomNiche(event.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setNicheOpen(false)}>
              Cancelar
            </Button>
            <Button type="button" onClick={() => void changeStoreNiche()}>
              Salvar nicho
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <div className="surface space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Nome da loja</Label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Nome do vendedor</Label>
            <Input
              value={form.seller_name}
              onChange={(e) => setForm({ ...form, seller_name: e.target.value })}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Endereço da vitrine</Label>
          <div className="flex items-center gap-1 text-sm text-muted-foreground">
            <span>/s/</span>
            <Input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          </div>
          <p className="text-xs text-muted-foreground">
            Link curto: {getStorePublicUrl(form.slug || slugify(form.name))}
          </p>
        </div>

        <div className="space-y-1.5">
          <Label>Descrição</Label>
          <Textarea
            rows={2}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </div>

        <div className="space-y-1.5">
          <Label>Mensagem de boas-vindas</Label>
          <Textarea
            rows={2}
            value={form.welcome_message}
            onChange={(e) => setForm({ ...form, welcome_message: e.target.value })}
          />
        </div>

        <div className="space-y-3 rounded-xl border border-whatsapp/30 bg-whatsapp/5 p-4">
          <div>
            <p className="text-sm font-semibold">Divulgação</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Personalize a frase que será enviada junto com o link da sua vitrine pelo WhatsApp.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label>Mensagem para compartilhar no WhatsApp</Label>
            <Textarea
              rows={3}
              value={form.share_message}
              placeholder={DEFAULT_SHARE_MESSAGE}
              onChange={(e) => setForm({ ...form, share_message: e.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              Essa mensagem será combinada automaticamente com o link correto da sua loja. Deixe em
              branco para usar a mensagem padrão.
            </p>
          </div>
          <div className="rounded-lg border border-border bg-background/70 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Prévia do compartilhamento
            </p>
            <p className="mt-2 whitespace-pre-wrap text-sm">
              {buildStoreShareMessage(
                form.share_message,
                getStorePublicUrl(form.slug || slugify(form.name)),
              )}
            </p>
          </div>
          {store ? <StoreWhatsAppShare slug={store.slug} message={form.share_message} /> : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>WhatsApp</Label>
            <Input
              value={form.whatsapp}
              onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Instagram</Label>
            <Input
              value={form.instagram}
              placeholder="@sualoja"
              onChange={(e) => setForm({ ...form, instagram: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>DDD padrão da loja</Label>
            <Input
              inputMode="numeric"
              maxLength={2}
              value={form.default_ddd}
              onChange={(e) =>
                setForm({ ...form, default_ddd: e.target.value.replace(/\D/g, "").slice(0, 2) })
              }
            />
            <p className="text-xs text-muted-foreground">
              Usado quando o cliente informa um telefone sem DDD.
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Categoria</Label>
          <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STORE_CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label>Cor da marca</Label>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Cor ${color}`}
                onClick={() => setForm({ ...form, primary_color: color })}
                className={`size-8 rounded-full border-2 transition ${
                  form.primary_color === color ? "border-foreground" : "border-transparent"
                }`}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
        </div>

        {store && hasCouponPremiumAccess(store.plan, store.pro_trial_ends_at) ? (
          <CollapsibleSection
            title="Cupons e descontos"
            description="Crie códigos promocionais e controle quando ficam ativos"
          >
            <StoreCouponsManager storeId={store.id} />
          </CollapsibleSection>
        ) : null}

        <CollapsibleSection title="Aparência" description="Cores da marca e padrão visual Vitrini">
          <div
            className="rounded-xl border p-4"
            style={{ backgroundColor: form.background_color, color: form.text_color }}
          >
            <div
              className="flex items-center justify-between rounded-lg p-3"
              style={{ backgroundColor: form.primary_color, color: "#fff" }}
            >
              <span className="font-semibold">Prévia da sua loja</span>
              <button
                type="button"
                className="rounded-md px-3 py-1 text-xs font-semibold"
                style={{ backgroundColor: form.accent_color }}
              >
                Comprar
              </button>
            </div>
            <div className="mt-3 rounded-lg border p-3">
              <p className="font-semibold">Produto em destaque</p>
              <p className="mt-1 text-sm" style={{ color: form.secondary_color }}>
                Nova coleção disponível
              </p>
              <p className="mt-2 font-bold">R$ 129,90</p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300/50 bg-amber-50 p-3 dark:bg-amber-950/20">
            <div>
              <p className="text-sm font-semibold">Usar padrão Vitrini</p>
              <p className="text-xs text-muted-foreground">
                Aplique automaticamente uma combinação moderna e vistosa para sua loja.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPalettePreview((value) => !value)}
            >
              Aplicar padrão
            </Button>
          </div>
          {palettePreview ? (
            <div className="mt-3 space-y-3 rounded-lg border p-3">
              <p className="text-sm font-semibold">Prévia da paleta padrão</p>
              <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                <div
                  className="rounded p-3 text-white"
                  style={{ backgroundColor: VITRINI_PALETTE.primary_color }}
                >
                  Cabeçalho
                </div>
                <div
                  className="rounded p-3 text-white"
                  style={{ backgroundColor: VITRINI_PALETTE.secondary_color }}
                >
                  Menu
                </div>
                <div
                  className="rounded p-3"
                  style={{ backgroundColor: VITRINI_PALETTE.accent_color }}
                >
                  Destaque
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setPalettePreview(false)}>
                  Cancelar
                </Button>
                <Button type="button" onClick={() => void restorePalette()}>
                  Restaurar padrão
                </Button>
              </div>
            </div>
          ) : null}
          <div className="mt-4 space-y-3 rounded-lg border p-3">
            <div>
              <p className="text-sm font-semibold">Paleta da minha marca</p>
              <p className="text-xs text-muted-foreground">
                Escolha qualquer cor e defina onde ela será usada. As alterações são salvas junto
                com a loja.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {Object.entries(PALETTE_LABELS).map(([key, label]) => {
                const paletteKey = key as keyof typeof ADVANCED_PALETTE;
                const value = String(
                  form.theme_palette[paletteKey] ?? ADVANCED_PALETTE[paletteKey],
                );
                return (
                  <div key={key} className="flex items-center gap-2">
                    <input
                      type="color"
                      value={value}
                      aria-label={label}
                      className="size-9 cursor-pointer rounded border p-0.5"
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          theme_palette: {
                            ...current.theme_palette,
                            [paletteKey]: event.target.value,
                          },
                        }))
                      }
                    />
                    <div className="min-w-0 flex-1">
                      <Label className="text-xs">{label}</Label>
                      <Input
                        value={value}
                        maxLength={7}
                        className="h-8 font-mono text-xs uppercase"
                        onChange={(event) => {
                          const next = event.target.value;
                          if (/^#[0-9a-f]{0,6}$/i.test(next))
                            setForm((current) => ({
                              ...current,
                              theme_palette: { ...current.theme_palette, [paletteKey]: next },
                            }));
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="rounded-lg bg-muted/40 p-3">
              <p className="mb-2 text-xs font-semibold">Adicionar código de cor</p>
              <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <Input
                  placeholder="#90EE90"
                  value={customColorHex}
                  onChange={(event) => setCustomColorHex(event.target.value)}
                />
                <Input
                  placeholder="Nome da cor"
                  value={customColorName}
                  onChange={(event) => setCustomColorName(event.target.value)}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(customColorHex)) {
                      toast.error("Informe um código HEX válido.");
                      return;
                    }
                    setForm((current) => ({
                      ...current,
                      theme_palette: {
                        ...current.theme_palette,
                        custom_colors: [
                          ...(current.theme_palette.custom_colors ?? []),
                          {
                            name: customColorName.trim() || "Cor personalizada",
                            hex: customColorHex.toUpperCase(),
                          },
                        ],
                      },
                    }));
                    setCustomColorName("");
                  }}
                >
                  Adicionar
                </Button>
              </div>
              {form.theme_palette.custom_colors?.length ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {form.theme_palette.custom_colors.map(
                    (color: { name: string; hex: string }, index: number) => (
                      <span
                        key={`${color.hex}-${index}`}
                        className="inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs"
                      >
                        <span
                          className="size-3 rounded-full"
                          style={{ backgroundColor: color.hex }}
                        />
                        {color.name} {color.hex}
                      </span>
                    ),
                  )}
                </div>
              ) : null}
            </div>
          </div>
          <div className="mt-4 rounded-lg border p-3">
            <p className="text-sm font-semibold">Temas da loja</p>
            <p className="mb-3 text-xs text-muted-foreground">
              Escolha um tema para trocar a identidade visual completa. Depois, você pode ajustar
              qualquer cor individualmente.
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              {STORE_THEMES.map((theme) => (
                <button
                  key={theme.key}
                  type="button"
                  onClick={() => applyStoreTheme(theme)}
                  className="rounded-xl border p-3 text-left transition hover:-translate-y-0.5 hover:border-primary"
                >
                  <span className="block text-sm font-semibold">{stripEmoji(theme.name)}</span>
                  <span className="mt-2 flex gap-1">
                    {[
                      theme.colors.primary_color,
                      theme.colors.secondary_color,
                      theme.colors.accent_color,
                    ].map((color) => (
                      <span
                        key={color}
                        className="size-5 rounded-full border"
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-4 flex justify-end border-t pt-3">
              <Button type="button" onClick={() => void save()} disabled={saving}>
                {saving ? "Salvando tema..." : "Salvar modificações"}
              </Button>
            </div>
          </div>
        </CollapsibleSection>

        {store && isTechnologyStorefront(store.slug) ? (
          <CollapsibleSection
            title="Visibilidade da vitrine"
            description="Controle a exibição do catálogo, da busca e dos filtros na página pública"
            defaultOpen
          >
            <div className="flex flex-col gap-4 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <Label htmlFor="technology-catalog-visible" className="text-sm font-semibold">
                  Exibir catálogo, busca e filtros
                </Label>
                <p className="max-w-2xl text-xs leading-5 text-muted-foreground">
                  Desative para ocultar a busca, as categorias e a lista do catálogo. Os serviços em
                  destaque, o portfólio, as perguntas frequentes e o contato continuarão visíveis.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className="text-xs font-medium text-muted-foreground">
                  {technologyCatalogVisible ? "Visível" : "Oculto"}
                </span>
                <Switch
                  id="technology-catalog-visible"
                  checked={technologyCatalogVisible}
                  disabled={savingCatalogVisibility}
                  aria-label="Exibir catálogo, busca e filtros na vitrine TI"
                  onCheckedChange={(checked) => {
                    setTechnologyCatalogVisible(checked);
                    setForm((current) => ({
                      ...current,
                      theme_palette: {
                        ...current.theme_palette,
                        [TECHNOLOGY_CATALOG_VISIBILITY_KEY]: checked ? "true" : "false",
                      } as typeof current.theme_palette,
                    }));
                  }}
                />
              </div>
            </div>
            <div className="mt-4 flex justify-end">
              <Button
                type="button"
                onClick={() => void saveCatalogVisibility()}
                disabled={savingCatalogVisibility}
              >
                {savingCatalogVisibility ? "Salvando..." : "Salvar visibilidade"}
              </Button>
            </div>
          </CollapsibleSection>
        ) : null}

        <CollapsibleSection title="Banners" description="Sugestões por nicho e cópias editáveis">
          <p className="mb-3 text-sm text-muted-foreground">
            Sem problema. Encontramos algumas sugestões para o seu tipo de loja. Usar uma sugestão
            cria uma cópia editável e não altera o modelo original.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {BANNER_SUGGESTIONS.map((suggestion) => (
              <article key={suggestion.key} className="overflow-hidden rounded-xl border">
                <div
                  className="flex min-h-28 flex-col justify-end p-4 text-white"
                  style={{ background: suggestion.gradient }}
                >
                  <p className="text-lg font-bold uppercase">{stripEmoji(suggestion.title)}</p>
                  <p className="text-xs opacity-90">{stripEmoji(suggestion.subtitle)}</p>
                </div>
                <div className="space-y-2 p-3">
                  <p className="text-xs text-muted-foreground">
                    {stripEmoji(suggestion.niche)} · Banner promocional
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void addBannerSuggestion(suggestion)}
                  >
                    Usar este banner
                  </Button>
                </div>
              </article>
            ))}
          </div>
          {banners.data?.length ? (
            <div className="mt-4 space-y-2">
              <p className="text-sm font-semibold">Banners da sua loja</p>
              {banners.data.map((banner) => (
                <div
                  key={banner.id}
                  className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center"
                >
                  <div className="flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
                    {banner.image_url ? (
                      <img
                        src={banner.image_url}
                        alt={banner.title || "Miniatura do banner"}
                        className="size-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <span className="px-2 text-center text-xs text-muted-foreground">
                        Sem imagem
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{banner.title || "Banner sem título"}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {banner.subtitle || "Sem descrição cadastrada"}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {banner.is_active ? "Ativo na vitrine" : "Desativado"} ·{" "}
                      {banner.duration_seconds ?? 5}s por exibição
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={banner.is_active ? "default" : "outline"}>
                      {banner.is_active ? "Ativo" : "Desativado"}
                    </Badge>
                    <Switch
                      checked={banner.is_active}
                      aria-label={banner.is_active ? "Desativar banner" : "Ativar banner"}
                      onCheckedChange={(checked) => void toggleBannerActive(banner.id, checked)}
                    />
                    <label className="inline-flex cursor-pointer items-center rounded-md border px-3 py-2 text-xs font-medium hover:bg-accent">
                      Substituir imagem
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        disabled={uploadingBannerImages}
                        onChange={(event) => {
                          const file = event.currentTarget.files?.[0];
                          if (file) void replaceBannerImage(banner.id, file);
                          event.currentTarget.value = "";
                        }}
                      />
                    </label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const draft = banner as unknown as EditableBanner;
                        setSelectedBanner(draft);
                        setBannerDraft({ ...draft });
                      }}
                    >
                      Editar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={() => void deleteBanner(banner.id, banner.title)}
                    >
                      Apagar
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </CollapsibleSection>

        <Dialog
          open={Boolean(selectedBanner)}
          onOpenChange={(open) => !open && setSelectedBanner(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Editar banner</DialogTitle>
            </DialogHeader>
            {bannerDraft ? (
              <div className="space-y-3">
                <div>
                  <Label>Título</Label>
                  <Input
                    value={bannerDraft.title}
                    onChange={(event) =>
                      setBannerDraft({ ...bannerDraft, title: event.target.value })
                    }
                  />
                </div>
                <div>
                  <Label>Subtítulo</Label>
                  <Textarea
                    value={bannerDraft.subtitle}
                    onChange={(event) =>
                      setBannerDraft({ ...bannerDraft, subtitle: event.target.value })
                    }
                  />
                </div>
                <div>
                  <Label>Texto do botão</Label>
                  <Input
                    value={bannerDraft.cta_label}
                    onChange={(event) =>
                      setBannerDraft({ ...bannerDraft, cta_label: event.target.value })
                    }
                  />
                </div>
                <div>
                  <Label>Link</Label>
                  <Input
                    value={bannerDraft.cta_href}
                    onChange={(event) =>
                      setBannerDraft({ ...bannerDraft, cta_href: event.target.value })
                    }
                    placeholder={
                      isFashionPremiumStore
                        ? "#catalogo ou https://..."
                        : "#produtos ou https://..."
                    }
                  />
                </div>
                <div>
                  <Label>Tempo de exibição (segundos)</Label>
                  <Input
                    type="number"
                    min={2}
                    max={60}
                    step={1}
                    value={bannerDraft.duration_seconds}
                    onChange={(event) =>
                      setBannerDraft({
                        ...bannerDraft,
                        duration_seconds: Number(event.target.value),
                      })
                    }
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    De 2 a 60 segundos antes de passar automaticamente ao próximo banner.
                  </p>
                </div>
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="text-sm font-medium">Textos do banner</p>
                    <p className="text-xs text-muted-foreground">
                      {isFashionPremiumStore
                        ? "Exibir título e subtítulo cadastrados no banner"
                        : "Exibir título, subtítulo e botão sobre a imagem"}
                    </p>
                  </div>
                  <Switch
                    checked={bannerDraft.content_visible}
                    onCheckedChange={(checked) =>
                      setBannerDraft({ ...bannerDraft, content_visible: checked })
                    }
                  />
                </div>
                {isFashionPremiumStore ? (
                  <div className="flex items-center justify-between rounded-lg border p-3">
                    <div>
                      <p className="text-sm font-medium">Botão do banner</p>
                      <p className="text-xs text-muted-foreground">
                        Oculto por padrão. Ao ocultar, clicar no banner abre o link configurado.
                      </p>
                    </div>
                    <Switch
                      checked={bannerDraft.cta_visible === true}
                      aria-label="Exibir botão do banner"
                      onCheckedChange={(checked) =>
                        setBannerDraft({ ...bannerDraft, cta_visible: checked })
                      }
                    />
                  </div>
                ) : null}
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="text-sm font-medium">Banner ativo</p>
                    <p className="text-xs text-muted-foreground">
                      Exibir este banner na vitrine pública
                    </p>
                  </div>
                  <Switch
                    checked={bannerDraft.is_active}
                    onCheckedChange={(checked) =>
                      setBannerDraft({ ...bannerDraft, is_active: checked })
                    }
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" onClick={() => setSelectedBanner(null)}>
                    Cancelar
                  </Button>
                  <Button type="button" onClick={() => void saveBannerDraft()}>
                    Salvar banner
                  </Button>
                </div>
              </div>
            ) : null}
          </DialogContent>
        </Dialog>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Logo</Label>
            <Input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) uploadImage("logo_url", file);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Banner principal</Label>
            {!store?.banner_url?.trim() && defaultFashionStoreBanner ? (
              <div className="overflow-hidden rounded-xl border">
                <img
                  src={defaultFashionStoreBanner}
                  alt={`Banner padrão para ${form.category}`}
                  loading="lazy"
                  className="aspect-[2.4/1] w-full object-cover"
                />
                <p className="px-3 py-2 text-xs text-muted-foreground">
                  Imagem padrão do segmento. Envie outra imagem abaixo para substituí-la.
                </p>
              </div>
            ) : null}
            <Input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) uploadImage("banner_url", file);
              }}
            />
            <div className="mt-3 space-y-2 rounded-lg border border-dashed p-3">
              <Label htmlFor="storefront-banner-images">Adicionar imagens rotativas</Label>
              <Input
                id="storefront-banner-images"
                type="file"
                accept="image/*"
                multiple
                disabled={uploadingBannerImages}
                onChange={(event) => {
                  void addBannerImages(event.currentTarget.files);
                  event.currentTarget.value = "";
                }}
              />
              <p className="text-xs text-muted-foreground">
                Selecione uma ou mais imagens. Para lojas Premium de Roupas, Roupas Esportivas e
                Roupas de Treino / Academia, cada imagem terá sua própria miniatura, descrição e
                opção de substituição na lista de banners abaixo. Máximo de 10 MB por imagem.
              </p>
              {uploadingBannerImages ? (
                <p className="text-xs font-medium" role="status">
                  Enviando imagens…
                </p>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">
              {defaultFashionStoreBanner
                ? "Para Roupas, Roupas Esportivas e Roupas de Treino / Academia, o banner padrão é usado enquanto não houver uma imagem própria. "
                : null}
              Tamanho ideal: <span className="font-medium">1920 x 400 pixels</span> (proporção
              larga). Use JPG ou PNG de até 5 MB. A imagem é centralizada e cobre toda a largura da
              página; mantenha o conteúdo importante no meio.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Tipo da chave Pix</Label>
            <Select
              value={form.pix_key_type}
              onValueChange={(v) => setForm({ ...form, pix_key_type: v })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PIX_KEY_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Chave Pix</Label>
            <Input
              value={form.pix_key}
              onChange={(e) => setForm({ ...form, pix_key: e.target.value })}
            />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-lg border border-border p-3">
          <div>
            <p className="text-sm font-medium">Loja ativa</p>
            <p className="text-xs text-muted-foreground">
              Desative para deixar sua vitrine temporariamente fora do ar.
            </p>
          </div>
          <Switch
            checked={form.is_active}
            onCheckedChange={(checked) => setForm({ ...form, is_active: checked })}
          />
        </div>

        <div className="space-y-3 rounded-lg border border-border p-3">
          <p className="text-sm font-semibold">Formas de pagamento</p>

          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Aceitar Pix à vista</p>
              <p className="text-xs text-muted-foreground">
                O cliente paga direto na sua chave Pix.
              </p>
            </div>
            <Switch
              checked={form.accept_pix}
              onCheckedChange={(checked) => setForm({ ...form, accept_pix: checked })}
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Permitir parcelamento {isPro ? "" : "(PRO)"}</p>
              <p className="text-xs text-muted-foreground">
                Parcelamento combinado direto com o cliente, sem banco ou cartão. Você recebe cada
                parcela por Pix e confirma manualmente.
              </p>
            </div>
            <Switch
              disabled={!isPro}
              checked={form.allow_installments && isPro}
              onCheckedChange={(checked) => setForm({ ...form, allow_installments: checked })}
            />
          </div>

          {form.allow_installments && isPro ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Máximo de parcelas</Label>
                <Select
                  value={String(form.max_installments)}
                  onValueChange={(v) => setForm({ ...form, max_installments: Number(v) })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        {n}x
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Valor mínimo por parcela (R$)</Label>
                <Input
                  type="number"
                  min={1}
                  step="0.01"
                  value={form.min_installment_amount}
                  onChange={(e) =>
                    setForm({ ...form, min_installment_amount: Number(e.target.value) })
                  }
                />
              </div>
            </div>
          ) : null}

          {isFashionPremiumStore ? (
            <div className="space-y-3 rounded-lg border border-primary/20 bg-primary/5 p-3">
              <div>
                <p className="text-sm font-semibold">Pagamento com cartão / Mercado Pago</p>
                <p className="text-xs text-muted-foreground">
                  Conecte a sua própria conta Mercado Pago para receber pagamentos das vendas da
                  vitrine. O Vitrini não recebe nem armazena os dados do cartão.
                </p>
              </div>
              {marketplaceConnection.data?.connected ? (
                <div className="flex flex-col gap-3 rounded-md border bg-background p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-medium">Conta conectada</p>
                    <p className="text-xs text-muted-foreground">
                      {marketplaceConnection.data.nickname || "Conta Mercado Pago autorizada"}
                      {marketplaceConnection.data.merchantId
                        ? ` · ID ${marketplaceConnection.data.merchantId}`
                        : ""}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={marketplaceBusy}
                    onClick={disconnectStoreMarketplace}
                  >
                    Desconectar
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-muted-foreground">
                    Nenhuma conta autorizada. A conexão será feita na página oficial do Mercado
                    Pago.
                  </p>
                  <Button type="button" disabled={marketplaceBusy} onClick={connectMarketplace}>
                    {marketplaceBusy ? "Abrindo Mercado Pago..." : "Conectar Mercado Pago"}
                  </Button>
                </div>
              )}
              <p className="text-[11px] text-muted-foreground">
                Disponível somente para Roupas, Roupas Esportivas e Roupas de Treino / Academia com
                acesso Premium.
              </p>
            </div>
          ) : null}
        </div>

        {feedback ? (
          <p
            role="status"
            className={`rounded-lg border p-3 text-sm ${
              feedback.type === "success"
                ? "border-primary/30 bg-primary/10 text-primary"
                : "border-destructive/30 bg-destructive/10 text-destructive"
            }`}
          >
            {feedback.text}
          </p>
        ) : null}

        <Button className="h-11 w-full" disabled={saving} onClick={save}>
          {saving ? "Salvando..." : "Salvar alterações"}
        </Button>
      </div>
      {store ? (
        <section className="mt-5 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-destructive">Zona de perigo</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Excluir sua loja remove permanentemente a vitrine e dados vinculados, como produtos,
                categorias, pedidos, vendas e registros de histórico relacionados.
              </p>
            </div>
            <Button
              type="button"
              variant="destructive"
              disabled={deletingStore}
              onClick={() => setDeleteDialogOpen(true)}
            >
              Excluir loja
            </Button>
          </div>
          <AlertDialog
            open={deleteDialogOpen}
            onOpenChange={(open) => !deletingStore && setDeleteDialogOpen(open)}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Tem certeza que deseja excluir sua loja?</AlertDialogTitle>
                <AlertDialogDescription>
                  Esta ação é permanente e pode apagar pedidos, vendas, histórico financeiro e logs
                  relacionados. Assinaturas PRO pendentes ou em andamento precisam estar canceladas;
                  o sistema não as cancela automaticamente.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={deletingStore}>Não</AlertDialogCancel>
                <AlertDialogAction
                  disabled={deletingStore}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  onClick={(event) => {
                    event.preventDefault();
                    void confirmDeleteStore();
                  }}
                >
                  {deletingStore ? "Excluindo..." : "Sim"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </section>
      ) : null}
    </AppShell>
  );
}
