import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Copy,
  Eye,
  ExternalLink,
  MessageCircle,
  Package,
  Plus,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useMyStore } from "@/hooks/useAuth";
import { AppShell, StatCard } from "@/components/AppShell";
import { brl, formatDate, statusLabel } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { buildStoreShareMessage, getStorePublicUrl } from "@/components/StoreWhatsAppShare";
import { getStoreVisitPeriodStarts } from "@/lib/store-visit-periods";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

function Dashboard() {
  const { data: store } = useMyStore();

  const { data } = useQuery({
    queryKey: ["dashboard", store?.id, store?.plan],
    enabled: Boolean(store?.id),
    queryFn: async () => {
      const storeId = store!.id;
      const monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);
      const visitStarts = store!.plan === "pro" ? getStoreVisitPeriodStarts() : null;
      const visitsSince = (start: string) =>
        supabase
          .from("store_events")
          .select("id", { count: "exact", head: true })
          .eq("store_id", storeId)
          .in("type", ["view", "store_view"])
          .gte("created_at", start);
      const visitsPromise = visitStarts
        ? Promise.all([
            visitsSince(visitStarts.today),
            visitsSince(visitStarts.week),
            visitsSince(visitStarts.month),
            visitsSince(visitStarts.year),
          ]).then(([today, week, month, year]) => ({
            today: today.count ?? 0,
            week: week.count ?? 0,
            month: month.count ?? 0,
            year: year.count ?? 0,
          }))
        : Promise.resolve(null);

      const [orders, products, visits] = await Promise.all([
        supabase
          .from("orders")
          .select("id, number, customer_name, total, status, created_at")
          .eq("store_id", storeId)
          .order("created_at", { ascending: false }),
        supabase
          .from("products")
          .select("id", { count: "exact", head: true })
          .eq("store_id", storeId),
        visitsPromise,
      ]);

      const allOrders = orders.data ?? [];
      const monthOrders = allOrders.filter((o) => new Date(o.created_at) >= monthStart);
      const revenue = monthOrders
        .filter((o) => o.status !== "cancelado" && o.status !== "teste_cancelado")
        .reduce((sum, o) => sum + Number(o.total), 0);

      return {
        orders: allOrders.slice(0, 5),
        totalOrders: allOrders.length,
        monthOrders: monthOrders.length,
        revenue,
        products: products.count ?? 0,
        visits,
      };
    },
  });

  const storeUrl = store ? getStorePublicUrl(store.slug) : "";

  return (
    <AppShell
      title={`Olá, ${store?.seller_name || "vendedor"}!`}
      description="Resumo da sua loja"
      action={
        <Button asChild size="sm">
          <Link to="/produtos">
            <Plus className="mr-1.5 size-4" /> Produto
          </Link>
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard
          label="Pedidos do mês"
          value={String(data?.monthOrders ?? 0)}
          icon={ShoppingBag}
        />
        <StatCard label="Faturamento do mês" value={brl(data?.revenue ?? 0)} icon={Wallet} />
        <StatCard label="Produtos" value={String(data?.products ?? 0)} icon={Package} />
      </div>

      {store?.plan === "pro" ? (
        <section className="mt-4" aria-labelledby="store-visits-title">
          <div className="mb-3">
            <h2 id="store-visits-title" className="text-sm font-semibold">
              Visitas à vitrine pública
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Períodos no horário de Brasília. Cada abertura da loja conta como uma visita; visitas
              repetidas da mesma pessoa também podem ser contabilizadas.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Hoje" value={String(data?.visits.today ?? 0)} icon={Eye} />
            <StatCard label="Esta semana" value={String(data?.visits.week ?? 0)} icon={Eye} />
            <StatCard label="Este mês" value={String(data?.visits.month ?? 0)} icon={Eye} />
            <StatCard label="Este ano" value={String(data?.visits.year ?? 0)} icon={Eye} />
          </div>
        </section>
      ) : null}

      <div className="surface mt-4 flex flex-wrap items-center justify-between gap-3 border-amber-200 bg-amber-50/50 p-4 dark:border-amber-900 dark:bg-amber-950/20">
        <div>
          <p className="text-sm font-semibold">⭐ Lojas Premium</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Expanda sua loja com segmentos especializados.
          </p>
          <p className="mt-2 text-sm">⚽ Esportivas · 🏋️ Academia · 👟 Calçados</p>
        </div>
        <Button size="sm" variant="outline" asChild>
          <Link to="/lojas-premium">Explorar Lojas Premium</Link>
        </Button>
      </div>

      <div className="surface mt-4 p-4">
        <p className="text-sm font-semibold">Link da sua vitrine</p>
        <p className="mt-1 font-mono text-xs break-all text-muted-foreground">{storeUrl}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              await navigator.clipboard.writeText(storeUrl);
              toast.success("Link copiado!");
            }}
          >
            <Copy className="mr-1.5 size-4" /> Copiar
          </Button>
          <Button size="sm" variant="outline" asChild>
            <a href={storeUrl} target="_blank" rel="noopener">
              <ExternalLink className="mr-1.5 size-4" /> Ver loja
            </a>
          </Button>
          <Button
            size="sm"
            className="bg-whatsapp text-whatsapp-foreground hover:bg-whatsapp/90"
            onClick={() => {
              const message = buildStoreShareMessage(store?.share_message, storeUrl);
              window.open(
                `https://wa.me/?text=${encodeURIComponent(message)}`,
                "_blank",
                "noopener,noreferrer",
              );
            }}
          >
            <MessageCircle className="mr-1.5 size-4" /> WhatsApp
          </Button>
          <Button size="sm" variant="ghost" asChild>
            <Link to="/qrcodes">QR Codes</Link>
          </Button>
        </div>
      </div>

      <div className="surface mt-4 p-4">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">Últimos pedidos</p>
          <Link to="/pedidos" className="text-xs font-medium text-primary">
            Ver todos
          </Link>
        </div>
        <div className="mt-3 divide-y divide-border">
          {(data?.orders ?? []).map((order) => (
            <div key={order.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  #{order.number} · {order.customer_name}
                </p>
                <p className="text-xs text-muted-foreground">{formatDate(order.created_at)}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Badge variant="secondary">{statusLabel(order.status)}</Badge>
                <span className="text-sm font-semibold">{brl(Number(order.total))}</span>
              </div>
            </div>
          ))}
          {!data?.orders?.length ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              <TrendingUp className="mx-auto mb-2 size-6 text-muted-foreground/60" />
              Nenhum pedido ainda. Compartilhe sua loja para começar a vender.
            </div>
          ) : null}
        </div>
      </div>
    </AppShell>
  );
}
