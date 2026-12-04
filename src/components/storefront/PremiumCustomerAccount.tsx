import { useEffect, useState } from "react";
import { Loader2, LogOut, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { normalizePhone, stripEmoji } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Storefront } from "@/lib/storefront.functions";

type Store = NonNullable<Storefront>["store"];
type Order = { id: string; number: number; total: number; status: string; created_at: string };
type CustomerRpcClient = {
  rpc: (
    name: string,
    args: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message: string } | null }>;
};

const TERMS = `Ao acessar e utilizar este site, você concorda com os presentes Termos de Serviço.

A loja se reserva o direito de alterar produtos, preços, condições comerciais e conteúdos do site sem aviso prévio.

Todas as informações fornecidas pelos clientes são tratadas de forma segura e utilizadas para processamento de pedidos, atendimento e melhoria da experiência de compra.

Os produtos apresentados podem sofrer pequenas variações de cor, tonalidade ou acabamento em razão de iluminação, monitor utilizado pelo cliente ou lote de fabricação.

É proibida a reprodução, cópia ou utilização de qualquer conteúdo deste site sem autorização prévia da loja.

A utilização indevida da plataforma, tentativa de fraude ou violação de segurança poderá resultar no cancelamento de pedidos e bloqueio de acesso.

Para mais informações sobre envios, trocas, privacidade e reembolsos, consulte as políticas específicas disponíveis nesta loja.`;

function formatWhatsApp(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 13);
  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function statusLabel(value: string) {
  return (
    (
      {
        novo: "Novo",
        confirmado: "Confirmado",
        preparando: "Em preparação",
        enviado: "Enviado",
        concluido: "Concluído",
        cancelado: "Cancelado",
      } as Record<string, string>
    )[value] ?? value
  );
}

export function PremiumCustomerAccount({
  store,
  open,
  onOpenChange,
}: {
  store: Store;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [marketing, setMarketing] = useState(false);
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [legal, setLegal] = useState<"terms" | "privacy" | null>(null);
  const [privacy, setPrivacy] = useState("Carregando política de privacidade...");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    void supabase.auth.getSession().then(({ data }) => {
      const currentEmail = data.session?.user.email ?? null;
      setUserEmail(currentEmail);
      if (currentEmail) {
        setEmail(currentEmail);
        void (supabase as unknown as CustomerRpcClient)
          .rpc("claim_my_storefront_orders", { p_store_id: store.id })
          .then(() => loadOrders());
      }
    });
  }, [open, store.id]);

  useEffect(() => {
    if (legal !== "privacy") return;
    void fetch("/storefront-privacy-policy.md")
      .then((response) => (response.ok ? response.text() : Promise.reject(new Error("policy"))))
      .then(setPrivacy)
      .catch(() => setPrivacy("Não foi possível carregar a Política de Privacidade."));
  }, [legal]);

  async function loadOrders() {
    const { data, error: orderError } = await (supabase as unknown as CustomerRpcClient).rpc(
      "get_my_storefront_orders",
      {
        p_store_id: store.id,
      },
    );
    if (!orderError) setOrders((data ?? []) as unknown as Order[]);
  }

  async function sendCode() {
    setError("");
    if (!email.includes("@")) return setError("Informe um e-mail válido.");
    if (whatsapp.replace(/\D/g, "").length < 10)
      return setError("Informe o WhatsApp com DDD e número.");
    setBusy(true);
    const { error: authError } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
    });
    setBusy(false);
    if (authError) return setError(authError.message);
    setSent(true);
  }

  async function verifyCode() {
    setBusy(true);
    setError("");
    const { error: authError } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: "email",
    });
    if (authError) {
      setBusy(false);
      return setError("Código inválido ou expirado.");
    }
    const { data: sessionData } = await supabase.auth.getSession();
    const { error: customerError } = await (supabase as unknown as CustomerRpcClient).rpc(
      "upsert_storefront_customer",
      {
        p_store_id: store.id,
        p_name: name.trim(),
        p_whatsapp: normalizePhone(whatsapp),
        p_marketing_opt_in: marketing,
        p_terms_accepted: true,
        p_privacy_accepted: true,
      },
    );
    setBusy(false);
    if (customerError)
      return setError(
        customerError.message.includes("invalid_whatsapp")
          ? "Informe um WhatsApp válido com DDD."
          : "Não foi possível concluir seu cadastro.",
      );
    setUserEmail(sessionData.session?.user.email ?? email);
    await (supabase as unknown as CustomerRpcClient).rpc("claim_my_storefront_orders", {
      p_store_id: store.id,
    });
    await loadOrders();
  }

  async function signOut() {
    await supabase.auth.signOut();
    setUserEmail(null);
    setOrders([]);
    setSent(false);
    setCode("");
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="gap-2"
        onClick={() => onOpenChange(true)}
      >
        <UserRound className="size-4" />{" "}
        <span className="hidden sm:inline">{userEmail ? "Minha conta" : "Entrar"}</span>
      </Button>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90dvh] max-w-md overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{userEmail ? "Minha conta" : "Fazer login"}</DialogTitle>
          </DialogHeader>
          {userEmail ? (
            <div className="space-y-5">
              <div className="rounded-xl border bg-muted/30 p-4">
                <p className="font-medium">{userEmail}</p>
                <p className="text-sm text-muted-foreground">Seus pedidos nesta loja</p>
              </div>
              <div className="space-y-2">
                <h3 className="font-semibold">Acompanhar pedidos</h3>
                {orders.length ? (
                  orders.map((order) => (
                    <div
                      key={order.id}
                      className="flex items-center justify-between rounded-lg border p-3 text-sm"
                    >
                      <div>
                        <p className="font-medium">Pedido #{order.number}</p>
                        <p className="text-muted-foreground">
                          {new Date(order.created_at).toLocaleDateString("pt-BR")}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-medium">
                          R$ {Number(order.total).toFixed(2).replace(".", ",")}
                        </p>
                        <p className="text-xs text-muted-foreground">{statusLabel(order.status)}</p>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Nenhum pedido vinculado a esta conta ainda.
                  </p>
                )}
              </div>
              <Button variant="outline" className="w-full gap-2" onClick={() => void signOut()}>
                <LogOut className="size-4" /> Sair
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex justify-center">
                <div className="flex size-14 items-center justify-center overflow-hidden rounded-full border bg-muted">
                  <img src={store.logo ?? ""} alt="" className="size-full object-cover" />
                  {!store.logo ? <UserRound className="size-6 text-muted-foreground" /> : null}
                </div>
              </div>
              <p className="text-center text-sm text-muted-foreground">
                Insira seu e-mail para receber um código de verificação
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="customer-email">E-mail</Label>
                <Input
                  id="customer-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={sent}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="customer-name">Nome</Label>
                  <Input
                    id="customer-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="customer-whatsapp">WhatsApp com DDD</Label>
                  <Input
                    id="customer-whatsapp"
                    inputMode="tel"
                    placeholder="(31) 99999-9999"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(formatWhatsApp(e.target.value))}
                  />
                </div>
              </div>
              <label className="flex items-start gap-2 text-sm">
                <Checkbox
                  checked={marketing}
                  onCheckedChange={(checked) => setMarketing(checked === true)}
                />
                <span>Enviar novidades e ofertas para mim por e-mail e WhatsApp</span>
              </label>
              {sent ? (
                <div className="space-y-2">
                  <Label htmlFor="customer-code">Código de verificação</Label>
                  <Input
                    id="customer-code"
                    inputMode="numeric"
                    maxLength={8}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Digite o código recebido"
                  />
                </div>
              ) : null}
              {error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
              <Button
                className="w-full"
                disabled={busy}
                onClick={() => void (sent ? verifyCode() : sendCode())}
              >
                {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                {sent ? "Confirmar código" : "Enviar"}
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                Ao continuar, você concorda com os{" "}
                <button type="button" className="underline" onClick={() => setLegal("terms")}>
                  Termos de Serviço
                </button>{" "}
                e a{" "}
                <button type="button" className="underline" onClick={() => setLegal("privacy")}>
                  Política de Privacidade
                </button>
                .
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={legal !== null}
        onOpenChange={(value) => {
          if (!value) setLegal(null);
        }}
      >
        <DialogContent className="max-h-[85dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {legal === "terms"
                ? "Termos de Serviço"
                : `Política de Privacidade — ${stripEmoji(store.name)}`}
            </DialogTitle>
          </DialogHeader>
          <article className="whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
            {legal === "terms" ? TERMS : privacy}
          </article>
          {legal === "privacy" ? (
            <a
              className="text-sm underline"
              href="https://privacy.lovable.com/en"
              target="_blank"
              rel="noreferrer"
            >
              Política de privacidade do consumidor da LOVABLE
            </a>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
