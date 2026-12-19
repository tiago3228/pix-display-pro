import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Boxes, ChevronDown, Package, Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { AppShell, StatCard } from "@/components/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useMyStore } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { ProductCreationModal } from "./produtos";
import {
  searchAndFilterInventory,
  totalInventoryUnits,
  type InventoryFilter,
  type InventoryProduct,
} from "@/lib/inventory-management";

export const Route = createFileRoute("/_authenticated/estoque")({ component: Inventory });

const MODULE_LABELS: Record<string, string> = {
  roupas: "Roupas",
  roupas_esportivas: "Roupas esportivas",
  roupas_treino: "Roupas de treino",
  calcados: "Calçados",
  joias: "Joias e acessórios",
  cafeteria: "Cafeteria",
  marmitaria: "Marmitaria",
  informatica: "Informática",
  produtos: "Produtos",
};

const FILTER_LABELS: Record<InventoryFilter, string> = {
  all: "Todos os itens",
  available: "Disponíveis para venda",
  low_stock: "Estoque baixo",
  out_of_stock: "Sem estoque",
  unavailable: "Fora de venda",
};

function Inventory() {
  const { data: store, isLoading: storeLoading } = useMyStore();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<InventoryFilter>("all");
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [availabilityBusy, setAvailabilityBusy] = useState<string | null>(null);
  const [createProductOpen, setCreateProductOpen] = useState(false);
  const [expandedProducts, setExpandedProducts] = useState<Set<string>>(() => new Set());
  const [thresholdDraft, setThresholdDraft] = useState({
    storeId: null as string | null,
    value: "5",
  });
  const [thresholdSaving, setThresholdSaving] = useState(false);
  const stockThreshold = store?.stock_low_threshold ?? 5;
  const thresholdInputValue =
    store?.id && thresholdDraft.storeId === store.id
      ? thresholdDraft.value
      : String(stockThreshold);

  const {
    data: products = [],
    isLoading: productsLoading,
    error: productsError,
  } = useQuery({
    queryKey: ["inventory-products", store?.id],
    enabled: Boolean(store?.id && store.plan === "pro"),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select(
          "id, name, description, module, sku, price, stock, track_stock, is_available, is_hidden, manual_sold_out, has_variants, image_url, product_variants(id, label, sku, stock, is_available), product_options(name, position, product_option_values(value, position))",
        )
        .eq("store_id", store!.id)
        .order("name", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as InventoryProduct[];
    },
  });

  const visibleProducts = useMemo(
    () => searchAndFilterInventory(products, search, filter, stockThreshold),
    [products, search, filter, stockThreshold],
  );
  const totalUnits = products.reduce((sum, product) => sum + totalInventoryUnits(product), 0);
  const trackedCount = products.filter((product) => product.track_stock).length;
  const lowStockCount = products.filter((product) => {
    const units = totalInventoryUnits(product);
    return product.track_stock && units > 0 && units <= stockThreshold;
  }).length;
  const outOfStockCount = products.filter(
    (product) => product.track_stock && totalInventoryUnits(product) === 0,
  ).length;

  async function refreshInventory() {
    if (!store?.id) return;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["inventory-products", store.id] }),
      queryClient.invalidateQueries({ queryKey: ["products", store.id] }),
    ]);
  }

  async function saveStockThreshold() {
    if (!store?.id) return;
    const threshold = Number(thresholdInputValue);
    if (!Number.isSafeInteger(threshold) || threshold < 1 || threshold > 10000) {
      toast.error("Informe um limite inteiro entre 1 e 10.000 unidades.");
      return;
    }

    setThresholdSaving(true);
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!userData.user || userData.user.id !== store.owner_id) {
        throw new Error("Somente o proprietário da loja pode alterar este limite.");
      }

      const { data: updatedStore, error } = await supabase
        .from("stores")
        .update({ stock_low_threshold: threshold })
        .eq("id", store.id)
        .eq("owner_id", userData.user.id)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!updatedStore) {
        throw new Error("Não foi possível salvar o limite para esta loja.");
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["my-store"] }),
        queryClient.invalidateQueries({ queryKey: ["my-stores"] }),
      ]);
      toast.success("Limite de alerta de estoque atualizado.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Não foi possível salvar o limite de estoque.",
      );
    } finally {
      setThresholdSaving(false);
    }
  }

  async function saveStock(product: InventoryProduct, variantId?: string) {
    if (!store?.id) return;
    const row = variantId
      ? product.product_variants.find((variant) => variant.id === variantId)
      : undefined;
    if (variantId && !row) return;
    const key = variantId ? `variant:${variantId}` : `product:${product.id}`;
    const initial = row?.stock ?? product.stock;
    const quantity = Number(stockDrafts[key] ?? String(initial));
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      toast.error("Informe uma quantidade inteira igual ou maior que zero.");
      return;
    }

    setSavingKey(key);
    try {
      if (variantId) {
        const { error: stockError } = await supabase
          .from("product_variants")
          .update({ stock: quantity })
          .eq("id", variantId)
          .eq("product_id", product.id);
        if (stockError) throw stockError;
        const { error: trackingError } = await supabase
          .from("products")
          .update({ track_stock: true })
          .eq("id", product.id)
          .eq("store_id", store.id);
        if (trackingError) {
          await refreshInventory();
          throw new Error("Saldo salvo, mas não foi possível ativar o controle de estoque.");
        }
      } else {
        const { error } = await supabase
          .from("products")
          .update({ stock: quantity, track_stock: true })
          .eq("id", product.id)
          .eq("store_id", store.id);
        if (error) throw error;
      }
      setStockDrafts((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
      await refreshInventory();
      toast.success("Quantidade de estoque atualizada.");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Não foi possível atualizar o estoque.";
      toast.error(message);
    } finally {
      setSavingKey(null);
    }
  }

  async function setProductAvailable(product: InventoryProduct, available: boolean) {
    if (!store?.id) return;
    setAvailabilityBusy(product.id);
    try {
      const update = available
        ? { is_available: true, is_hidden: false, manual_sold_out: false }
        : { is_available: false };
      const { error } = await supabase
        .from("products")
        .update(update)
        .eq("id", product.id)
        .eq("store_id", store.id);
      if (error) throw error;
      await refreshInventory();
      toast.success(
        available ? "Produto disponibilizado na vitrine." : "Produto pausado para venda.",
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Não foi possível alterar a disponibilidade.",
      );
    } finally {
      setAvailabilityBusy(null);
    }
  }

  async function setVariantAvailable(
    product: InventoryProduct,
    variantId: string,
    available: boolean,
  ) {
    if (!store?.id) return;
    setAvailabilityBusy(variantId);
    try {
      const { error } = await supabase
        .from("product_variants")
        .update({ is_available: available })
        .eq("id", variantId)
        .eq("product_id", product.id);
      if (error) throw error;
      await refreshInventory();
      toast.success(available ? "Variação ativada." : "Variação pausada.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível alterar a variação.");
    } finally {
      setAvailabilityBusy(null);
    }
  }

  if (storeLoading) {
    return (
      <AppShell title="Estoque" description="Carregando a loja ativa">
        <div className="surface p-5 text-sm text-muted-foreground">Carregando…</div>
      </AppShell>
    );
  }

  if (store?.plan !== "pro") {
    return (
      <AppShell title="Estoque" description="Controle centralizado dos produtos e variações">
        <section className="surface mx-auto max-w-2xl p-6 text-center sm:p-8">
          <Boxes className="mx-auto size-10 text-primary" />
          <h2 className="mt-4 text-xl font-bold">Estoque completo para lojas Premium</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            O menu reúne produtos, peças, quantidades, cores e tamanhos em um só lugar e está
            disponível para lojas Premium.
          </p>
          <Button asChild className="mt-5">
            <Link to="/assinatura">Conhecer o Premium</Link>
          </Button>
        </section>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Estoque"
      description={`${products.length} ${products.length === 1 ? "produto cadastrado" : "produtos cadastrados"}`}
      action={
        <Button size="sm" aria-label="Cadastrar peça" onClick={() => setCreateProductOpen(true)}>
          <Plus className="size-4 sm:mr-1" />
          <span className="hidden sm:inline">Cadastrar peça</span>
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Produtos cadastrados" value={String(products.length)} icon={Package} />
        <StatCard label="Unidades em estoque" value={String(totalUnits)} icon={Boxes} />
        <StatCard label="Estoque baixo" value={String(lowStockCount)} icon={AlertTriangle} />
        <StatCard label="Sem unidades" value={String(outOfStockCount)} icon={Package} />
      </div>

      <section className="surface mt-4 space-y-3 p-3 sm:p-4" aria-labelledby="stock-alert-title">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 id="stock-alert-title" className="font-semibold">
              Alerta de estoque baixo
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Defina a partir de quantas unidades um produto controlado deve ser sinalizado.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="w-full sm:w-40">
              <Label htmlFor="stock-low-threshold">Avisar com até</Label>
              <Input
                id="stock-low-threshold"
                type="number"
                inputMode="numeric"
                min="1"
                max="10000"
                step="1"
                value={thresholdInputValue}
                onChange={(event) =>
                  setThresholdDraft({ storeId: store?.id ?? null, value: event.target.value })
                }
                className="mt-1"
                aria-describedby="stock-low-threshold-help"
              />
              <span id="stock-low-threshold-help" className="sr-only">
                Informe um número inteiro entre 1 e 10.000.
              </span>
            </div>
            <span className="pb-2 text-sm text-muted-foreground">unidades</span>
            <Button
              type="button"
              variant="outline"
              disabled={thresholdSaving || !store?.id}
              onClick={() => void saveStockThreshold()}
            >
              {thresholdSaving ? "Salvando…" : "Salvar limite"}
            </Button>
          </div>
        </div>
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          {lowStockCount || outOfStockCount ? (
            <>
              <AlertTriangle className="size-4 shrink-0 text-amber-600" />
              {lowStockCount
                ? `${lowStockCount} ${lowStockCount === 1 ? "produto com" : "produtos com"} estoque baixo (até ${stockThreshold} ${stockThreshold === 1 ? "unidade" : "unidades"}). `
                : ""}
              {outOfStockCount
                ? `${outOfStockCount} ${outOfStockCount === 1 ? "produto sem estoque" : "produtos sem estoque"}.`
                : ""}
            </>
          ) : (
            "Nenhum produto controlado está com estoque baixo ou zerado."
          )}
        </p>
      </section>

      <section className="surface mt-4 space-y-3 p-3 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Pesquisar produtos, peças, SKU, cor ou tamanho"
              placeholder="Pesquisar peça, SKU, cor ou tamanho…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={filter} onValueChange={(value) => setFilter(value as InventoryFilter)}>
            <SelectTrigger className="w-full sm:w-56" aria-label="Filtrar itens do estoque">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.entries(FILTER_LABELS) as [InventoryFilter, string][]).map(
                ([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {value === "low_stock" ? `${label} (1 a ${stockThreshold})` : label}
                  </SelectItem>
                ),
              )}
            </SelectContent>
          </Select>
        </div>
        <p className="text-xs text-muted-foreground">
          {trackedCount}{" "}
          {trackedCount === 1 ? "produto controla quantidade" : "produtos controlam quantidade"}. Ao
          salvar um saldo, o controle de estoque é ativado automaticamente.
        </p>
      </section>

      {productsError ? (
        <div role="alert" className="surface mt-4 p-4 text-sm text-destructive">
          Não foi possível carregar o estoque. Atualize a página e tente novamente.
        </div>
      ) : null}
      {productsLoading ? (
        <div className="surface mt-4 p-5 text-sm text-muted-foreground">
          Carregando produtos e variações…
        </div>
      ) : visibleProducts.length ? (
        <div className="mt-4 space-y-3">
          {visibleProducts.map((product) => {
            const units = totalInventoryUnits(product);
            const expanded = expandedProducts.has(product.id);
            const availability =
              product.is_available && !product.is_hidden && !product.manual_sold_out;
            const optionSummary = product.product_options
              .map((option) => {
                const values = option.product_option_values
                  .map((item) => item.value)
                  .filter(Boolean)
                  .join(", ");
                return values ? `${option.name}: ${values}` : null;
              })
              .filter(Boolean)
              .join(" · ");
            const allVariantsPaused =
              product.has_variants &&
              product.product_variants.length > 0 &&
              product.product_variants.every((variant) => variant.is_available === false);

            return (
              <article key={product.id} className="surface overflow-hidden">
                <div className="flex flex-col gap-3 p-3 sm:p-4">
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={`inventory-details-${product.id}`}
                      aria-label={`${expanded ? "Recolher" : "Expandir"} ${product.name}`}
                      className="flex min-w-0 flex-1 items-start gap-3 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      onClick={() =>
                        setExpandedProducts((current) => {
                          const next = new Set(current);
                          if (next.has(product.id)) next.delete(product.id);
                          else next.add(product.id);
                          return next;
                        })
                      }
                    >
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
                        <Package className="size-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="min-w-0 break-words font-semibold">{product.name}</h2>
                          <Badge variant="outline">
                            {MODULE_LABELS[product.module] ?? product.module}
                          </Badge>
                          {product.track_stock ? (
                            <Badge
                              variant={
                                units === 0
                                  ? "destructive"
                                  : units <= stockThreshold
                                    ? "secondary"
                                    : "outline"
                              }
                              className={
                                units > 0 && units <= stockThreshold
                                  ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300"
                                  : undefined
                              }
                            >
                              {units === 0
                                ? "Sem estoque"
                                : units <= stockThreshold
                                  ? `${units} em estoque`
                                  : `${units} unidades`}
                            </Badge>
                          ) : (
                            <Badge variant="secondary">Controle de saldo desligado</Badge>
                          )}
                        </div>
                        {product.sku ? (
                          <p className="mt-1 text-xs text-muted-foreground">SKU: {product.sku}</p>
                        ) : null}
                        <span className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground">
                          {expanded ? "Recolher detalhes" : "Ver detalhes"}
                          <ChevronDown
                            className={`size-3.5 transition-transform ${expanded ? "rotate-180" : ""}`}
                          />
                        </span>
                      </div>
                    </button>
                    <Button asChild variant="outline" size="sm" className="shrink-0">
                      <Link to="/produtos" search={{ productId: product.id, source: "estoque" }}>
                        <Pencil className="size-4 sm:mr-1" />
                        <span className="hidden sm:inline">Editar cadastro</span>
                      </Link>
                    </Button>
                  </div>

                  {expanded ? (
                    <div id={`inventory-details-${product.id}`} className="space-y-3">
                      {optionSummary ? (
                        <p className="text-xs leading-5 text-muted-foreground">{optionSummary}</p>
                      ) : null}
                      {product.manual_sold_out ? (
                        <p className="text-xs text-amber-700 dark:text-amber-300">
                          Marcado como esgotado manualmente; ajuste isso no cadastro para liberar a
                          venda.
                        </p>
                      ) : null}
                      {allVariantsPaused ? (
                        <p className="text-xs text-amber-700 dark:text-amber-300">
                          Todas as variações estão pausadas. Ative uma variação abaixo para receber
                          pedidos.
                        </p>
                      ) : null}
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2">
                        <div>
                          <p className="text-sm font-medium">Disponível para venda</p>
                          <p className="text-xs text-muted-foreground">
                            {product.is_hidden
                              ? "Ao ativar, também será exibido na vitrine."
                              : "Controle a disponibilidade geral deste produto."}
                          </p>
                        </div>
                        <Switch
                          checked={availability}
                          disabled={availabilityBusy === product.id}
                          aria-label={`${availability ? "Pausar" : "Disponibilizar"} ${product.name} para venda`}
                          onCheckedChange={(checked) => void setProductAvailable(product, checked)}
                        />
                      </div>

                      {product.has_variants ? (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <h3 className="text-sm font-semibold">Peças e variações</h3>
                            <span className="text-xs text-muted-foreground">
                              {product.product_variants.length}{" "}
                              {product.product_variants.length === 1 ? "variação" : "variações"}
                            </span>
                          </div>
                          {product.product_variants.length ? (
                            product.product_variants.map((variant) => {
                              const key = `variant:${variant.id}`;
                              return (
                                <div
                                  key={variant.id}
                                  className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_9rem_auto] sm:items-center"
                                >
                                  <div className="min-w-0">
                                    <p className="break-words text-sm font-medium">
                                      {variant.label}
                                    </p>
                                    {variant.sku ? (
                                      <p className="mt-0.5 text-xs text-muted-foreground">
                                        SKU: {variant.sku}
                                      </p>
                                    ) : null}
                                  </div>
                                  <div className="flex items-end gap-2">
                                    <div className="min-w-0 flex-1">
                                      <Label
                                        htmlFor={`stock-${variant.id}`}
                                        className="text-xs text-muted-foreground"
                                      >
                                        Quantidade
                                      </Label>
                                      <Input
                                        id={`stock-${variant.id}`}
                                        type="number"
                                        inputMode="numeric"
                                        min="0"
                                        step="1"
                                        value={stockDrafts[key] ?? String(variant.stock)}
                                        onChange={(event) =>
                                          setStockDrafts((current) => ({
                                            ...current,
                                            [key]: event.target.value,
                                          }))
                                        }
                                        className="mt-1 h-9"
                                      />
                                    </div>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      disabled={savingKey === key}
                                      onClick={() => void saveStock(product, variant.id)}
                                    >
                                      {savingKey === key ? "Salvando" : "Salvar"}
                                    </Button>
                                  </div>
                                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                                    <span className="text-xs text-muted-foreground">
                                      Variação à venda
                                    </span>
                                    <Switch
                                      checked={variant.is_available !== false}
                                      disabled={availabilityBusy === variant.id}
                                      aria-label={`${variant.is_available === false ? "Ativar" : "Pausar"} variação ${variant.label}`}
                                      onCheckedChange={(checked) =>
                                        void setVariantAvailable(product, variant.id, checked)
                                      }
                                    />
                                  </div>
                                </div>
                              );
                            })
                          ) : (
                            <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
                              Este produto está marcado com variações, mas ainda não tem combinações
                              cadastradas.
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_9rem_auto] sm:items-end">
                          <div>
                            <h3 className="text-sm font-semibold">Saldo da peça</h3>
                            <p className="mt-1 text-xs text-muted-foreground">
                              Informe quantas unidades físicas estão disponíveis.
                            </p>
                          </div>
                          <div>
                            <Label
                              htmlFor={`stock-${product.id}`}
                              className="text-xs text-muted-foreground"
                            >
                              Quantidade
                            </Label>
                            <Input
                              id={`stock-${product.id}`}
                              type="number"
                              inputMode="numeric"
                              min="0"
                              step="1"
                              value={stockDrafts[`product:${product.id}`] ?? String(product.stock)}
                              onChange={(event) =>
                                setStockDrafts((current) => ({
                                  ...current,
                                  [`product:${product.id}`]: event.target.value,
                                }))
                              }
                              className="mt-1 h-9"
                            />
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={savingKey === `product:${product.id}`}
                            onClick={() => void saveStock(product)}
                          >
                            {savingKey === `product:${product.id}`
                              ? "Salvando"
                              : "Salvar quantidade"}
                          </Button>
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <section className="surface mt-4 p-6 text-center">
          <Boxes className="mx-auto size-9 text-muted-foreground" />
          <h2 className="mt-3 font-semibold">
            {products.length
              ? "Nenhum item corresponde à pesquisa"
              : "Seu estoque ainda está vazio"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {products.length
              ? "Tente outro nome, SKU, cor ou tamanho, ou altere o filtro."
              : "Cadastre uma peça com quantidade e variações; ela aparecerá automaticamente neste estoque."}
          </p>
          {!products.length ? (
            <Button className="mt-4" onClick={() => setCreateProductOpen(true)}>
              <Plus className="mr-2 size-4" /> Cadastrar a primeira peça
            </Button>
          ) : null}
        </section>
      )}
      {createProductOpen ? (
        <ProductCreationModal onClose={() => setCreateProductOpen(false)} />
      ) : null}
    </AppShell>
  );
}
