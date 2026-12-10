import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, ExternalLink, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useMyStore } from "@/hooks/useAuth";
import { AppShell } from "@/components/AppShell";
import { ProPixCard } from "@/components/ProPixCard";

import {
  cancelProSubscription,
  getMySubscription,
  startProSubscription,
} from "@/lib/subscription.functions";
import { brl, formatDay, BASIC_PLAN_PRODUCT_LIMIT, PRO_TRIAL_DAYS } from "@/lib/format";
import { usePlansPricing, useProPricing } from "@/hooks/usePricing";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authenticated/assinatura")({
  head: () => ({
    meta: [
      { title: "Planos Vitrini | Vitrini" },
      {
        name: "description",
        content:
          "Conheça os planos Básica e PRO e consulte os preços e promoções atuais do Vitrini.",
      },
      { property: "og:title", content: "Planos Vitrini" },
      {
        property: "og:description",
        content: "Planos Básica e PRO para sua vitrine online.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Subscription,
});

const STATUS_LABEL: Record<string, string> = {
  pending: "Aguardando confirmação",
  active: "Ativo",
  authorized: "Ativo",
  past_due: "Pagamento pendente",
  paused: "Pausado",
  canceled: "Cancelado",
  expired: "Expirado",
};

const BASIC_FEATURES = [
  `Até ${BASIC_PLAN_PRODUCT_LIMIT} produtos`,
  "Vitrine pública com link e QR Code",
  "Pedidos pelo WhatsApp",
  "Pix à vista",
  "Painel de pedidos e clientes",
];

const PRO_FEATURES = [
  "Produtos ilimitados",
  "Variações e controle de estoque",
  "Parcelamento das vendas",
  "Controle de parcelas e links de cobrança",
  "Lembretes de cobrança pelo WhatsApp",
  "Dashboard financeiro e relatórios",
];

function Subscription() {
  const { data: store } = useMyStore();
  const pricing = useProPricing();
  const plans = usePlansPricing();
  const queryClient = useQueryClient();
  const [confirmCancel, setConfirmCancel] = useState(false);

  const fetchSubscription = useServerFn(getMySubscription);
  const start = useServerFn(startProSubscription);
  const cancel = useServerFn(cancelProSubscription);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["my-subscription"],
    enabled: Boolean(store?.id),
    queryFn: () => fetchSubscription(),
  });

  const startMutation = useMutation({
    mutationFn: (plan: "basica" | "pro") =>
      start({ data: { origin: window.location.origin, plan } }),
    onSuccess: (result) => {
      if (result.alreadyPending) {
        toast.info("Sua assinatura PRO já está aguardando confirmação.");
        queryClient.invalidateQueries({ queryKey: ["my-subscription"] });
        return;
      }
      if (result.alreadyActive) {
        toast.info("Sua assinatura já está ativa.");
        queryClient.invalidateQueries({ queryKey: ["my-subscription"] });
        return;
      }
      if (result.checkoutUrl) {
        window.location.href = result.checkoutUrl;
        return;
      }
      toast.error("Não foi possível iniciar a assinatura agora.");
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : "";
      toast.error(message || "Não foi possível iniciar a assinatura agora.");
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => cancel(),
    onSuccess: () => {
      toast.success("Cancelamento solicitado. O status será atualizado pelo Mercado Pago.");
      queryClient.invalidateQueries({ queryKey: ["my-subscription"] });
      queryClient.invalidateQueries({ queryKey: ["my-store"] });
    },
    onError: () => toast.error("Não foi possível cancelar a assinatura agora."),
  });

  const subscription = data?.subscription ?? null;
  const trialEndsAt = data?.trialEndsAt ?? store?.pro_trial_ends_at ?? null;
  const isPro = Boolean(data?.hasProAccess);
  const hasContractedProPrice = Boolean(isPro && data?.proSource === "mercadopago" && subscription);
  const proPlanPrice = hasContractedProPrice
    ? brl(subscription?.amount ?? pricing.price)
    : brl(pricing.price);
  const showLaunchPrice = pricing.promoActive && !hasContractedProPrice;

  return (
    <AppShell title="Assinatura" description="Escolha seu plano Vitrini">
      <p className="mb-4 text-sm text-muted-foreground">
        PRO é compartilhado por todas as lojas do mesmo proprietário; os dados continuam separados
        por loja.
      </p>
      {data?.environment === "test" ? (
        <div className="mb-4 space-y-1 rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
          <p>Ambiente de testes do Mercado Pago. Nenhuma cobrança real é feita.</p>
          <p>
            Importante: no checkout você precisa estar logado em uma conta Mercado Pago
            <strong> diferente da conta vendedora</strong> (a que recebe o pagamento). Com a mesma
            conta, o botão “Confirmar” fica desabilitado. Use uma conta de teste comprador ou uma
            janela anônima.
          </p>
          <p>
            Cartões reais são <strong>sempre recusados</strong> em teste. Use um cartão de teste:
            Mastercard <strong>5031 4332 1540 6351</strong>, validade <strong>11/30</strong>, CVV{" "}
            <strong>123</strong>, titular <strong>APRO</strong> (aprovado) e CPF{" "}
            <strong>123.456.789-09</strong>. Titular <strong>OTHE</strong> simula recusa.
          </p>
        </div>
      ) : null}

      {isPro && data?.proSource === "trial" && trialEndsAt && !subscription ? (
        <div className="mb-4 rounded-lg border border-primary/40 bg-primary/5 p-4 text-sm">
          <p className="font-semibold">Você está nos {PRO_TRIAL_DAYS} dias grátis do PRO</p>
          <p className="mt-1 text-muted-foreground">
            O teste termina em {formatDay(trialEndsAt)}. Depois dessa data, será necessário assinar
            a Básica por {brl(plans.basicPrice)}/mês ou a PRO por {brl(pricing.price)}/mês para
            continuar usando os recursos pagos.
          </p>
        </div>
      ) : null}

      {subscription ? (
        <section className="surface mb-5 space-y-2 p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">Minha assinatura</p>
            <Badge variant={isPro ? "default" : "secondary"}>
              {STATUS_LABEL[subscription.status] ?? subscription.status}
            </Badge>
          </div>
          <p className="text-2xl font-bold">
            {brl(subscription.amount)}
            <span className="text-sm font-normal text-muted-foreground">/mês</span>
          </p>
          <dl className="grid gap-1 text-sm text-muted-foreground">
            {subscription.nextBillingDate ? (
              <div>
                Próxima cobrança: <strong>{formatDay(subscription.nextBillingDate)}</strong>
              </div>
            ) : null}
            {subscription.lastPaymentAt ? (
              <div>Último pagamento: {formatDay(subscription.lastPaymentAt)}</div>
            ) : null}
            {subscription.status === "past_due" && subscription.graceUntil ? (
              <div className="text-destructive">
                Regularize até {formatDay(subscription.graceUntil)} para manter o PRO ativo.
              </div>
            ) : null}
            {subscription.canceledAt ? (
              <div>Cancelada em {formatDay(subscription.canceledAt)}</div>
            ) : null}
          </dl>

          <div className="flex flex-col gap-2 pt-2 sm:flex-row">
            {subscription.status === "pending" && subscription.initPoint ? (
              <Button asChild className="h-11 flex-1">
                <a href={subscription.initPoint}>
                  <ExternalLink className="mr-2 size-4" /> Concluir pagamento
                </a>
              </Button>
            ) : null}
            {["pending", "active", "authorized", "past_due", "paused"].includes(
              subscription.status,
            ) ? (
              <Button
                variant="outline"
                className="h-11 flex-1"
                onClick={() => setConfirmCancel(true)}
                disabled={cancelMutation.isPending}
              >
                Cancelar assinatura
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <PlanCard
          name="Básica"
          price={`${brl(plans.basicPrice)}/mês`}
          features={BASIC_FEATURES}
          active={!isPro}
          footer={
            isPro ? (
              <Button className="mt-5 h-11 w-full" variant="outline" disabled>
                Disponível ao cancelar o PRO
              </Button>
            ) : (
              <Button
                className="mt-5 h-11 w-full"
                variant="outline"
                onClick={() => startMutation.mutate("basica")}
                disabled={startMutation.isPending || isLoading}
              >
                {startMutation.isPending
                  ? "Abrindo o Mercado Pago..."
                  : "Assinar Básica com cartão"}
              </Button>
            )
          }
        />
        <PlanCard
          name="PRO"
          price={`${proPlanPrice}/mês`}
          originalPrice={showLaunchPrice ? `${brl(pricing.basePrice)}/mês` : null}
          promoNote={
            showLaunchPrice
              ? `Preço de lançamento durante a fase de desenvolvimento. Quem assinar agora mantém ${brl(pricing.price)}/mês fixos na PRO, mesmo após o reajuste para novos clientes quando o Vitrini for lançado.`
              : null
          }
          features={PRO_FEATURES}
          active={isPro}
          footer={
            isPro ? (
              <Button className="mt-5 h-11 w-full" disabled>
                Plano ativo
              </Button>
            ) : (
              <Button
                className="mt-5 h-11 w-full"
                onClick={() => startMutation.mutate("pro")}
                disabled={startMutation.isPending || isLoading}
              >
                <Sparkles className="mr-2 size-4" />
                {startMutation.isPending ? "Abrindo o Mercado Pago..." : "Assinar com Mercado Pago"}
              </Button>
            )
          }
        />
      </div>

      {!isPro ? <ProPixCard hasPro={false} plan="basica" /> : null}
      <ProPixCard hasPro={isPro} plan="pro" />

      <p className="mt-4 text-center text-xs text-muted-foreground">
        O valor da assinatura recorrente é definido na contratação. O preço de lançamento vale para
        quem assinar durante a fase de desenvolvimento; reajustes após o lançamento serão aplicados
        somente a novos clientes. A Básica custa {brl(plans.basicPrice)}/mês. O cartão e o Pix são
        processados pelo Mercado Pago. No Pix, a confirmação e a ativação são automáticas após a
        aprovação do pagamento. Você pode cancelar quando quiser.
      </p>

      {isError ? (
        <p className="mt-3 text-center text-xs text-destructive">
          Não foi possível consultar o status da assinatura agora.
        </p>
      ) : null}

      {(data?.payments.length ?? 0) > 0 ? (
        <section className="surface mt-5 p-5">
          <p className="text-sm font-semibold">Histórico de cobranças</p>
          <ul className="mt-3 space-y-2 text-sm">
            {data!.payments.map((payment) => (
              <li key={payment.id} className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">
                  {formatDay(payment.paidAt ?? payment.createdAt)}
                </span>
                <span>{brl(payment.amount)}</span>
                <Badge variant={payment.status === "approved" ? "default" : "secondary"}>
                  {payment.status === "approved" ? "Pago" : payment.status}
                </Badge>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tem certeza que deseja cancelar o PRO?</AlertDialogTitle>
            <AlertDialogDescription>
              O cancelamento é enviado ao Mercado Pago e novas cobranças deixam de ser feitas. Seu
              histórico é preservado e sua loja volta ao plano Básica.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Manter PRO</AlertDialogCancel>
            <AlertDialogAction onClick={() => cancelMutation.mutate()}>
              Cancelar assinatura
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}

function PlanCard({
  name,
  price,
  originalPrice,
  promoNote,
  features,
  active,
  footer,
}: {
  name: string;
  price: string;
  originalPrice?: string | null;
  promoNote?: string | null;
  features: string[];
  active: boolean;
  footer: React.ReactNode;
}) {
  return (
    <div className={`surface flex flex-col p-5 ${active ? "ring-2 ring-primary" : ""}`}>
      <div className="flex items-center justify-between">
        <p className="text-lg font-bold">{name}</p>
        {active ? <Badge>Plano atual</Badge> : null}
      </div>
      {originalPrice ? (
        <div className="mt-1">
          <p className="text-sm text-muted-foreground">
            De <span className="line-through">{originalPrice}</span>
          </p>
          <p className="text-2xl font-bold">Por {price}</p>
        </div>
      ) : (
        <p className="mt-1 text-2xl font-bold">{price}</p>
      )}
      {promoNote ? <p className="mt-2 text-sm leading-5 text-primary">{promoNote}</p> : null}
      <ul className="mt-4 flex-1 space-y-2 text-sm text-muted-foreground">
        {features.map((feature) => (
          <li key={feature} className="flex gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-primary" />
            {feature}
          </li>
        ))}
      </ul>
      {footer}
    </div>
  );
}
