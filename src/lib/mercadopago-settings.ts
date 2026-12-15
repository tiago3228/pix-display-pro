export type MercadoPagoSetupStep = "access-token" | "webhook" | "review" | "complete";

export type StoreMercadoPagoSettings = {
  connected: boolean;
  enabled: boolean;
  setupComplete: boolean;
  hasAccessToken: boolean;
  hasWebhookSecret: boolean;
  method: "oauth" | "credentials";
  merchantNickname: string | null;
  eligible: boolean;
  platformReady: boolean;
  step: MercadoPagoSetupStep;
  webhookUrl: string;
};

export function mercadoPagoSetupStep(input: {
  hasAccessToken: boolean;
  hasWebhookSecret: boolean;
  setupComplete: boolean;
  method: "oauth" | "credentials";
}): MercadoPagoSetupStep {
  if (!input.hasAccessToken) return "access-token";
  if (input.method === "credentials" && !input.hasWebhookSecret) return "webhook";
  return input.setupComplete ? "complete" : "review";
}

export function canEnableStoreMercadoPago(input: {
  connected: boolean;
  setupComplete: boolean;
  eligible: boolean;
  platformReady: boolean;
}): boolean {
  return input.connected && input.setupComplete && input.eligible && input.platformReady;
}

export function assertMercadoPagoStoreOwner(ownerId: string | null, actorId: string): void {
  if (!ownerId || ownerId !== actorId) throw new Error("Loja não encontrada ou sem permissão.");
}

export function assertRealBrazilianMercadoPagoAccount(account: {
  isTestUser: boolean;
  siteId?: string;
}): void {
  if (account.isTestUser)
    throw new Error(
      "Esta chave pertence a uma conta de teste. Use a conta real do proprietário para configurar vendas.",
    );
  if (account.siteId !== "MLB")
    throw new Error("Use uma conta Mercado Pago do Brasil para receber em reais.");
}

export function mercadoPagoEnabledUpdate(enabled: boolean): { payments_enabled: boolean } {
  return { payments_enabled: enabled };
}
