import { useMemo, useState, type FormEvent } from "react";
import { ChevronDown, ChevronUp, ReceiptText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatCard } from "@/components/AppShell";
import { Textarea } from "@/components/ui/textarea";
import { brl } from "@/lib/format";
import {
  normalizeExpenseAmounts,
  parseBrazilianMoney,
  todayInSaoPaulo,
  type ExpenseAmountMode,
} from "@/lib/store-expenses";

export type StoreExpense = {
  id: string;
  item_name: string | null;
  quantity: number;
  color: string | null;
  size: string | null;
  unit_amount: number;
  total_amount: number;
  purchased_at: string;
  note: string | null;
};

export type StoreExpenseFormInput = {
  itemName: string;
  quantity: number;
  color: string;
  size: string;
  unitAmount: number;
  totalAmount: number;
  purchasedAt: string;
  note: string;
};

function formatExpenseDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(value));
}

export function StoreExpensesPanel({
  expenses,
  totalAmount,
  saving,
  onSubmit,
}: {
  expenses: StoreExpense[];
  totalAmount: number;
  saving: boolean;
  onSubmit: (input: StoreExpenseFormInput) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [itemName, setItemName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [color, setColor] = useState("");
  const [size, setSize] = useState("");
  const [amountMode, setAmountMode] = useState<ExpenseAmountMode>("unit");
  const [amount, setAmount] = useState("");
  const [purchasedAt, setPurchasedAt] = useState(todayInSaoPaulo());
  const [note, setNote] = useState("");

  const amountPreview = useMemo(() => {
    const parsedAmount = parseBrazilianMoney(amount);
    if (parsedAmount == null) return null;
    const parsedQuantity = quantity.trim() === "" ? 1 : Number(quantity);
    try {
      return normalizeExpenseAmounts({
        quantity: parsedQuantity,
        unitAmount: amountMode === "unit" ? parsedAmount : null,
        totalAmount: amountMode === "total" ? parsedAmount : null,
      });
    } catch {
      return null;
    }
  }, [amount, amountMode, quantity]);

  function switchAmountMode(nextMode: ExpenseAmountMode) {
    if (nextMode === amountMode) return;
    if (amountPreview) {
      const converted = nextMode === "total" ? amountPreview.totalAmount : amountPreview.unitAmount;
      setAmount(converted.toFixed(2).replace(".", ","));
    }
    setAmountMode(nextMode);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!amountPreview) return;
    try {
      await onSubmit({
        itemName: itemName.trim(),
        quantity: amountPreview.quantity,
        color: color.trim(),
        size: size.trim(),
        unitAmount: amountPreview.unitAmount,
        totalAmount: amountPreview.totalAmount,
        purchasedAt: purchasedAt || todayInSaoPaulo(),
        note: note.trim(),
      });
      setItemName("");
      setQuantity("");
      setColor("");
      setSize("");
      setAmount("");
      setPurchasedAt(todayInSaoPaulo());
      setNote("");
      setAmountMode("unit");
      setOpen(false);
    } catch {
      // A mutation exibe a mensagem de erro; preservar os valores permite tentar novamente.
    }
  }

  return (
    <section className="surface mt-5 space-y-4 p-4" aria-labelledby="store-expenses-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="store-expenses-title" className="text-base font-semibold">
            Gastos e compras
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Registre custos de aquisição sem misturá-los às vendas e receitas.
          </p>
        </div>
        <Badge variant="secondary">Separado das vendas</Badge>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <StatCard label="Total de gastos no período" value={brl(totalAmount)} />
        <StatCard label="Compras registradas" value={String(expenses.length)} />
      </div>

      <div className="rounded-xl border border-border p-4">
        <button
          type="button"
          className="flex w-full items-center justify-between gap-3 text-left"
          aria-expanded={open}
          aria-controls="store-expense-form"
          onClick={() => setOpen((current) => !current)}
        >
          <span>
            <span className="block text-sm font-semibold">Cadastrar gasto</span>
            <span className="mt-1 block text-xs text-muted-foreground">
              Nome, quantidade, cor, tamanho e observação são opcionais; informe pelo menos um
              valor.
            </span>
          </span>
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground">
            {open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </span>
        </button>

        {open ? (
          <form
            id="store-expense-form"
            className="mt-4 space-y-4 border-t border-border pt-4"
            onSubmit={submit}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="expense-item-name">Peça ou produto (opcional)</Label>
                <Input
                  id="expense-item-name"
                  maxLength={160}
                  value={itemName}
                  onChange={(event) => setItemName(event.target.value)}
                  placeholder="Ex.: camiseta básica"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="expense-quantity">Quantidade (opcional)</Label>
                <Input
                  id="expense-quantity"
                  type="number"
                  min={1}
                  max={10000}
                  step={1}
                  inputMode="numeric"
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  placeholder="1"
                />
                <p className="text-xs text-muted-foreground">Em branco, consideramos 1 peça.</p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="expense-color">Cor (opcional)</Label>
                <Input
                  id="expense-color"
                  maxLength={100}
                  value={color}
                  onChange={(event) => setColor(event.target.value)}
                  placeholder="Ex.: preta, azul e branca"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="expense-size">Tamanho (opcional)</Label>
                <Input
                  id="expense-size"
                  maxLength={100}
                  value={size}
                  onChange={(event) => setSize(event.target.value)}
                  placeholder="Ex.: P, M e G"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Como informar o valor?</Label>
              <div
                className="grid grid-cols-2 gap-2"
                role="group"
                aria-label="Forma de informar o valor"
              >
                <Button
                  type="button"
                  variant={amountMode === "unit" ? "default" : "outline"}
                  aria-pressed={amountMode === "unit"}
                  onClick={() => switchAmountMode("unit")}
                >
                  Valor por peça
                </Button>
                <Button
                  type="button"
                  variant={amountMode === "total" ? "default" : "outline"}
                  aria-pressed={amountMode === "total"}
                  onClick={() => switchAmountMode("total")}
                >
                  Valor total
                </Button>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="expense-amount">
                  {amountMode === "unit" ? "Valor por peça (R$)" : "Valor total pago (R$)"} *
                </Label>
                <Input
                  id="expense-amount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="0,00"
                  required
                  aria-describedby="expense-calculation-help"
                />
                <p
                  id="expense-calculation-help"
                  className="text-xs text-muted-foreground"
                  aria-live="polite"
                >
                  {amountPreview
                    ? amountMode === "unit"
                      ? `${brl(amountPreview.unitAmount)} por peça × ${amountPreview.quantity} = ${brl(amountPreview.totalAmount)} no total.`
                      : `${brl(amountPreview.totalAmount)} no total ÷ ${amountPreview.quantity} = ${brl(amountPreview.unitAmount)} por peça.`
                    : "Informe o valor por peça ou o total da compra. O valor derivado será calculado automaticamente."}
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="expense-purchased-at">Data da compra (opcional)</Label>
                <Input
                  id="expense-purchased-at"
                  type="date"
                  value={purchasedAt}
                  onChange={(event) => setPurchasedAt(event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="expense-note">Observação (opcional)</Label>
                <Textarea
                  id="expense-note"
                  rows={2}
                  maxLength={1000}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Anote detalhes que ajudem no controle da compra."
                />
              </div>
            </div>

            <Button
              className="h-11 w-full sm:w-auto"
              type="submit"
              disabled={saving || !amountPreview}
            >
              {saving ? "Registrando gasto..." : "Registrar gasto"}
            </Button>
          </form>
        ) : null}
      </div>

      <div className="divide-y divide-border">
        {expenses.length === 0 ? (
          <div className="py-8 text-center">
            <ReceiptText className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
            <p className="mt-2 text-sm text-muted-foreground">
              Nenhum gasto registrado neste período.
            </p>
          </div>
        ) : null}
        {expenses.map((expense) => {
          const details = [
            `${expense.quantity} ${expense.quantity === 1 ? "peça" : "peças"}`,
            expense.color ? `Cor: ${expense.color}` : null,
            expense.size ? `Tamanho: ${expense.size}` : null,
          ]
            .filter(Boolean)
            .join(" · ");
          return (
            <article
              key={expense.id}
              className="flex flex-wrap items-start justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {expense.item_name || "Gasto sem descrição"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {details} · {formatExpenseDate(expense.purchased_at)}
                </p>
                {expense.note ? (
                  <p className="mt-1 break-words text-xs text-muted-foreground">{expense.note}</p>
                ) : null}
                <p className="mt-1 text-xs text-muted-foreground">
                  Valor médio por peça: {brl(expense.unit_amount)}
                </p>
              </div>
              <span className="shrink-0 text-sm font-semibold">{brl(expense.total_amount)}</span>
            </article>
          );
        })}
      </div>
    </section>
  );
}
