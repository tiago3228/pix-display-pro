import { useCallback, useEffect, useState } from "react";
import { stripEmoji } from "./format.ts";
import {
  capCartQuantity,
  mergeCartQuantity,
  reconcileCartStockLimits,
} from "./cart-quantity.ts";

export type CartItem = {
  key: string;
  productId: string;
  name: string;
  description?: string | null;
  variantId?: string | null;
  variantLabel?: string | null;
  unitPrice: number;
  quantity: number;
  maxQuantity?: number | null;
  imageUrl?: string | null;
  deliveryEnabled?: boolean;
  couponEligible?: boolean;
  /** Pizza montada no cardápio da Pizzaria (o servidor recalcula o preço). */
  pizza?: { sizeId: string; flavorIds: string[]; addonIds: string[] } | null;
  /** Bebida ou item avulso da Pizzaria. */
  addonId?: string | null;
};

const storageKey = (slug: string) => `vitrini:cart:${slug}`;

function read(slug: string): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey(slug));
    return raw ? (JSON.parse(raw) as CartItem[]) : [];
  } catch {
    return [];
  }
}

export function useCart(slug: string) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setItems(read(slug));
    setHydrated(true);
  }, [slug]);

  const persist = useCallback(
    (next: CartItem[]) => {
      setItems(next);
      try {
        window.localStorage.setItem(storageKey(slug), JSON.stringify(next));
      } catch {
        /* storage may be unavailable */
      }
    },
    [slug],
  );

  const add = useCallback(
    (item: Omit<CartItem, "quantity">, quantity = 1) => {
      const current = read(slug);
      const existing = current.find((i) => i.key === item.key);
      const maxQuantity = item.maxQuantity ?? null;
      const nextQuantity = existing
        ? mergeCartQuantity(existing.quantity, quantity, maxQuantity)
        : capCartQuantity(quantity, maxQuantity);
      let next: CartItem[];
      if (nextQuantity <= 0) {
        persist(current.filter((i) => i.key !== item.key));
        return;
      }
      if (existing) {
        next = current.map((i) =>
          i.key === item.key
            ? { ...i, maxQuantity, quantity: nextQuantity }
            : i,
        );
      } else {
        next = [...current, { ...item, maxQuantity, quantity: nextQuantity }];
      }
      persist(next);
    },
    [persist, slug],
  );

  const setQuantity = useCallback(
    (key: string, quantity: number) => {
      const next = read(slug)
        .map((i) =>
          i.key === key
            ? { ...i, quantity: capCartQuantity(quantity, i.maxQuantity) }
            : i,
        )
        .filter((i) => i.quantity > 0);
      persist(next);
    },
    [persist, slug],
  );

  const syncStockLimits = useCallback(
    (stockLimits: ReadonlyMap<string, number | null>) => {
      const current = read(slug);
      const next = reconcileCartStockLimits(current, stockLimits);
      if (next.length !== current.length || next.some((item, index) => item !== current[index])) {
        persist(next);
      }
    },
    [persist, slug],
  );

  const remove = useCallback((key: string) => setQuantity(key, 0), [setQuantity]);
  const clear = useCallback(() => persist([]), [persist]);

  const total = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const count = items.reduce((sum, i) => sum + i.quantity, 0);

  return { items, add, setQuantity, syncStockLimits, remove, clear, total, count, hydrated };
}

export function buildOrderMessage(opts: {
  sellerName: string;
  items: CartItem[];
  total: number;
  paid: boolean;
  customerName?: string;
  note?: string;
  installments?: number;
  receiptUrl?: string | null;
  deliveryFee?: number;
  couponCode?: string | null;
  couponDiscount?: number;
  deliveryFeeToBeAgreed?: boolean;
  fulfillmentType?: "delivery" | "pickup";
  deliveryAddress?: {
    cep: string;
    address: string;
    number: string;
    complement?: string;
    neighborhood: string;
    city: string;
    state: string;
  } | null;
}) {
  const lines: string[] = [];
  lines.push(`Olá, ${stripEmoji(opts.sellerName || "tudo bem")}!`);
  lines.push("");
  lines.push("Gostaria de fazer este pedido:");
  lines.push("");
  for (const item of opts.items) {
    const variant = item.variantLabel ? ` (${stripEmoji(item.variantLabel)})` : "";
    const value = new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(item.unitPrice * item.quantity);
    lines.push(`- ${item.quantity}x ${stripEmoji(item.name)}${variant} — ${value}`);
    if (item.description) {
      lines.push(`  ${stripEmoji(item.description)}`);
    }
  }
  lines.push("");
  if (opts.couponCode && opts.couponDiscount && opts.couponDiscount > 0) {
    lines.push(
      `Cupom ${stripEmoji(opts.couponCode)}: -${new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
      }).format(opts.couponDiscount)}`,
    );
  }
  if (opts.deliveryAddress) {
    lines.push(
      opts.deliveryFeeToBeAgreed
        ? "Frete: a combinar com a loja (não incluído no total)."
        : `Frete: ${new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(opts.deliveryFee ?? 0)}`,
    );
  }
  lines.push(
    `Total: ${new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
      opts.total,
    )}`,
  );
  if (opts.customerName) {
    lines.push("");
    lines.push(`Meu nome: ${stripEmoji(opts.customerName)}`);
  }
  if (opts.note) {
    lines.push(`Observação: ${stripEmoji(opts.note)}`);
  }
  if (opts.deliveryAddress) {
    const a = opts.deliveryAddress;
    lines.push(
      stripEmoji(
        `Entrega: ${a.address}, ${a.number}${a.complement ? `, ${a.complement}` : ""} - ${a.neighborhood}, ${a.city}/${a.state} - CEP ${a.cep}`,
      ),
    );
  }
  if (opts.fulfillmentType === "pickup") {
    lines.push("Modalidade: retirada na loja.");
  }
  if (opts.receiptUrl) {
    lines.push("");
    lines.push(`Comprovante de pagamento: ${opts.receiptUrl}`);
  }
  lines.push("");
  const count = opts.installments ?? 1;
  if (count > 1) {
    const per = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
      Math.floor((opts.total / count) * 100) / 100,
    );
    lines.push(`Forma de pagamento: parcelado em ${count}x de ${per} via Pix, combinado com você.`);
  } else {
    lines.push(
      opts.paid ? "Já realizei o pagamento via Pix." : "Vou realizar o pagamento via Pix.",
    );
  }
  return lines.join("\n");
}
