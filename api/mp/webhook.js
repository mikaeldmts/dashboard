import crypto from "node:crypto";
import { dbQuery } from "../_lib/db.js";
import { fetchPreapproval, mapPreapprovalStatus, verifyWebhookSignature } from "../_lib/mp.js";
import { getSearchParams, methodNotAllowed, readJsonBody, sendError, sendJson } from "../_lib/http.js";

function resolveEventId(body, params) {
  const raw = body?.id || params.get("id") || "";
  if (raw) return String(raw).slice(0, 120);
  return crypto.randomUUID();
}

async function upsertSubscription(preapproval) {
  const userId = String(preapproval?.external_reference || "").trim();
  const preapprovalId = String(preapproval?.id || "").trim();
  if (!preapprovalId) return;

  const status = mapPreapprovalStatus(preapproval);
  const amount = Number(preapproval?.auto_recurring?.transaction_amount);
  const nextPayment = preapproval?.next_payment_date || null;
  const payerEmail = preapproval?.payer_email || null;

  let targetUser = userId;
  if (!targetUser) {
    const rows = await dbQuery(
      `SELECT user_id FROM mp_subscriptions WHERE preapproval_id = $1 LIMIT 1`,
      [preapprovalId]
    );
    targetUser = rows[0]?.user_id || "";
  }
  if (!targetUser) {
    console.warn("[mp-webhook] preapproval sem external_reference:", preapprovalId);
    return;
  }

  await dbQuery(
    `INSERT INTO mp_subscriptions
       (user_id, preapproval_id, status, amount, payer_email, next_payment_date, last_event, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now())
     ON CONFLICT (user_id) DO UPDATE
       SET preapproval_id = EXCLUDED.preapproval_id,
           status = EXCLUDED.status,
           amount = COALESCE(EXCLUDED.amount, mp_subscriptions.amount),
           payer_email = COALESCE(EXCLUDED.payer_email, mp_subscriptions.payer_email),
           next_payment_date = EXCLUDED.next_payment_date,
           last_event = EXCLUDED.last_event,
           updated_at = now()`,
    [
      targetUser,
      preapprovalId,
      status,
      Number.isFinite(amount) ? amount : null,
      payerEmail,
      nextPayment,
      "webhook"
    ]
  );
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return methodNotAllowed(res, ["POST"]);
  }

  const params = getSearchParams(req);
  let body = {};
  try {
    body = await readJsonBody(req);
  } catch {
    body = {};
  }

  const type = String(body?.type || body?.topic || params.get("type") || "").trim();
  const dataId = String(
    body?.data?.id || params.get("data.id") || params.get("id") || ""
  ).trim();

  try {
    const signature = verifyWebhookSignature({ headers: req.headers, dataId });
    if (!signature.ok) {
      console.warn("[mp-webhook] assinatura inválida:", signature.reason);
      return sendError(res, 401, "Assinatura do webhook inválida.");
    }

    const eventId = resolveEventId(body, params);
    const inserted = await dbQuery(
      `INSERT INTO mp_events (id, type) VALUES ($1, $2)
       ON CONFLICT (id) DO NOTHING RETURNING id`,
      [eventId, type || null]
    );
    // Evento repetido: já processado, responde 200 para o Mercado Pago parar de reenviar.
    if (!inserted.length) return sendJson(res, 200, { received: true, duplicate: true });

    if (dataId && /^(subscription_preapproval|preapproval)$/.test(type)) {
      const preapproval = await fetchPreapproval(dataId);
      if (preapproval) await upsertSubscription(preapproval);
    }

    return sendJson(res, 200, { received: true });
  } catch (error) {
    if (error.statusCode === 503) {
      return sendError(res, 503, error.message, { code: "MP_NOT_CONFIGURED" });
    }
    console.error("[mp-webhook] falha:", error?.message || error);
    // 500 faz o Mercado Pago reenviar a notificação mais tarde.
    return sendError(res, 500, "Falha ao processar o webhook.");
  }
}
