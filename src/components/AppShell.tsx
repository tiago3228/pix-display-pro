import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  BarChart3,
  Bell,
  BellRing,
  Boxes,
  Calculator,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Gem,
  Download,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Camera,
  MessageSquarePlus,
  Package,
  Plus,
  QrCode,
  Computer,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Store,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  setActiveStoreId,
  useIsAdmin,
  useMyStore,
  useMyStores,
  type MyStore,
} from "@/hooks/useAuth";
import { useProPricing } from "@/hooks/usePricing";
import { brl } from "@/lib/format";
import { getPushPublicKey, savePushSubscription } from "@/lib/push.functions";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { BackButton } from "@/components/BackButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { isAppInstalled, openInstallPrompt } from "@/lib/install-app";
import { isFashionStoreCategory } from "@/lib/store-niche";

const NAV = [
  { to: "/dashboard", label: "Dashboard", short: "Início", icon: LayoutDashboard, featured: false },
  { to: "/produtos", label: "Produtos", short: "Produtos", icon: Package, featured: false },
  { to: "/estoque", label: "Estoque", short: "Estoque", icon: Boxes, featured: false },
  {
    to: "/produtos-ia",
    label: "Cadastro por foto (IA)",
    short: "Foto IA",
    icon: Camera,
    featured: false,
  },
  { to: "/calculadora", label: "Calculadora", short: "Calcular", icon: Calculator, featured: true },
  { to: "/pedidos", label: "Pedidos", short: "Pedidos", icon: ShoppingCart, featured: false },
  { to: "/cobrancas", label: "Cobranças", short: "Cobranças", icon: Wallet, featured: false },

  {
    to: "/faturamento",
    label: "Faturamento",
    short: "Faturamento",
    icon: BarChart3,
    featured: false,
  },
  { to: "/minha-loja", label: "Minha Loja", short: "Loja", icon: Store, featured: false },
  { to: "/entrega", label: "Entrega e frete", short: "Frete", icon: Truck, featured: false },
  {
    to: "/lojas-premium",
    label: "Lojas Premium",
    short: "Premium",
    icon: Sparkles,
    featured: true,
  },
  { to: "/qrcodes", label: "QR Codes", short: "QR Codes", icon: QrCode, featured: false },
  { to: "/clientes", label: "Clientes", short: "Clientes", icon: Users, featured: false },
  {
    to: "/configuracoes",
    label: "Configurações",
    short: "Ajustes",
    icon: Settings,
    featured: false,
  },
  { to: "/assinatura", label: "Assinatura", short: "PRO", icon: CreditCard, featured: false },
  {
    to: "/como-funciona",
    label: "Como funciona",
    short: "Ajuda",
    icon: HelpCircle,
    featured: false,
  },
  {
    to: "/feedback",
    label: "Reportar problemas",
    short: "Feedback",
    icon: MessageSquarePlus,
    featured: false,
  },
] as const;

function StoreSelector({
  stores,
  activeStoreId,
  onChange,
}: {
  stores: MyStore[];
  activeStoreId: string;
  onChange: (storeId: string) => void;
}) {
  if (stores.length === 0) return null;
  return (
    <div className="mt-1 flex min-w-0 items-center gap-1.5">
      <Select value={activeStoreId} onValueChange={onChange}>
        <SelectTrigger
          className="h-8 min-w-0 max-w-56 flex-1 border-0 bg-muted/60 px-2 text-xs font-medium sm:max-w-64"
          aria-label="Selecionar loja ativa"
        >
          <Store className="mr-1.5 size-3.5 shrink-0 text-muted-foreground" />
          <SelectValue placeholder="Loja ativa" />
        </SelectTrigger>
        <SelectContent>
          {stores.map((item) => (
            <SelectItem key={item.id} value={item.id}>
              {item.name} · {item.category}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        asChild
        variant="ghost"
        size="icon"
        className="size-8 shrink-0"
        aria-label="Criar outra loja"
      >
        <Link to="/onboarding" search={{ mode: "new" }} title="Criar outra loja">
          <Plus className="size-4" />
        </Link>
      </Button>
    </div>
  );
}

// Usa o mesmo service worker do app (/sw.js, que importa /push-sw.js) para não haver
// dois workers disputando o escopo "/". Aguarda até existir um worker ativo.
async function getPushRegistration(): Promise<ServiceWorkerRegistration> {
  const stale = await navigator.serviceWorker.getRegistrations();
  await Promise.all(
    stale
      .filter((r) =>
        [r.active, r.waiting, r.installing].some((w) => w?.scriptURL.endsWith("/push-sw.js")),
      )
      .map((r) => r.unregister()),
  );
  const registered = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  if (registered.waiting) {
    registered.waiting.postMessage({ type: "SKIP_WAITING" });
  }
  const registration = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("O service worker não ficou ativo a tempo.")), 15000),
    ),
  ]);
  if (!registration.active) throw new Error("Service worker sem worker ativo.");
  return registration;
}

function urlBase64ToUint8Array(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((character) => character.charCodeAt(0)));
}

export function AppShell({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: isAdmin, isLoading: adminLoading } = useIsAdmin();
  const { data: store, isLoading: storeLoading } = useMyStore();
  const { data: ownedStores = [] } = useMyStores();
  const { price: proPrice } = useProPricing();
  const visibleNavItems = NAV.filter(
    (item) =>
      (item.to !== "/entrega" || isFashionStoreCategory(store?.category)) &&
      (item.to !== "/estoque" || store?.plan === "pro"),
  );
  const mobilePriorityPaths = ["/dashboard", "/produtos", "/pedidos", "/estoque"];
  const prioritizedMobileItems = [
    ...visibleNavItems.filter((item) => mobilePriorityPaths.includes(item.to)),
    ...visibleNavItems.filter((item) => !mobilePriorityPaths.includes(item.to)),
  ];
  const mobileNavItems = prioritizedMobileItems.slice(0, 4);
  const mobileMoreItems = prioritizedMobileItems.slice(4);
  const [moreOpen, setMoreOpen] = useState(false);
  const [appInstalled, setAppInstalled] = useState(false);
  const sidebarAreaRef = useRef<HTMLDivElement | null>(null);
  const [canScrollSidebarUp, setCanScrollSidebarUp] = useState(false);
  const [canScrollSidebarDown, setCanScrollSidebarDown] = useState(false);
  const getPublicKey = useServerFn(getPushPublicKey);
  const saveSubscription = useServerFn(savePushSubscription);
  const [pushReady, setPushReady] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushPermission, setPushPermission] = useState<NotificationPermission | "unsupported">(
    "default",
  );
  const [ordersAcknowledgedAt, setOrdersAcknowledgedAt] = useState(0);
  useEffect(() => {
    const updateInstallState = () => setAppInstalled(isAppInstalled());
    updateInstallState();
    window.addEventListener("appinstalled", updateInstallState);
    return () => window.removeEventListener("appinstalled", updateInstallState);
  }, []);
  const ordersAlertKey = store?.id ? `vitrini:orders-alert:${store.id}` : null;
  const { data: alertOrders = [] } = useQuery({
    queryKey: ["orders-alert", store?.id],
    enabled: Boolean(store?.id),
    refetchInterval: 15000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("id, status, created_at")
        .eq("store_id", store!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).filter((order) => !["entregue", "cancelado"].includes(order.status));
    },
  });

  useEffect(() => {
    const area = sidebarAreaRef.current;
    const viewport = area?.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]");
    if (!area || !viewport) return;

    const updateScrollButtons = () => {
      setCanScrollSidebarUp(viewport.scrollTop > 2);
      setCanScrollSidebarDown(
        viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop > 2,
      );
    };

    updateScrollButtons();
    viewport.addEventListener("scroll", updateScrollButtons, { passive: true });
    const observer = new ResizeObserver(updateScrollButtons);
    observer.observe(viewport);
    if (viewport.firstElementChild) observer.observe(viewport.firstElementChild);
    return () => {
      viewport.removeEventListener("scroll", updateScrollButtons);
      observer.disconnect();
    };
  }, [isAdmin]);

  function scrollSidebar(direction: "up" | "down") {
    const viewport = sidebarAreaRef.current?.querySelector<HTMLElement>(
      "[data-radix-scroll-area-viewport]",
    );
    if (!viewport) return;
    viewport.scrollBy({
      top: (direction === "down" ? 1 : -1) * Math.max(180, viewport.clientHeight * 0.7),
      behavior: "smooth",
    });
  }

  useEffect(() => {
    if (!ordersAlertKey || typeof window === "undefined") {
      setOrdersAcknowledgedAt(0);
      return;
    }
    setOrdersAcknowledgedAt(Number(window.localStorage.getItem(ordersAlertKey) ?? 0));
  }, [ordersAlertKey]);

  useEffect(() => {
    if (!store?.id) return;
    const channel = supabase
      .channel(`orders-alert-${store.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders", filter: `store_id=eq.${store.id}` },
        () => {
          void queryClient.invalidateQueries({ queryKey: ["orders-alert", store.id] });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [store?.id, queryClient]);

  const hasOpenOrders = alertOrders.length > 0;
  const newestOpenOrderAt = alertOrders.reduce(
    (latest, order) => Math.max(latest, new Date(order.created_at).getTime()),
    0,
  );
  const hasUnacknowledgedOrders = hasOpenOrders && newestOpenOrderAt > ordersAcknowledgedAt;

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPushPermission("unsupported");
      return;
    }
    setPushPermission(window.Notification.permission);
    if (!store?.id || !("serviceWorker" in navigator) || !("PushManager" in window)) return;
    void getPushRegistration()
      .then(async (registration) => {
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) setPushReady(true);
      })
      .catch((error) => console.warn("[push] registro inicial falhou", error));
  }, [store?.id]);

  async function enablePushNotifications() {
    if (pushBusy) return;
    if (!store?.id || typeof window === "undefined" || !("Notification" in window)) return;
    setPushBusy(true);
    let step = "início";
    try {
      if (
        !window.isSecureContext ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window)
      ) {
        throw new Error("Este navegador ou endereço não oferece suporte a notificações Push.");
      }
      const isIos =
        /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const isStandalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
      if (isIos && !isStandalone) {
        throw new Error(
          "No iPhone/iPad, use Compartilhar → Adicionar à Tela de Início e abra o Vitrini pelo ícone instalado.",
        );
      }
      step = "buscar chave pública";
      const { publicKey: rawPublicKey, keyPairValid } = await getPublicKey();
      const publicKey = rawPublicKey?.trim().replace(/^['"]|['"]$/g, "");
      console.info("[push] chave recebida", { length: publicKey?.length, keyPairValid });
      if (!publicKey) {
        throw new Error("A chave VAPID pública não está configurada no servidor.");
      }
      if (keyPairValid === false) {
        throw new Error("As chaves VAPID pública e privada do servidor não formam um par válido.");
      }
      step = "permissão";
      const permission = await window.Notification.requestPermission();
      setPushPermission(permission);
      if (permission !== "granted") {
        throw new Error("Permita as notificações do navegador para receber novos pedidos.");
      }
      step = "service worker";
      const registration = await getPushRegistration();
      console.info("[push] service worker ativo", {
        scope: registration.scope,
        script: registration.active?.scriptURL,
      });
      step = "converter chave";
      const applicationServerKey = urlBase64ToUint8Array(publicKey);
      if (applicationServerKey.length !== 65 || applicationServerKey[0] !== 4) {
        throw new Error("A chave VAPID pública configurada é inválida.");
      }
      step = "pushManager.subscribe";
      const existing = await registration.pushManager.getSubscription();
      if (existing) await existing.unsubscribe().catch(() => undefined);
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      });
      console.info("[push] inscrição criada", { endpoint: subscription.endpoint.slice(0, 60) });
      const json = subscription.toJSON();
      const p256dh = json.keys?.["p256dh"];
      const auth = json.keys?.["auth"];
      if (!p256dh || !auth) throw new Error("Assinatura incompleta");
      step = "salvar assinatura";
      await saveSubscription({
        data: {
          storeId: store.id,
          subscription: {
            endpoint: subscription.endpoint,
            expirationTime: json.expirationTime ?? null,
            keys: { p256dh, auth },
          },
          userAgent: navigator.userAgent,
        },
      });
      console.info("[push] assinatura salva");
      setPushReady(true);
      toast.success("Notificações de novos pedidos ativadas!");
    } catch (error) {
      console.error(`[push] falha na etapa "${step}"`, error);
      const message = error instanceof Error ? error.message : String(error);
      const isBrave = Boolean((navigator as Navigator & { brave?: unknown }).brave);
      if (step === "pushManager.subscribe" && (isBrave || /push service/i.test(message))) {
        toast.error(
          isBrave
            ? "O Brave bloqueou o serviço de Push. Ative em brave://settings/privacy a opção “Usar os serviços do Google para mensagens push”, desative o Shields só para este site, ou teste no Chrome."
            : "O serviço de Push do navegador recusou o cadastro. Teste no Chrome ou desative bloqueadores apenas para este site.",
          { duration: 12000 },
        );
        return;
      }
      toast.error(message || "Não foi possível ativar as notificações neste dispositivo.");
    } finally {
      setPushBusy(false);
    }
  }

  function acknowledgeOrders() {
    const timestamp = Date.now();
    setOrdersAcknowledgedAt(timestamp);
    if (ordersAlertKey && typeof window !== "undefined") {
      window.localStorage.setItem(ordersAlertKey, String(timestamp));
    }
    navigate({ to: "/pedidos" });
  }

  useEffect(() => {
    if (adminLoading || storeLoading) return;
    if (isAdmin) return;
    if (!store || !store.onboarding_done) {
      navigate({ to: "/onboarding", search: { mode: "setup" }, replace: true });
    }
  }, [store, storeLoading, isAdmin, adminLoading, navigate]);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/login", replace: true });
  }

  function switchStore(storeId: string) {
    if (storeId === store?.id) return;
    setActiveStoreId(storeId);
    void queryClient.invalidateQueries();
  }

  return (
    <div className="min-h-screen bg-muted/30">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-border bg-sidebar px-3 py-4 lg:flex">
        <Link to="/" className="mb-6 flex items-center gap-2 px-2 font-semibold">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Store className="size-4" />
          </span>
          <span className="font-[family-name:var(--font-display)]">Vitrini</span>
        </Link>
        <div ref={sidebarAreaRef} className="h-[min(60vh,30rem)] w-full shrink-0">
          <ScrollArea type="always" className="h-full w-full">
            <nav className="space-y-1 pr-3">
              {visibleNavItems.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition",
                    pathname === item.to
                      ? item.featured
                        ? "bg-amber-500 text-amber-950 shadow-sm"
                        : "bg-sidebar-accent text-sidebar-accent-foreground"
                      : item.featured
                        ? "bg-amber-500/15 text-amber-700 hover:bg-amber-500/25 dark:text-amber-300"
                        : "text-muted-foreground hover:bg-sidebar-accent/60",
                  )}
                >
                  <item.icon className="size-4" />
                  {item.label}
                </Link>
              ))}
              {isAdmin ? (
                <>
                  <Link
                    to="/admin"
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition",
                      pathname === "/admin"
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "text-muted-foreground hover:bg-sidebar-accent/60",
                    )}
                  >
                    <ShieldCheck className="size-4" /> Administração
                  </Link>
                  <Link
                    to="/informatica"
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition",
                      pathname === "/informatica"
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "text-muted-foreground hover:bg-sidebar-accent/60",
                    )}
                  >
                    <Computer className="size-4" /> Informática
                  </Link>
                </>
              ) : null}
            </nav>
          </ScrollArea>
        </div>
        <div className="flex shrink-0 gap-2 py-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="flex-1"
            aria-label="Rolar menu para cima"
            title="Rolar menu para cima"
            disabled={!canScrollSidebarUp}
            onClick={() => scrollSidebar("up")}
          >
            <ChevronUp className="mr-1 size-4" /> Subir
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="flex-1"
            aria-label="Rolar menu para baixo"
            title="Rolar menu para baixo"
            disabled={!canScrollSidebarDown}
            onClick={() => scrollSidebar("down")}
          >
            <ChevronDown className="mr-1 size-4" /> Descer
          </Button>
        </div>
        {store && store.plan !== "pro" ? (
          <Link
            to="/assinatura"
            className="mb-2 flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
          >
            <Sparkles className="size-4" /> Assinar PRO — {brl(proPrice)}
          </Link>
        ) : null}
        <Button
          variant="ghost"
          className="mb-1 justify-start"
          onClick={openInstallPrompt}
          disabled={appInstalled}
        >
          <Download className="mr-2 size-4" />
          {appInstalled ? "Aplicativo já instalado" : "Instalar aplicativo"}
        </Button>
        <Button variant="ghost" className="justify-start" onClick={signOut}>
          <LogOut className="mr-2 size-4" /> Sair
        </Button>
      </aside>

      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 border-b border-border bg-background/90 pt-[env(safe-area-inset-top)] backdrop-blur">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-3 sm:gap-3 sm:px-4">
            <div className="flex min-w-0 items-center gap-2">
              {pathname === "/dashboard" ? null : (
                <BackButton fallbackTo="/dashboard" iconOnly className="-ml-1 shrink-0" />
              )}
              <div className="min-w-0">
                <h1 className="truncate text-lg font-bold">{title}</h1>
                {description ? (
                  <p className="truncate text-xs text-muted-foreground">{description}</p>
                ) : null}
                {store ? (
                  <StoreSelector
                    stores={ownedStores}
                    activeStoreId={store.id}
                    onChange={switchStore}
                  />
                ) : null}
                {store?.diamond_access ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                    <Gem className="size-3" /> Diamante
                  </span>
                ) : null}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {action}
              {pushPermission !== "unsupported" && !pushReady ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="shrink-0"
                  aria-label="Ativar notificações de pedidos"
                  title="Ativar notificações de pedidos"
                  disabled={pushBusy}
                  onClick={() => void enablePushNotifications()}
                >
                  <BellRing className={cn("size-4", pushBusy && "animate-pulse")} />
                </Button>
              ) : null}
              {store ? (
                <Button
                  variant={hasOpenOrders ? "destructive" : "ghost"}
                  size="icon"
                  className={cn("relative shrink-0", hasUnacknowledgedOrders && "animate-pulse")}
                  aria-label={hasOpenOrders ? "Ver pedidos pendentes" : "Ver pedidos"}
                  title={hasOpenOrders ? "Há pedidos pendentes" : "Pedidos"}
                  onClick={acknowledgeOrders}
                >
                  <Bell className="size-4" />
                  {hasOpenOrders ? (
                    <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-red-700 text-[9px] font-bold text-white">
                      {alertOrders.length > 9 ? "9+" : alertOrders.length}
                    </span>
                  ) : null}
                </Button>
              ) : null}
              <div className="hidden sm:block">
                <ThemeToggle />
              </div>
              {store && store.plan !== "pro" && pathname !== "/assinatura" ? (
                <Button asChild size="sm" className="h-9 shrink-0">
                  <Link to="/assinatura">
                    <Sparkles className="size-4 sm:mr-1" />
                    <span className="hidden sm:inline">Assinar PRO</span>
                    <span className="sr-only sm:hidden">Assinar PRO</span>
                  </Link>
                </Button>
              ) : null}
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label="Sair"
                onClick={signOut}
              >
                <LogOut className="size-4" />
              </Button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-3 py-5 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-4 lg:pb-8">
          {children}
          <p className="mt-8 text-center text-xs text-muted-foreground/70">By: Tiago Cardoso</p>
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <div className="grid grid-cols-5">
          {mobileNavItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "flex min-h-[3.25rem] flex-col items-center justify-center gap-1 px-1 py-2 text-[10.5px] font-medium",
                pathname === item.to ? "text-primary" : "text-muted-foreground",
              )}
            >
              <item.icon className="size-5 shrink-0" />
              <span className="w-full truncate text-center">{item.short}</span>
            </Link>
          ))}
          <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
            <SheetTrigger
              aria-label="Abrir mais opções do menu"
              className={cn(
                "flex min-h-[3.25rem] flex-col items-center justify-center gap-1 px-1 py-2 text-[10.5px] font-medium",
                mobileMoreItems.some((item) => item.to === pathname) || pathname === "/admin"
                  ? "text-primary"
                  : "text-muted-foreground",
              )}
            >
              <Menu className="size-5 shrink-0" />
              Mais
            </SheetTrigger>
            <SheetContent
              side="bottom"
              className="flex max-h-[85vh] flex-col rounded-t-2xl pb-[env(safe-area-inset-bottom)]"
            >
              <SheetHeader className="text-left">
                <SheetTitle>Menu</SheetTitle>
              </SheetHeader>
              <ScrollArea type="always" className="h-[65vh] w-full shrink-0">
                <div className="grid gap-1 px-4 pb-6 pr-4">
                  <div className="mb-2 flex items-center justify-between rounded-lg border border-border px-3 py-2">
                    <span className="text-sm font-medium">Aparência</span>
                    <ThemeToggle compact />
                  </div>
                  {store && store.plan !== "pro" ? (
                    <Link
                      to="/assinatura"
                      onClick={() => setMoreOpen(false)}
                      className="mb-1 flex items-center gap-3 rounded-lg bg-primary px-3 py-3 text-sm font-semibold text-primary-foreground"
                    >
                      <Sparkles className="size-4" /> Assinar PRO — {brl(proPrice)}/mês
                    </Link>
                  ) : null}
                  {mobileMoreItems.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setMoreOpen(false)}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition",
                        pathname === item.to
                          ? item.featured
                            ? "bg-amber-500 text-amber-950"
                            : "bg-accent text-accent-foreground"
                          : item.featured
                            ? "bg-amber-500/15 text-amber-700 hover:bg-amber-500/25 dark:text-amber-300"
                            : "text-muted-foreground hover:bg-accent/60",
                      )}
                    >
                      <item.icon className="size-4" />
                      {item.label}
                    </Link>
                  ))}
                  {isAdmin ? (
                    <>
                      <Link
                        to="/admin"
                        onClick={() => setMoreOpen(false)}
                        className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-muted-foreground transition hover:bg-accent/60"
                      >
                        <ShieldCheck className="size-4" /> Administração
                      </Link>
                      <Link
                        to="/informatica"
                        onClick={() => setMoreOpen(false)}
                        className={cn(
                          "flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition",
                          pathname === "/informatica"
                            ? "bg-accent text-accent-foreground"
                            : "text-muted-foreground hover:bg-accent/60",
                        )}
                      >
                        <Computer className="size-4" /> Informática
                      </Link>
                    </>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      if (!appInstalled) openInstallPrompt();
                    }}
                    disabled={appInstalled}
                    className="flex items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-medium text-muted-foreground transition hover:bg-accent/60 disabled:cursor-default disabled:opacity-70"
                  >
                    <Download className="size-4" />
                    {appInstalled ? "Aplicativo já instalado" : "Instalar aplicativo"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      void signOut();
                    }}
                    className="flex items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-medium text-muted-foreground transition hover:bg-accent/60"
                  >
                    <LogOut className="size-4" /> Sair
                  </button>
                </div>
              </ScrollArea>
            </SheetContent>
          </Sheet>
        </div>
      </nav>
    </div>
  );
}

export function StatCard({
  label,
  value,
  icon: Icon = BarChart3,
}: {
  label: string;
  value: string;
  icon?: typeof BarChart3;
}) {
  return (
    <div className="surface p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <Icon className="size-4 text-primary" />
      </div>
      <p className="mt-2 text-2xl font-bold">{value}</p>
    </div>
  );
}
