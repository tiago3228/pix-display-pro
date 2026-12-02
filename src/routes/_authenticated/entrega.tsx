import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useMyStore } from "@/hooks/useAuth";
import { isFashionStoreCategory } from "@/lib/store-niche";
import {
  getMyFashionDeliverySettings,
  saveMyFashionDeliverySettings,
} from "@/lib/delivery.functions";

export const Route = createFileRoute("/_authenticated/entrega")({ component: DeliverySettings });

type DeliveryForm = {
  enabled: boolean;
  originCep: string;
  radiusKm: number;
  deliveryFee: number;
};

const emptyForm: DeliveryForm = {
  enabled: false,
  originCep: "",
  radiusKm: 5,
  deliveryFee: 0,
};

function DeliverySettings() {
  const { data: store, isLoading: storeLoading } = useMyStore();
  const queryClient = useQueryClient();
  const loadSettings = useServerFn(getMyFashionDeliverySettings);
  const saveSettings = useServerFn(saveMyFashionDeliverySettings);
  const [form, setForm] = useState<DeliveryForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const isFashionStore = isFashionStoreCategory(store?.category);
  const settingsQuery = useQuery({
    queryKey: ["fashion-delivery-settings", store?.id],
    enabled: Boolean(store?.id && isFashionStore),
    queryFn: () => loadSettings({ data: { storeId: store!.id } }),
  });

  useEffect(() => {
    if (settingsQuery.data) setForm(settingsQuery.data.settings);
  }, [settingsQuery.data]);

  async function handleSave() {
    if (!store || !settingsQuery.data?.hasProAccess) return;
    const originCep = form.originCep.replace(/\D/g, "");
    if (form.enabled && !/^\d{8}$/.test(originCep)) {
      toast.error("Informe um CEP de origem válido com 8 dígitos.");
      return;
    }
    if (!Number.isFinite(form.radiusKm) || form.radiusKm <= 0) {
      toast.error("Informe um raio de entrega maior que zero.");
      return;
    }
    if (!Number.isFinite(form.deliveryFee) || form.deliveryFee < 0) {
      toast.error("Informe uma taxa de entrega válida.");
      return;
    }

    setSaving(true);
    try {
      await saveSettings({
        data: {
          storeId: store.id,
          enabled: form.enabled,
          originCep,
          radiusKm: form.radiusKm,
          deliveryFee: form.deliveryFee,
        },
      });
      await queryClient.invalidateQueries({ queryKey: ["fashion-delivery-settings", store.id] });
      toast.success("Configuração de entrega salva.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar o frete.");
    } finally {
      setSaving(false);
    }
  }

  if (storeLoading) {
    return (
      <AppShell title="Entrega e frete" description="Configuração da loja">
        <p role="status" className="text-sm text-muted-foreground">
          Carregando loja...
        </p>
      </AppShell>
    );
  }

  if (!store || !isFashionStore) {
    return (
      <AppShell
        title="Entrega e frete"
        description="Disponível para as três categorias Premium de moda"
      >
        <div className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
          Esta configuração está disponível somente para lojas de Roupas, Roupas Esportivas e Roupas
          de Treino / Academia.
        </div>
      </AppShell>
    );
  }

  if (settingsQuery.isLoading) {
    return (
      <AppShell title="Entrega e frete" description="Área atendida e taxa por pedido">
        <p role="status" className="text-sm text-muted-foreground">
          Carregando configuração...
        </p>
      </AppShell>
    );
  }

  if (settingsQuery.isError || !settingsQuery.data) {
    return (
      <AppShell title="Entrega e frete" description="Área atendida e taxa por pedido">
        <div className="space-y-3 rounded-xl border border-destructive/30 bg-card p-5">
          <p className="text-sm font-medium">Não foi possível carregar a configuração de frete.</p>
          <p className="text-sm text-muted-foreground">
            Verifique se a migration <code>20261202100000_add_store_delivery_settings.sql</code> foi
            revisada e aplicada no Supabase.
          </p>
          {settingsQuery.error instanceof Error ? (
            <p className="text-xs text-muted-foreground">{settingsQuery.error.message}</p>
          ) : null}
          <Button variant="outline" onClick={() => void settingsQuery.refetch()}>
            Tentar novamente
          </Button>
        </div>
      </AppShell>
    );
  }

  const canEdit = settingsQuery.data.hasProAccess;

  return (
    <AppShell
      title="Entrega e frete"
      description="Configure a área atendida e a taxa; cada produto também controla se aceita entrega."
      action={
        <Button size="sm" disabled={saving || !canEdit} onClick={() => void handleSave()}>
          {saving ? "Salvando..." : "Salvar frete"}
        </Button>
      }
    >
      {!canEdit ? (
        <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
          A configuração de entrega exige acesso PRO ativo. A retirada continua disponível.
        </div>
      ) : null}
      <section className="space-y-5 rounded-2xl border bg-card p-4 sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <Label htmlFor="fashion-delivery-enabled" className="text-sm font-semibold">
              Habilitar entrega para esta loja
            </Label>
            <p className="mt-1 text-xs text-muted-foreground">
              Quando desligada, o checkout oferece somente retirada.
            </p>
          </div>
          <Switch
            id="fashion-delivery-enabled"
            checked={form.enabled}
            disabled={!canEdit || saving}
            onCheckedChange={(enabled) => setForm((current) => ({ ...current, enabled }))}
          />
        </div>

        {form.enabled ? (
          <div className="grid gap-4 border-t pt-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="fashion-origin-cep">CEP de origem</Label>
              <Input
                id="fashion-origin-cep"
                inputMode="numeric"
                autoComplete="postal-code"
                maxLength={9}
                disabled={!canEdit || saving}
                value={form.originCep}
                onChange={(event) =>
                  setForm((current) => ({ ...current, originCep: event.target.value }))
                }
                placeholder="00000-000"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="fashion-delivery-radius">Raio máximo (km)</Label>
              <Input
                id="fashion-delivery-radius"
                type="number"
                min="0.1"
                max="500"
                step="0.1"
                disabled={!canEdit || saving}
                value={form.radiusKm}
                onChange={(event) =>
                  setForm((current) => ({ ...current, radiusKm: Number(event.target.value) }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="fashion-delivery-fee">Taxa fixa por pedido (R$)</Label>
              <Input
                id="fashion-delivery-fee"
                type="number"
                min="0"
                step="0.01"
                disabled={!canEdit || saving}
                value={form.deliveryFee}
                onChange={(event) =>
                  setForm((current) => ({ ...current, deliveryFee: Number(event.target.value) }))
                }
              />
            </div>
            <p className="text-xs text-muted-foreground sm:col-span-3">
              A distância é aproximada entre os CEPs, em linha reta, não pelo trajeto das ruas. Use
              R$ 0 para entrega grátis. O CEP de origem, o raio e a taxa permanecem no servidor.
            </p>
          </div>
        ) : null}
      </section>
    </AppShell>
  );
}
