import { useEffect, useId, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CollapsibleSection } from "@/components/CollapsibleSection";
import {
  getStoreMercadoPagoSettings,
  saveStoreMercadoPagoToken,
  saveStoreMercadoPagoWebhook,
  finishStoreMercadoPagoSetup,
  setStoreMercadoPagoEnabled,
} from "@/lib/mercadopago-settings.functions";
import {
  canEnableStoreMercadoPago,
  type StoreMercadoPagoSettings,
} from "@/lib/mercadopago-settings";

type WizardStep = "access-token" | "webhook" | "review";

export function StoreMercadoPagoSettings({ storeId }: { storeId: string }) {
  const queryClient = useQueryClient();
  const getSettings = useServerFn(getStoreMercadoPagoSettings);
  const saveToken = useServerFn(saveStoreMercadoPagoToken);
  const saveWebhook = useServerFn(saveStoreMercadoPagoWebhook);
  const finishSetup = useServerFn(finishStoreMercadoPagoSetup);
  const setEnabled = useServerFn(setStoreMercadoPagoEnabled);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<WizardStep>("access-token");
  const [secret, setSecret] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fieldId = useId();
  const switchId = useId();
  const queryKey = ["store-mercadopago-settings", storeId];
  const settings = useQuery({
    queryKey,
    queryFn: () => getSettings({ data: { storeId } }),
    retry: false,
  });
  const data = settings.data;
  const active = Boolean(data?.enabled && data && canEnableStoreMercadoPago(data));

  useEffect(() => {
    setOpen(false);
    setSecret("");
    setError(null);
    setVisible(false);
  }, [storeId]);

  function update(next: StoreMercadoPagoSettings) {
    queryClient.setQueryData(queryKey, next);
    void queryClient.invalidateQueries({
      queryKey: ["mercadopago-marketplace-connection", storeId],
    });
  }

  function changeStep(next: WizardStep) {
    setSecret("");
    setVisible(false);
    setError(null);
    setStep(next);
  }

  function openWizard(replace = false) {
    if (!data) return;
    changeStep(replace || data.step === "complete" ? "access-token" : data.step);
    setOpen(true);
  }

  async function toggle(enabled: boolean) {
    if (busy || !data) return;
    if (enabled && !data.setupComplete) {
      openWizard();
      return;
    }
    setBusy(true);
    try {
      update(await setEnabled({ data: { storeId, enabled } }));
      toast.success(
        enabled ? "Pagamentos ativados." : "Pagamentos desativados. Suas chaves foram mantidas.",
      );
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Não foi possível alterar os pagamentos.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function apply() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      let next: StoreMercadoPagoSettings;
      if (step === "access-token") {
        next = await saveToken({ data: { storeId, accessToken: secret } });
        update(next);
        changeStep("webhook");
      } else if (step === "webhook") {
        next = await saveWebhook({ data: { storeId, webhookSecret: secret } });
        update(next);
        changeStep("review");
      } else {
        next = await finishSetup({ data: { storeId } });
        update(next);
        setSecret("");
        setOpen(false);
        toast.success(
          next.enabled
            ? "Configuração concluída. Pagamentos ativados."
            : "Configuração salva. A ativação ainda depende da liberação do checkout.",
        );
      }
    } catch (cause) {
      // Keep private values only in this transient input, never in cache or storage.
      setError(cause instanceof Error ? cause.message : "Não foi possível aplicar a configuração.");
    } finally {
      setBusy(false);
    }
  }

  async function copyWebhook() {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.webhookUrl);
      toast.success("Endereço de notificações copiado.");
    } catch {
      toast.error("Não foi possível copiar. Selecione e copie o endereço abaixo.");
    }
  }

  const stepNumber = step === "access-token" ? 1 : step === "webhook" ? 2 : 3;
  return (
    <>
      <CollapsibleSection title="Mercado Pago" icon={<CreditCard className="size-4" />}>
        {settings.isPending ? (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Carregando configuração…
          </p>
        ) : null}
        {settings.isError ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-destructive">
              Não foi possível carregar o Mercado Pago desta loja.
            </p>
            <Button type="button" variant="outline" onClick={() => void settings.refetch()}>
              Tentar novamente
            </Button>
          </div>
        ) : null}
        {data ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <Label htmlFor={switchId}>Aceitar pagamentos pelo Mercado Pago</Label>
                <p className="break-words text-xs text-muted-foreground">
                  {data.merchantNickname || "Conta do proprietário"}
                </p>
              </div>
              <Switch
                id={switchId}
                checked={active}
                disabled={busy}
                onCheckedChange={(next) => void toggle(next)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={active ? "default" : "secondary"}>
                {active
                  ? "Ativado"
                  : data.setupComplete
                    ? "Configurado · desativado"
                    : data.hasAccessToken
                      ? "Configuração incompleta"
                      : "Não conectado"}
              </Badge>
              {data.hasAccessToken ? (
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <ShieldCheck className="size-3.5" />
                  Chaves protegidas
                </span>
              ) : null}
            </div>
            {!data.platformReady ? (
              <p className="text-xs text-muted-foreground">
                A ativação dos pagamentos aguarda a validação de segurança do checkout Vitrini. Você
                já pode salvar suas chaves.
              </p>
            ) : null}
            {!data.eligible ? (
              <p className="text-xs text-muted-foreground">
                O pagamento com cartão está disponível somente para lojas Premium de Roupas, Roupas
                Esportivas e Roupas de Treino / Academia.
              </p>
            ) : null}
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => openWizard(data.setupComplete)}
            >
              <Settings2 className="size-4" />
              {data.setupComplete
                ? "Alterar configuração"
                : data.hasAccessToken
                  ? "Continuar configuração"
                  : "Conectar conta Mercado Pago"}
            </Button>
          </div>
        ) : null}
      </CollapsibleSection>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (busy) return;
          setOpen(next);
          if (!next) {
            setSecret("");
            setVisible(false);
            setError(null);
          }
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Conectar conta Mercado Pago</DialogTitle>
            <DialogDescription>
              Etapa {stepNumber} de 3 ·{" "}
              {step === "access-token"
                ? "Access Token"
                : step === "webhook"
                  ? "Notificações de pagamento"
                  : "Concluir configuração"}
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2" aria-hidden="true">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={`h-1 flex-1 rounded-sm ${n <= stepNumber ? "bg-primary" : "bg-muted"}`}
              />
            ))}
          </div>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void apply();
            }}
          >
            {step === "access-token" ? (
              <>
                <p className="text-sm">
                  No Mercado Pago, abra{" "}
                  <strong>Suas integrações → sua aplicação → Credenciais de produção</strong> e
                  copie o <strong>Access Token</strong> da conta que receberá as vendas.
                </p>
                <Button type="button" variant="link" className="h-auto p-0" asChild>
                  <a
                    href="https://www.mercadopago.com.br/developers/panel/app"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Abrir Mercado Pago
                    <ExternalLink className="size-3.5" />
                  </a>
                </Button>
                {data?.hasAccessToken ? (
                  <p className="text-sm text-destructive">
                    Aplicar uma nova chave substitui a conexão desta loja e desativa seus pagamentos
                    até concluir as etapas novamente.
                  </p>
                ) : null}
              </>
            ) : null}
            {step === "webhook" ? (
              <>
                <p className="flex items-center gap-2 text-sm text-primary">
                  <Check className="size-4" />
                  Conta verificada: {data?.merchantNickname || "proprietário"}
                </p>
                <p className="text-sm">
                  Na mesma aplicação do Mercado Pago, abra <strong>Webhooks</strong>, configure o
                  endereço abaixo para o evento <strong>Pagamentos</strong> e copie a{" "}
                  <strong>assinatura secreta</strong>.
                </p>
                <div className="flex items-start gap-2">
                  <p className="min-w-0 flex-1 select-all break-all rounded-md border bg-muted/40 p-2 text-xs">
                    {data?.webhookUrl}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Copiar endereço de notificações"
                    title="Copiar endereço de notificações"
                    onClick={() => void copyWebhook()}
                  >
                    <Copy className="size-4" />
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Use a assinatura fornecida pelo Mercado Pago. Não é a Public Key nem o Client
                  Secret.
                </p>
              </>
            ) : null}
            {step !== "review" ? (
              <div className="space-y-2">
                <Label htmlFor={fieldId}>
                  {step === "access-token"
                    ? "Access Token de produção"
                    : "Assinatura secreta do webhook"}
                </Label>
                <div className="relative">
                  <Input
                    id={fieldId}
                    type={visible ? "text" : "password"}
                    value={secret}
                    onChange={(event) => setSecret(event.target.value)}
                    className="pr-12"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    minLength={step === "access-token" ? 20 : 16}
                    maxLength={4096}
                    disabled={busy}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0"
                    aria-label={visible ? "Ocultar chave" : "Mostrar chave"}
                    title={visible ? "Ocultar chave" : "Mostrar chave"}
                    onClick={() => setVisible(!visible)}
                  >
                    {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </Button>
                </div>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <KeyRound className="size-3.5 shrink-0" />A chave salva não será exibida
                  novamente.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="flex items-center gap-2 text-sm">
                  <ShieldCheck className="size-5 text-primary" />
                  Chaves salvas com proteção individual por loja.
                </p>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                  <dt className="text-muted-foreground">Conta</dt>
                  <dd className="min-w-0 break-words">
                    {data?.merchantNickname || "Conta verificada"}
                  </dd>
                  <dt className="text-muted-foreground">Access Token</dt>
                  <dd>Salvo</dd>
                  <dt className="text-muted-foreground">Notificações</dt>
                  <dd>Chave salva</dd>
                </dl>
                {!data?.platformReady ? (
                  <p className="text-sm text-muted-foreground">
                    A configuração ficará salva, mas os pagamentos continuarão desativados até a
                    validação do checkout Vitrini.
                  </p>
                ) : null}
                {!data?.eligible ? (
                  <p className="text-sm text-muted-foreground">
                    A ativação também exige uma loja Premium de moda elegível.
                  </p>
                ) : null}
              </div>
            )}
            {error ? (
              <p role="alert" className="break-words text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <div className="flex flex-wrap justify-between gap-2 border-t pt-4">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  if (step === "access-token") {
                    setOpen(false);
                    setSecret("");
                  } else changeStep(step === "review" ? "webhook" : "access-token");
                }}
              >
                <ArrowLeft className="size-4" />
                {step === "access-token" ? "Cancelar" : "Voltar"}
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : step === "review" ? (
                  <Check className="size-4" />
                ) : (
                  <ArrowRight className="size-4" />
                )}
                {busy
                  ? "Aplicando…"
                  : step === "review"
                    ? "Concluir configuração"
                    : "Aplicar e continuar"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
