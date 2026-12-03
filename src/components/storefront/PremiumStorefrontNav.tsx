import { MessageCircle, ShoppingBag } from "lucide-react";
import type { Storefront } from "@/lib/storefront.functions";
import { whatsappLink } from "@/lib/format";
import { StoreLogoPreview } from "@/components/storefront/StoreLogoPreview";
import { Button } from "@/components/ui/button";

type Store = NonNullable<Storefront>["store"];

type PremiumStorefrontNavProps = {
  store: Store;
  variant?: "default" | "fashion";
  cartCount?: number;
  onOpenCart?: () => void;
};

export function PremiumStorefrontNav({
  store,
  variant = "default",
  cartCount = 0,
  onOpenCart,
}: PremiumStorefrontNavProps) {
  if (variant === "fashion") {
    return (
      <header className="fashion-premium-nav sticky top-0 z-40 border-b backdrop-blur-xl">
        <div className="fashion-announcement-bar">
          <span>NOVIDADES E LANÇAMENTOS</span>
          <span aria-hidden="true">•</span>
          <span>ENCONTRE SEU PRÓXIMO LOOK</span>
          <span aria-hidden="true">•</span>
          <span>ATENDIMENTO PELO WHATSAPP</span>
        </div>
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex min-h-[4.25rem] items-center gap-3">
            <a
              href={`/s/${store.slug}`}
              className="flex min-w-0 items-center gap-3"
              aria-label={`Ir para a loja ${store.name}`}
            >
              <StoreLogoPreview
                logo={store.logo}
                storeName={store.name}
                primaryColor={store.primary_color}
                accentColor={store.accent_color}
                className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-card shadow-sm sm:size-11"
              />
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold tracking-tight sm:text-base">
                  {store.name}
                </span>
                <span className="hidden text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground sm:block">
                  Moda Premium
                </span>
              </span>
            </a>

            <nav
              aria-label="Navegação da vitrine de moda"
              className="ml-auto hidden items-center gap-6 text-sm font-semibold lg:flex"
            >
              <a className="fashion-premium-nav__link" href="#inicio">
                Início
              </a>
              <a className="fashion-premium-nav__link" href="#categorias">
                Coleções
              </a>
              <a className="fashion-premium-nav__link" href="#catalogo">
                Catálogo
              </a>
              <a className="fashion-premium-nav__link" href="#contato">
                Sobre a marca
              </a>
            </nav>

            <div className="ml-auto flex shrink-0 items-center gap-2 lg:ml-5">
              <a
                href={whatsappLink(store.whatsapp, `Olá, ${store.seller_name || store.name}!`)}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden min-h-10 items-center justify-center gap-2 rounded-full border px-4 text-sm font-semibold transition hover:-translate-y-0.5 hover:shadow-sm sm:inline-flex"
                style={{ borderColor: store.accent_color, color: store.secondary_color }}
              >
                <MessageCircle className="size-4" aria-hidden="true" />
                WhatsApp
              </a>
              <Button
                type="button"
                size="sm"
                className="min-h-10 gap-2 rounded-full px-3 shadow-sm sm:px-4"
                style={{ backgroundColor: store.button_color }}
                aria-label={`Abrir carrinho, ${cartCount} ${cartCount === 1 ? "item" : "itens"}`}
                onClick={onOpenCart}
              >
                <ShoppingBag className="size-4" />
                <span className="hidden sm:inline">Sacola</span>
                {cartCount ? (
                  <span className="rounded-full bg-white/20 px-1.5 text-xs">{cartCount}</span>
                ) : null}
              </Button>
            </div>
          </div>
          <nav
            aria-label="Atalhos da vitrine de moda"
            className="-mx-1 flex gap-5 overflow-x-auto pb-2 text-xs font-semibold lg:hidden [scrollbar-width:none]"
          >
            <a className="fashion-premium-nav__link whitespace-nowrap" href="#inicio">
              Início
            </a>
            <a className="fashion-premium-nav__link whitespace-nowrap" href="#categorias">
              Coleções
            </a>
            <a className="fashion-premium-nav__link whitespace-nowrap" href="#catalogo">
              Catálogo
            </a>
            <a className="fashion-premium-nav__link whitespace-nowrap" href="#contato">
              Sobre a marca
            </a>
          </nav>
        </div>
      </header>
    );
  }

  return (
    <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 pt-5 sm:pt-6">
      <div className="flex min-w-0 items-center gap-3">
        <StoreLogoPreview
          logo={store.logo}
          storeName={store.name}
          primaryColor={store.primary_color}
          accentColor={store.accent_color}
          className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-card"
        />
        <a
          href={`/s/${store.slug}`}
          className="min-w-0"
          aria-label={`Ir para a loja ${store.name}`}
        >
          <span className="block truncate text-sm font-bold sm:text-base">{store.name}</span>
          <span className="block text-xs text-muted-foreground">Vitrine Premium</span>
        </a>
      </div>
      <nav aria-label="Navegação da vitrine" className="hidden items-center gap-5 text-sm lg:flex">
        <a className="transition hover:text-[var(--store-links)]" href="#inicio">
          Início
        </a>
        <a className="transition hover:text-[var(--store-links)]" href="#catalogo">
          Catálogo
        </a>
        <a className="transition hover:text-[var(--store-links)]" href="#contato">
          Contato
        </a>
      </nav>
      <a
        href={whatsappLink(store.whatsapp, `Olá, ${store.seller_name || store.name}!`)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
        style={{ backgroundColor: store.button_color }}
      >
        <MessageCircle className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">Falar pelo WhatsApp</span>
        <span className="sm:hidden">WhatsApp</span>
      </a>
    </div>
  );
}
