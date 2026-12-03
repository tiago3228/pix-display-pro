import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, MapPin, MessageCircle, Search, TestTube2, Trash2 } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { getOrderReceiptUrl } from "@/lib/storefront.functions";
import { markOrderAsTestCanceled } from "@/lib/revenue.functions";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useMyStore } from "@/hooks/useAuth";
import { AppShell } from "@/components/AppShell";
import { ORDER_STATUS, brl, formatDate, statusLabel, whatsappLink } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/pedidos")({
  component: Orders,
});

function formatDeliveryAddress(order: {
  delivery_address: string | null;
  delivery_number: string | null;
  delivery_complement: string | null;
  delivery_neighborhood: string | null;
  delivery_city: string | null;
  delivery_state: string | null;
  delivery_cep: string | null;
}) {
  const cep = order.delivery_cep?.replace(/\D/g, "");
  const formattedCep =
    cep?.length === 8 ? `${cep.slice(0, 5)}-${cep.slice(5)}` : order.delivery_cep;
  const street = [order.delivery_address, order.delivery_number].filter(Boolean).join(", ");
  const cityState = [order.delivery_city, order.delivery_state].filter(Boolean).join(" - ");
  return [
    street,
    order.delivery_complement ? `Complemento: ${order.delivery_complement}` : "",
    order.delivery_neighborhood ? `Bairro: ${order.delivery_neighborhood}` : "",
    [formattedCep ? `CEP ${formattedCep}` : "", cityState].filter(Boolean).join(" · "),
  ].filter(Boolean);
}

function Orders() {
  const { data: store } = useMyStore();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("todos");
  const receiptUrl = useServerFn(getOrderReceiptUrl);
  const markTestCanceled = useServerFn(markOrderAsTestCanceled);

  const { data: orders } = useQuery({
    queryKey: ["orders", store?.id],
    enabled: Boolean(store?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select(
          "id, number, customer_name, customer_whatsapp, total, status, note, payment_declared, receipt_path, created_at, fulfillment_type, delivery_address, delivery_number, delivery_complement, delivery_neighborhood, delivery_city, delivery_state, delivery_cep, delivery_fee, delivery_distance_km, order_items(id, product_id, product_name, variant_label, quantity, unit_price, subtotal)",
        )
        .eq("store_id", store!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  async function openReceipt(orderId: string) {
    try {
      const { url } = await receiptUrl({ data: { orderId } });
      if (!url) {
        toast.error("Comprovante indisponível.");
        return;
      }
      window.open(url, "_blank", "noopener");
    } catch {
      toast.error("Não foi possível abrir o comprovante.");
    }
  }

  async function updateStatus(id: string, next: string) {
    const { error } = await supabase
      .from("orders")
      .update({ status: next, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("store_id", store!.id);
    if (error) {
      toast.error("Não foi possível atualizar o pedido.");
      return;
    }
    toast.success("Status atualizado.");
    queryClient.invalidateQueries({ queryKey: ["orders", store?.id] });
    queryClient.invalidateQueries({ queryKey: ["dashboard", store?.id] });
  }

  async function deleteOrder(id: string, number: number) {
    if (
      !window.confirm(
        `Excluir permanentemente o pedido #${number}? Esta ação não pode ser desfeita.`,
      )
    )
      return;
    const { error } = await supabase.from("orders").delete().eq("id", id).eq("store_id", store!.id);
    if (error) {
      toast.error("Não foi possível excluir o pedido.");
      return;
    }
    toast.success("Pedido excluído.");
    queryClient.invalidateQueries({ queryKey: ["orders", store?.id] });
    queryClient.invalidateQueries({ queryKey: ["dashboard", store?.id] });
  }

  async function markAsTestCanceled(id: string, number: number) {
    if (
      !window.confirm(
        `Marcar o pedido #${number} como teste/cancelado? Ele permanecerá no histórico, mas será removido do faturamento.`,
      )
    )
      return;
    try {
      await markTestCanceled({ data: { orderId: id, storeId: store!.id } });
      toast.success("Pedido marcado como teste/cancelado e removido do faturamento.");
      queryClient.invalidateQueries({ queryKey: ["orders", store?.id] });
      queryClient.invalidateQueries({ queryKey: ["dashboard", store?.id] });
      queryClient.invalidateQueries({ queryKey: ["seller-revenue", store?.id] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível marcar o pedido.");
    }
  }

  const filtered = (orders ?? []).filter((order) => {
    const matchesStatus = status === "todos" || order.status === status;
    const term = search.trim().toLowerCase();
    const matchesSearch =
      !term ||
      order.customer_name.toLowerCase().includes(term) ||
      String(order.number).includes(term);
    return matchesStatus && matchesSearch;
  });

  return (
    <AppShell title="Pedidos" description="Acompanhe e atualize seus pedidos">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Buscar por cliente ou número"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os status</SelectItem>
            {ORDER_STATUS.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="mt-4 space-y-3">
        {filtered.map((order) => (
          <div key={order.id} className="surface p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold">
                  Pedido #{order.number} · {order.customer_name}
                </p>
                <p className="text-xs text-muted-foreground">{formatDate(order.created_at)}</p>
              </div>
              <div className="flex items-center gap-2">
                {order.payment_declared ? <Badge variant="secondary">Pix informado</Badge> : null}
                {order.status === "teste_cancelado" ? (
                  <Badge variant="outline">Teste/Cancelado</Badge>
                ) : null}
                <span className="text-lg font-bold">{brl(Number(order.total))}</span>
              </div>
            </div>

            <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
              {order.order_items.map((item) => (
                <li key={item.id} className="flex justify-between gap-3">
                  <span className="min-w-0">
                    {item.quantity}x{" "}
                    {item.product_id ? (
                      <Link
                        to="/produtos"
                        search={{ productId: item.product_id }}
                        className="font-medium text-primary underline-offset-4 hover:underline"
                        aria-label={`Abrir ${item.product_name} no cadastro de produtos`}
                      >
                        {item.product_name}
                      </Link>
                    ) : (
                      item.product_name
                    )}
                    {item.variant_label ? ` (${item.variant_label})` : ""}
                  </span>
                  <span>{brl(Number(item.subtotal))}</span>
                </li>
              ))}
            </ul>

            {(() => {
              const addressLines = formatDeliveryAddress(order);
              const hasAddress = addressLines.length > 0;
              if (order.fulfillment_type !== "delivery" && !hasAddress) {
                return order.fulfillment_type === "pickup" ? (
                  <p className="mt-3 rounded-lg bg-muted/60 p-2 text-xs text-muted-foreground">
                    Retirada na loja.
                  </p>
                ) : null;
              }
              return (
                <div className="mt-3 rounded-lg border bg-muted/30 p-3 text-sm">
                  <p className="mb-1 flex items-center gap-1.5 font-semibold">
                    <MapPin className="size-4" />
                    {order.fulfillment_type === "pickup"
                      ? "Endereço do cliente"
                      : "Endereço para entrega"}
                  </p>
                  {hasAddress ? (
                    addressLines.map((line) => (
                      <p key={line} className="text-muted-foreground">
                        {line}
                      </p>
                    ))
                  ) : (
                    <p className="text-muted-foreground">Endereço não informado no pedido.</p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    {order.fulfillment_type === "pickup"
                      ? "Modalidade: retirada na loja."
                      : Number(order.delivery_fee) === 0 && order.delivery_distance_km == null
                        ? "Frete a combinar com a loja"
                        : Number(order.delivery_fee) === 0
                          ? "Frete grátis"
                          : `Frete: ${brl(Number(order.delivery_fee))}`}
                  </p>
                </div>
              );
            })()}

            {order.note ? (
              <p className="mt-2 rounded-lg bg-muted/60 p-2 text-xs text-muted-foreground">
                Observação: {order.note}
              </p>
            ) : null}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Select value={order.status} onValueChange={(next) => updateStatus(order.id, next)}>
                <SelectTrigger className="w-44">
                  <SelectValue>{statusLabel(order.status)}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {ORDER_STATUS.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant="outline" size="sm" asChild>
                <a
                  href={whatsappLink(
                    order.customer_whatsapp,
                    `Olá, ${order.customer_name}! Sobre seu pedido #${order.number}...`,
                  )}
                  target="_blank"
                  rel="noopener"
                >
                  <MessageCircle className="mr-1.5 size-4" /> Falar no WhatsApp
                </a>
              </Button>
              {order.receipt_path ? (
                <Button variant="outline" size="sm" onClick={() => openReceipt(order.id)}>
                  <FileText className="mr-1.5 size-4" /> Ver comprovante
                </Button>
              ) : null}
              {order.status !== "teste_cancelado" ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => markAsTestCanceled(order.id, order.number)}
                >
                  <TestTube2 className="mr-1.5 size-4" /> Marcar como teste
                </Button>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={() => deleteOrder(order.id, order.number)}
              >
                <Trash2 className="mr-1.5 size-4" /> Excluir pedido
              </Button>
            </div>
          </div>
        ))}
        {!filtered.length ? (
          <div className="surface p-10 text-center text-sm text-muted-foreground">
            Nenhum pedido encontrado.
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
