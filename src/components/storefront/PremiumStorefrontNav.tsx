import { MessageCircle, Share2, ShoppingBag, UserRound } from "lucide-react";
import type { Storefront } from "@/lib/storefront.functions";
import { stripEmoji, whatsappLink } from "@/lib/format";
import { StoreLogoPreview } from "@/components/storefront/StoreLogoPreview";
import { Button } from "@/components/ui/button";

type Store = NonNullable<Storefront>["store"];

type PremiumStorefrontNavProps = {
  store: Store;
  variant?: "default" | "fashion";
  cartCount?: number;
  onOpenCart?: () => void;
  onOpenAccount?: () => void;
  onShareStore?: () => void | Promise<void>;
};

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
  const username = raw
    .replace(/^@+/, "")
    .replace(/^(?:www\.)?instagram\.com\/?/i, "")
    .split(/[?#/]/, 1)[0];
  return username ? `https://www.instagram.com/${encodeURIComponent(username)}/` : null;
}

export function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" role="img">
      <path fill="currentColor" d="M12 2a10 10 0 0 0-8.66 15L2.2 21.1l4.18-1.1A10 10 0 1 0 12 2Z" />
      <path
        fill="white"
        d="M16.7 13.88c-.25-.13-1.48-.73-1.71-.81-.23-.08-.4-.13-.57.13-.17.25-.65.81-.8.98-.15.17-.3.19-.55.06-.25-.13-1.05-.39-2-1.24-.74-.66-1.24-1.47-1.39-1.72-.15-.25-.02-.39.11-.52.12-.12.25-.3.38-.45.13-.15.17-.25.25-.42.08-.17.04-.32-.02-.45-.06-.13-.57-1.37-.78-1.88-.2-.49-.41-.43-.57-.44h-.49c-.17 0-.45.06-.68.32-.23.25-.89.87-.89 2.12 0 1.25.91 2.46 1.04 2.63.13.17 1.79 2.74 4.34 3.84.61.26 1.09.42 1.46.53.61.19 1.17.16 1.61.1.49-.07 1.48-.61 1.69-1.2.21-.59.21-1.1.15-1.2-.06-.1-.23-.16-.48-.29Z"
      />
    </svg>
  );
}

export function InstagramBrandIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" role="img">
      <defs>
        <linearGradient
          id="instagram-brand-gradient"
          x1="3"
          y1="21"
          x2="21"
          y2="3"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FFD600" />
          <stop offset="0.45" stopColor="#FF7A00" />
          <stop offset="0.72" stopColor="#FF0169" />
          <stop offset="1" stopColor="#D300C5" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="18" height="18" rx="5" fill="url(#instagram-brand-gradient)" />
      <circle cx="12" cy="12" r="4.25" stroke="white" strokeWidth="1.8" />
      <circle cx="17.25" cy="6.75" r="1.1" fill="white" />
    </svg>
  );
}

export function PremiumStorefrontNav({
  store,
  variant = "default",
  cartCount = 0,
  onOpenCart,
  onOpenAccount,
  onShareStore,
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
              aria-label={`Ir para a loja ${stripEmoji(store.name)}`}
            >
              <StoreLogoPreview
                logo={store.logo}
                storeName={stripEmoji(store.name)}
                primaryColor={store.primary_color}
                accentColor={store.accent_color}
                className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-card shadow-sm sm:size-11"
              />
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold tracking-tight sm:text-base">
                  {stripEmoji(store.name)}
                </span>
                <span className="hidden text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground sm:block">
                  Moda Premium
                </span>
                {store.description ? (
                  <span
                    className="hidden max-w-[12rem] break-words text-[9px] leading-tight text-muted-foreground sm:block sm:max-w-[18rem] sm:text-[10px]"
                    title={stripEmoji(store.description ?? "")}
                  >
                    {stripEmoji(store.description ?? "")}
                  </span>
                ) : null}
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

            <div className="ml-auto flex shrink-0 items-center gap-1.5 lg:ml-5">
              <a
                href={whatsappLink(
                  store.whatsapp,
                  `Olá, ${stripEmoji(store.seller_name || store.name)}!`,
                )}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Abrir conversa no WhatsApp"
                title="WhatsApp"
                className="inline-flex size-9 items-center justify-center rounded-full border transition hover:-translate-y-0.5 hover:shadow-sm"
                style={{ borderColor: store.accent_color, color: "#25D366" }}
              >
                <WhatsAppIcon className="size-[1.05rem]" />
              </a>
              {instagramHref(store.instagram) ? (
                <a
                  href={instagramHref(store.instagram) ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Abrir Instagram da loja"
                  title="Instagram"
                  className="inline-flex size-9 items-center justify-center rounded-full border transition hover:-translate-y-0.5 hover:shadow-sm"
                  style={{ borderColor: store.accent_color }}
                >
                  <InstagramBrandIcon className="size-[1.05rem]" />
                </a>
              ) : null}
              <button
                type="button"
                title="Compartilhar essa loja"
                aria-label={`Compartilhar essa loja: ${stripEmoji(store.name)}`}
                className="inline-flex size-9 items-center justify-center rounded-full border transition hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                style={{ borderColor: store.accent_color, color: store.secondary_color }}
                onClick={() => void onShareStore?.()}
              >
                <Share2 className="size-[1.05rem]" aria-hidden="true" />
              </button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 w-9 shrink-0 p-0 sm:w-auto sm:px-3"
                aria-label="Entrar na conta"
                title="Entrar"
                onClick={onOpenAccount}
              >
                <UserRound className="size-4 sm:hidden" aria-hidden="true" />
                <span className="hidden sm:inline">Entrar</span>
              </Button>
              <Button
                type="button"
                size="sm"
                className="size-9 gap-2 rounded-full p-0 shadow-sm sm:w-auto sm:px-3"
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
          storeName={stripEmoji(store.name)}
          primaryColor={store.primary_color}
          accentColor={store.accent_color}
          className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-card"
        />
        <a
          href={`/s/${store.slug}`}
          className="min-w-0"
          aria-label={`Ir para a loja ${stripEmoji(store.name)}`}
        >
          <span className="block truncate text-sm font-bold sm:text-base">
            {stripEmoji(store.name)}
          </span>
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
        href={whatsappLink(store.whatsapp, `Olá, ${stripEmoji(store.seller_name || store.name)}!`)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
        style={{ backgroundColor: store.button_color }}
      >
        <MessageCircle className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">Falar pelo WhatsApp</span>
        <span className="sm:hidden">WhatsApp</span>
      </a>
      <Button type="button" variant="outline" size="sm" onClick={onOpenAccount}>
        Entrar
      </Button>
    </div>
  );
}
