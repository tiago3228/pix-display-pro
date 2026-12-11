import { isConfectioneryStoreCategory } from "./store-niche.ts";

export const DEFAULT_CONFECTIONERY_BANNERS = [
  {
    key: "confectionery-layers",
    title: "Camadas de sabor",
    subtitle: "Bolos no pote preparados para adoçar seu dia.",
    ctaLabel: "Ver produtos",
    ctaHref: "#produtos",
    imageUrl: "/assets/confeitaria/default-banner-camadas.webp",
    gradient: "linear-gradient(120deg,#7c2d12,#f97316)",
    durationSeconds: 5,
    contentVisible: true,
    ctaVisible: false,
  },
  {
    key: "confectionery-sweet-moment",
    title: "Um doce momento",
    subtitle: "Escolha seus sabores favoritos e faça seu pedido.",
    ctaLabel: "Ver produtos",
    ctaHref: "#produtos",
    imageUrl: "/assets/confeitaria/default-banner-frutas.webp",
    gradient: "linear-gradient(120deg,#831843,#fb7185)",
    durationSeconds: 5,
    contentVisible: true,
    ctaVisible: false,
  },
] as const;

type ConfectioneryBannerFallbackOptions = {
  isPremium: boolean;
  category: string | null | undefined;
  hasConfiguredBanners: boolean;
};

export function getDefaultConfectioneryBanners({
  isPremium,
  category,
  hasConfiguredBanners,
}: ConfectioneryBannerFallbackOptions) {
  if (!isPremium || !isConfectioneryStoreCategory(category) || hasConfiguredBanners) return [];
  return DEFAULT_CONFECTIONERY_BANNERS;
}
