import { apiRequest, currentToken } from "./authClient.js";

export const PLAN_FALLBACK = {
  priceCents: 999,
  price: 9.99,
  currency: "BRL",
  trialEnabled: true,
  trialDays: 1,
  planName: "Datazeromi Premium"
};

export function formatPrice(priceCents, currency = "BRL") {
  const value = (Number(priceCents) || 0) / 100;
  try {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(value);
  } catch {
    return `R$ ${value.toFixed(2).replace(".", ",")}`;
  }
}

export async function fetchPlanConfig() {
  try {
    const token = await currentToken();
    const data = await apiRequest("/api/mp?action=config", { token });
    return { ...PLAN_FALLBACK, ...data };
  } catch {
    return PLAN_FALLBACK;
  }
}

/** Cria a assinatura no Mercado Pago e envia o usuário ao checkout. */
export async function startCheckout() {
  const token = await currentToken();
  if (!token) {
    const error = new Error("Entre na sua conta para assinar.");
    error.code = "NOT_SIGNED_IN";
    throw error;
  }
  const data = await apiRequest("/api/mp?action=subscribe", { method: "POST", token });
  if (!data?.initPoint) throw new Error("O Mercado Pago não retornou o link de pagamento.");
  window.location.assign(data.initPoint);
  return data;
}
