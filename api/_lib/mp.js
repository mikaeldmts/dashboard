import crypto from "node:crypto";

const MP_API_BASE = "https://api.mercadopago.com";

export function hasMpConfig() {
  return Boolean(String(process.env.MERCADOPAGO_ACCESS_TOKEN || "").trim());
}

function accessToken() {
  return String(process.env.MERCADOPAGO_ACCESS_TOKEN || "").trim();
}

export class MpError extends Error {
  constructor(message, statusCode = 502, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

export async function mpFetch(path, { method = "GET", body } = {}) {
  const token = accessToken();
  if (!token) {
    throw new MpError(
      "Mercado Pago não configurado. Defina MERCADOPAGO_ACCESS_TOKEN nas variáveis de ambiente.",
      503
    );
  }

  const response = await fetch(`${MP_API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: body ? JSON.stringify(body) : undefined
  });

  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = { raw: text };
  }

  if (!response.ok) {
    const message =
      payload?.message ||
      payload?.error ||
      `Mercado Pago respondeu ${response.status} ao processar a assinatura.`;
    throw new MpError(message, response.status === 401 ? 502 : 502, {
      status: response.status,
      payload
    });
  }

  return payload;
}

/** Cria uma assinatura (preapproval) mensal para o usuário. */
export async function createPreapproval({ userId, email, reason, amount, currency, backUrl }) {
  return mpFetch("/preapproval", {
    method: "POST",
    body: {
      reason,
      external_reference: userId,
      payer_email: email,
      back_url: backUrl,
      status: "pending",
      auto_recurring: {
        frequency: 1,
        frequency_type: "months",
        transaction_amount: amount,
        currency_id: currency || "BRL"
      }
    }
  });
}

export async function fetchPreapproval(preapprovalId) {
  if (!preapprovalId) return null;
  return mpFetch(`/preapproval/${encodeURIComponent(preapprovalId)}`);
}

export async function cancelPreapproval(preapprovalId) {
  if (!preapprovalId) return null;
  return mpFetch(`/preapproval/${encodeURIComponent(preapprovalId)}`, {
    method: "PUT",
    body: { status: "cancelled" }
  });
}

export function appOrigin(req) {
  const configured = String(process.env.APP_URL || process.env.SITE_URL || "").trim();
  if (configured) return configured.replace(/\/$/, "");

  const forwardedProto = String(req?.headers?.["x-forwarded-proto"] || "").split(",")[0].trim();
  const proto = forwardedProto || "https";
  const host = String(
    req?.headers?.["x-forwarded-host"] || req?.headers?.host || "datazeromi.vercel.app"
  )
    .split(",")[0]
    .trim();
  return `${proto}://${host}`;
}

/**
 * Valida o header x-signature do Mercado Pago.
 * Se os headers não vierem (ex.: simulação manual do painel), retorna "unsigned":
 * os dados da assinatura são sempre reconfirmados na API oficial antes de gravar.
 */
export function verifyWebhookSignature({ headers, dataId }) {
  const secret = String(process.env.MERCADOPAGO_WEBHOOK_SECRET || "").trim();
  if (!secret) return { ok: true, reason: "no-secret" };

  const signature = String(headers?.["x-signature"] || "").trim();
  const requestId = String(headers?.["x-request-id"] || "").trim();

  if (!signature || !requestId) return { ok: true, reason: "unsigned" };

  let ts = "";
  let v1 = "";
  for (const part of signature.split(",")) {
    const [key, value] = part.split("=");
    if (key === "ts") ts = (value || "").trim();
    if (key === "v1") v1 = (value || "").trim();
  }
  if (!ts || !v1) return { ok: false, reason: "malformed" };

  let normalizedId = String(dataId || "");
  if (/[a-zA-Z]/.test(normalizedId)) normalizedId = normalizedId.toLowerCase();

  const manifest = `id:${normalizedId};request-id:${requestId};ts:${ts};`;
  const expected = crypto.createHmac("sha256", secret).update(manifest).digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(v1, "utf8");
  if (a.length !== b.length) return { ok: false, reason: "mismatch" };
  return { ok: crypto.timingSafeEqual(a, b), reason: "checked" };
}

export function mapPreapprovalStatus(preapproval) {
  const status = String(preapproval?.status || "").toLowerCase();
  if (status === "authorized") return "authorized";
  if (status === "paused") return "paused";
  if (status === "cancelled" || status === "canceled") return "cancelled";
  if (status === "pending") return "pending";
  return status || "unknown";
}
