import assert from "node:assert/strict";
import test from "node:test";
import {
  canDeliverEveryItem,
  canOwnerEnableProductDelivery,
  canUseManualPremiumDelivery,
} from "./fashion-delivery.ts";

test("a configuração de entrega por produto cobre os segmentos pedidos e a Marmitaria existente", () => {
  for (const module of ["roupas", "roupas_esportivas", "roupas_treino", "marmitaria"]) {
    assert.equal(canOwnerEnableProductDelivery(module), true, module);
  }
  for (const module of ["calcados", "cafeteria", "joias", "informatica", null]) {
    assert.equal(canOwnerEnableProductDelivery(module), false, String(module));
  }
});

test("entrega no carrinho só é elegível quando todos os itens permitem entrega", () => {
  assert.equal(canDeliverEveryItem([]), false);
  assert.equal(canDeliverEveryItem([{ deliveryEnabled: true }]), true);
  assert.equal(canDeliverEveryItem([{ deliveryEnabled: true }, { deliveryEnabled: true }]), true);
  assert.equal(canDeliverEveryItem([{ deliveryEnabled: true }, { deliveryEnabled: false }]), false);
});

test("entrega manual exige acesso Premium e não substitui fluxos próprios de cada segmento", () => {
  assert.equal(canUseManualPremiumDelivery(true, "Bolos no Pote & Doces"), true);
  assert.equal(canUseManualPremiumDelivery(false, "Bolos no Pote & Doces"), false);
  assert.equal(canUseManualPremiumDelivery(true, "Roupas"), false);
  assert.equal(canUseManualPremiumDelivery(true, "Pizzaria"), false);
  assert.equal(canUseManualPremiumDelivery(true, "Marmitaria"), false);
});
