import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Plus, TicketPercent } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { COUPON_DISCOUNT_PRESETS, isValidCouponCode, normalizeCouponCode } from "@/lib/coupons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

type CouponRow = {
  id: string;
  code: string;
  discount_percent: number;
  is_active: boolean;
};

export function StoreCouponsManager({ storeId }: { storeId: string }) {
  const queryClient = useQueryClient();
  const [code, setCode] = useState("");
  const [percent, setPercent] = useState(10);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const {
    data: coupons = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["store-coupons", storeId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("store_coupons")
        .select("id, code, discount_percent, is_active")
        .eq("store_id", storeId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as CouponRow[];
    },
    enabled: Boolean(storeId),
  });

  async function createCoupon() {
    const normalizedCode = normalizeCouponCode(code);
    if (!isValidCouponCode(normalizedCode)) {
      toast.error("Use um código com 3 a 32 caracteres: letras, números, hífen ou sublinhado.");
      return;
    }
    if (!Number.isInteger(percent) || percent < 1 || percent > 95) {
      toast.error("Informe um desconto inteiro entre 1% e 95%.");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("store_coupons").insert({
      store_id: storeId,
      code: normalizedCode,
      discount_percent: percent,
      is_active: true,
    });
    setSaving(false);
    if (error) {
      toast.error(
        error.code === "23505"
          ? "Esta loja já possui um cupom com esse código."
          : `Não foi possível criar o cupom: ${error.message}`,
      );
      return;
    }
    setCode("");
    toast.success(`Cupom ${normalizedCode} criado e ativado.`);
    await queryClient.invalidateQueries({ queryKey: ["store-coupons", storeId] });
  }

  async function setCouponActive(coupon: CouponRow, isActive: boolean) {
    setUpdatingId(coupon.id);
    const { error } = await supabase
      .from("store_coupons")
      .update({ is_active: isActive })
      .eq("id", coupon.id)
      .eq("store_id", storeId);
    setUpdatingId(null);
    if (error) {
      toast.error(`Não foi possível atualizar o cupom: ${error.message}`);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["store-coupons", storeId] });
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border bg-card p-4">
        <div className="mb-4 flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <TicketPercent className="size-4" />
          </span>
          <div>
            <p className="font-semibold">Criar cupom</p>
            <p className="text-sm text-muted-foreground">
              Defina o código que o cliente digitará e o percentual aplicado aos produtos elegíveis.
            </p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_180px]">
          <div className="space-y-1.5">
            <Label htmlFor="store-coupon-code">Código do cupom</Label>
            <Input
              id="store-coupon-code"
              value={code}
              maxLength={40}
              placeholder="Ex.: BEMVINDO10"
              onChange={(event) => setCode(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">Será salvo em letras maiúsculas.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="store-coupon-percent">Desconto (%)</Label>
            <Input
              id="store-coupon-percent"
              type="number"
              min={1}
              max={95}
              step={1}
              value={percent}
              onChange={(event) => setPercent(Number(event.target.value))}
            />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Percentuais pré-cadastrados">
          {COUPON_DISCOUNT_PRESETS.map((preset) => (
            <Button
              key={preset}
              type="button"
              size="sm"
              variant={percent === preset ? "default" : "outline"}
              className="h-8 px-2.5"
              onClick={() => setPercent(preset)}
            >
              {preset}%
            </Button>
          ))}
        </div>
        <Button
          type="button"
          className="mt-4 gap-2"
          onClick={() => void createCoupon()}
          disabled={saving}
        >
          {saving ? (
            <span className="animate-pulse">Salvando...</span>
          ) : (
            <>
              <Plus className="size-4" /> Criar cupom
            </>
          )}
        </Button>
      </div>

      <div className="space-y-3">
        <div>
          <h3 className="font-semibold">Seus cupons</h3>
          <p className="text-sm text-muted-foreground">
            Você pode cadastrar mais de um código e ativar ou desativar cada um quando quiser.
          </p>
        </div>
        {isLoading ? <p className="text-sm text-muted-foreground">Carregando cupons...</p> : null}
        {isError ? (
          <p className="text-sm text-destructive">
            Não foi possível carregar os cupons desta loja.
          </p>
        ) : null}
        {!isLoading && !isError && coupons.length === 0 ? (
          <div className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">
            Nenhum cupom cadastrado ainda.
          </div>
        ) : null}
        {coupons.map((coupon) => (
          <div
            key={coupon.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="min-w-0">
                <p className="truncate font-semibold">{coupon.code}</p>
                <p className="text-sm text-muted-foreground">
                  {coupon.discount_percent}% de desconto
                </p>
              </div>
              <Badge variant={coupon.is_active ? "default" : "secondary"}>
                {coupon.is_active ? "Ativo" : "Desativado"}
              </Badge>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor={`coupon-active-${coupon.id}`} className="text-sm">
                {coupon.is_active ? "Ativado" : "Desativado"}
              </Label>
              <Switch
                id={`coupon-active-${coupon.id}`}
                checked={coupon.is_active}
                disabled={updatingId === coupon.id}
                onCheckedChange={(checked) => void setCouponActive(coupon, checked)}
                aria-label={`${coupon.is_active ? "Desativar" : "Ativar"} cupom ${coupon.code}`}
              />
              {updatingId === coupon.id ? (
                <Check className="size-4 animate-pulse text-muted-foreground" />
              ) : null}
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        O desconto é aplicado somente aos produtos que você marcar como elegíveis; o frete não
        recebe desconto.
      </p>
    </div>
  );
}
