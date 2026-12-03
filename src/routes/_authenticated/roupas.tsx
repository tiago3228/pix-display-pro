import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Shirt, Plus, Package, Check } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CollapsibleSection } from "@/components/CollapsibleSection";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useMyStore } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import {
  FASHION_COLOR_SUGGESTIONS,
  FASHION_COLLECTION_SUGGESTIONS,
  FASHION_SIZE_SUGGESTIONS,
  mergeFashionSuggestions,
} from "@/lib/fashion-product-options";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/roupas")({ component: ClothingStore });

const initialCategories = [
  "Camisas",
  "Camisetas",
  "Blusas",
  "Regatas",
  "Calças",
  "Jeans",
  "Shorts",
  "Bermudas",
  "Saias",
  "Vestidos",
  "Conjuntos",
  "Jaquetas",
  "Blazers",
  "Moletons",
  "Moda Praia",
  "Íntimos",
  "Infantil",
  "Social",
  "Personalizados",
];
type CatalogAction = "category" | "size" | "color" | "collection";

function ClothingStore() {
  const { data: store } = useMyStore();
  const client = useQueryClient();
  const [catalogAction, setCatalogAction] = useState<CatalogAction | null>(null);
  const [catalogValue, setCatalogValue] = useState("");
  const [savingCatalogValue, setSavingCatalogValue] = useState(false);
  const categories = useQuery({
    queryKey: ["clothing-categories", store?.id],
    enabled: Boolean(store?.id),
    queryFn: async () => {
      const r = await supabase
        .from("categories")
        .select("id,name,position")
        .eq("store_id", store!.id)
        .eq("module", "roupas")
        .order("position");
      if (r.error) throw r.error;
      return r.data ?? [];
    },
  });
  const products = useQuery({
    queryKey: ["clothing-products", store?.id],
    enabled: Boolean(store?.id),
    queryFn: async () => {
      const r = await supabase
        .from("products")
        .select("id,is_hidden")
        .eq("store_id", store!.id)
        .eq("module", "roupas");
      if (r.error) throw r.error;
      return r.data ?? [];
    },
  });
  const settings = useQuery({
    queryKey: ["clothing-settings", store?.id],
    enabled: Boolean(store?.id),
    queryFn: async () => {
      const r = await supabase
        .from("clothing_store_settings")
        .select(
          "store_id,sell_clothing,sell_accessories,sell_shoes,custom_sizes,custom_colors,custom_collections",
        )
        .eq("store_id", store!.id)
        .maybeSingle();
      if (r.error) throw r.error;
      return (
        r.data ?? {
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
  async function updateSetting(
    field: "sell_clothing" | "sell_accessories" | "sell_shoes",
    value: boolean,
  ) {
    if (!store) return;
    await supabase
      .from("clothing_store_settings")
      .upsert({ store_id: store.id, [field]: value } as never);
    await client.invalidateQueries({ queryKey: ["clothing-settings", store.id] });
  }
  const sizes = mergeFashionSuggestions(FASHION_SIZE_SUGGESTIONS, settings.data?.custom_sizes);
  const colors = mergeFashionSuggestions(FASHION_COLOR_SUGGESTIONS, settings.data?.custom_colors);
  const collections = mergeFashionSuggestions(
    FASHION_COLLECTION_SUGGESTIONS,
    settings.data?.custom_collections,
  );

  async function saveCatalogValue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!store || !catalogAction || savingCatalogValue) return;
    const value = catalogValue.trim();
    if (!value) return;
    if (value.length > 80) {
      toast.error("Use no máximo 80 caracteres.");
      return;
    }

    const existingValues =
      catalogAction === "category"
        ? [...(categories.data ?? []).map((category) => category.name), ...initialCategories]
        : catalogAction === "size"
          ? sizes
          : catalogAction === "color"
            ? colors
            : collections;
    if (
      existingValues.some(
        (item) => item.trim().toLocaleLowerCase("pt-BR") === value.toLocaleLowerCase("pt-BR"),
      )
    ) {
      toast.error("Esse item já está cadastrado ou disponível nas sugestões.");
      return;
    }

    setSavingCatalogValue(true);
    try {
      if (catalogAction === "category") {
        const nextPosition =
          Math.max(-1, ...(categories.data ?? []).map((category) => category.position ?? -1)) + 1;
        const { error } = await supabase.from("categories").insert({
          store_id: store.id,
          name: value,
          module: "roupas",
          position: nextPosition,
        });
        if (error) throw error;
        await Promise.all([
          client.invalidateQueries({ queryKey: ["clothing-categories", store.id] }),
          client.invalidateQueries({ queryKey: ["categories", store.id] }),
        ]);
      } else {
        const { error } = await supabase.rpc("add_clothing_catalog_option", {
          p_store_id: store.id,
          p_option_type: catalogAction,
          p_value: value,
        });
        if (error) throw error;
        await client.invalidateQueries({ queryKey: ["clothing-settings", store.id] });
      }
      toast.success("Item adicionado às opções da sua loja.");
      setCatalogAction(null);
      setCatalogValue("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar este item.");
    } finally {
      setSavingCatalogValue(false);
    }
  }

  const catalogActionLabels: Record<CatalogAction, string> = {
    category: "categoria",
    size: "tamanho",
    color: "cor",
    collection: "coleção",
  };
  const categoryNames = mergeFashionSuggestions(
    initialCategories,
    categories.data?.map((category) => category.name),
  );
  const active = (products.data ?? []).filter((p) => !p.is_hidden).length;
  return (
    <AppShell
      title="👕 Roupas"
      description="Loja Premium de moda flexível e personalizável"
      action={
        <Button size="sm" asChild>
          <a href="/produtos?module=roupas&guided=1">
            <Plus className="mr-1.5 size-4" /> Novo produto
          </a>
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="surface flex items-center gap-3 p-4">
          <Shirt className="size-5 text-primary" />
          <div>
            <p className="text-xs text-muted-foreground">Produtos ativos</p>
            <p className="text-xl font-bold">
              {store?.plan === "pro" ? `${active} · ilimitados` : `${active}/5`}
            </p>
          </div>
        </div>
        <div className="surface flex items-center gap-3 p-4">
          <Package className="size-5 text-primary" />
          <div>
            <p className="text-xs text-muted-foreground">Produtos armazenados</p>
            <p className="text-xl font-bold">{products.data?.length ?? 0}</p>
          </div>
        </div>
        <div className="surface p-4">
          <p className="text-xs text-muted-foreground">Categorias</p>
          <p className="text-xl font-bold">{categoryNames.length}</p>
        </div>
      </div>
      <CollapsibleSection
        title="📂 Categorias"
        description={`${categoryNames.length} categorias disponíveis`}
        className="mt-4"
      >
        <div className="flex flex-wrap gap-2">
          {categoryNames.map((category) => (
            <Badge key={category} variant="secondary">
              {category}
            </Badge>
          ))}
        </div>
        <Button
          size="sm"
          variant="outline"
          className="mt-3"
          onClick={() => setCatalogAction("category")}
        >
          <Plus className="mr-1.5 size-4" /> Adicionar categoria
        </Button>
      </CollapsibleSection>
      <CollapsibleSection
        title="🏷️ Marcas e modelos"
        description="Sugestões e cadastros personalizados"
        className="mt-4"
      >
        <p className="text-sm text-muted-foreground">
          Use o Cadastro Inteligente ou o formulário avançado para informar marcas, modelos e
          características. Tudo permanece editável.
        </p>
        <Button size="sm" variant="outline" className="mt-3" asChild>
          <a href="/produtos?module=roupas&guided=1">Cadastrar produto</a>
        </Button>
      </CollapsibleSection>
      <CollapsibleSection
        title="📏 Tamanhos"
        description={`${sizes.length} opções disponíveis`}
        className="mt-4"
      >
        <div className="flex flex-wrap gap-2">
          {sizes.map((size) => (
            <Badge key={size} variant="secondary">
              {size}
            </Badge>
          ))}
        </div>
        <Button
          size="sm"
          variant="outline"
          className="mt-3"
          onClick={() => setCatalogAction("size")}
        >
          <Plus className="mr-1.5 size-4" /> Adicionar tamanho
        </Button>
      </CollapsibleSection>
      <CollapsibleSection
        title="🎨 Cores"
        description={`${colors.length} opções disponíveis`}
        className="mt-4"
      >
        <div className="flex flex-wrap gap-2">
          {colors.map((color) => (
            <Badge key={color} variant="secondary">
              {color}
            </Badge>
          ))}
        </div>
        <Button
          size="sm"
          variant="outline"
          className="mt-3"
          onClick={() => setCatalogAction("color")}
        >
          <Plus className="mr-1.5 size-4" /> Adicionar cor
        </Button>
      </CollapsibleSection>
      <CollapsibleSection
        title="🧵 Coleções"
        description={`${collections.length} opções disponíveis`}
        className="mt-4"
      >
        <div className="flex flex-wrap gap-2">
          {collections.map((collection) => (
            <Badge key={collection} variant="secondary">
              {collection}
            </Badge>
          ))}
        </div>
        <Button
          size="sm"
          variant="outline"
          className="mt-3"
          onClick={() => setCatalogAction("collection")}
        >
          <Plus className="mr-1.5 size-4" /> Criar coleção
        </Button>
      </CollapsibleSection>
      <CollapsibleSection
        title="🛍️ O que minha loja vende?"
        description="Ative acessórios e calçados opcionalmente"
        className="mt-4"
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-lg border p-3">
            <span>👕 Roupas</span>
            <Switch
              checked={settings.data?.sell_clothing ?? true}
              onCheckedChange={(value) => void updateSetting("sell_clothing", value)}
            />
          </div>
          <div className="flex items-center justify-between rounded-lg border p-3">
            <span>👜 Acessórios</span>
            <Switch
              checked={settings.data?.sell_accessories ?? false}
              onCheckedChange={(value) => void updateSetting("sell_accessories", value)}
            />
          </div>
          <div className="flex items-center justify-between rounded-lg border p-3">
            <span>👟 Calçados</span>
            <Switch
              checked={settings.data?.sell_shoes ?? false}
              onCheckedChange={(value) => void updateSetting("sell_shoes", value)}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Calçados permanece um módulo independente. Esta opção apenas indica que a loja de Roupas
            também oferece essa linha.
          </p>
        </div>
      </CollapsibleSection>
      <CollapsibleSection
        title="⚙️ Configurações avançadas"
        description="Destaques, ofertas, filtros e personalização"
        className="mt-4"
      >
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Ajuste preço e promoções, imagens, variações, destaque e visibilidade no cadastro de
            cada produto. As mudanças são refletidas na vitrine pública de acordo com as opções de
            exibição.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" asChild>
              <a href="/produtos?module=roupas&guided=1">
                <Plus className="mr-1.5 size-4" /> Cadastrar produto
              </a>
            </Button>
            <Button size="sm" variant="outline" asChild>
              <a href="/produtos?module=roupas">Gerenciar produtos</a>
            </Button>
          </div>
          <div className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
            <p className="rounded-md border p-3">
              <strong>Promoções e preços:</strong> configurados no formulário do produto.
            </p>
            <p className="rounded-md border p-3">
              <strong>Imagens e variações:</strong> gerenciadas no cadastro do produto.
            </p>
          </div>
        </div>
      </CollapsibleSection>
      <Dialog
        open={catalogAction !== null}
        onOpenChange={(open) => {
          if (!open && !savingCatalogValue) {
            setCatalogAction(null);
            setCatalogValue("");
          }
        }}
      >
        <DialogContent>
          <form onSubmit={(event) => void saveCatalogValue(event)}>
            <DialogHeader>
              <DialogTitle>
                Adicionar {catalogAction ? catalogActionLabels[catalogAction] : "opção"}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-2 py-4">
              <Label htmlFor="clothing-catalog-value">
                Nome da {catalogAction ? catalogActionLabels[catalogAction] : "opção"}
              </Label>
              <Input
                id="clothing-catalog-value"
                autoFocus
                maxLength={80}
                placeholder={
                  catalogAction === "category"
                    ? "Ex.: Moda plus size"
                    : catalogAction === "size"
                      ? "Ex.: XG"
                      : catalogAction === "color"
                        ? "Ex.: Verde-oliva"
                        : "Ex.: Alto verão"
                }
                value={catalogValue}
                onChange={(event) => setCatalogValue(event.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {catalogAction === "category"
                  ? "A categoria será salva na loja e ficará disponível para classificar produtos."
                  : "A opção ficará salva para esta loja e disponível nos próximos cadastros de produtos."}
              </p>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setCatalogAction(null);
                  setCatalogValue("");
                }}
                disabled={savingCatalogValue}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={!catalogValue.trim() || savingCatalogValue}>
                {savingCatalogValue ? "Salvando…" : "Salvar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
