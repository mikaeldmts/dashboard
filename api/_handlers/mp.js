import { requireUser } from "../_lib/auth.js";
import { dbQuery, toIso } from "../_lib/db.js";
import {
  appOrigin,
  createPreapproval,
  hasMpConfig,
  mapPreapprovalStatus
} from "../_lib/mp.js";
import { getSearchParams, methodNotAllowed, noStore, readJsonBody, sendError, sendJson } from "../_lib/http.js";
import { getSettings } from "../_lib/settings.js";
import {
  computeEntitlement,
  ensureUserRecord,
  loadSubscription,
  serializeSubscription
} from "../_lib/users.js";

async function getConfig(res) {
  const settings = await getSettings();
  noStore(res);
  return sendJson(res, 200, {
    priceCents: settings.priceCents,
    price: settings.price,
    currency: settings.currency,
    trialEnabled: settings.trialEnabled,
    trialDays: settings.trialDays,
    planName: settings.planName,
    paymentsConfigured: hasMpConfig()
  });
}

async function subscribe(auth, req, res) {
  const settings = await getSettings();

  if (!hasMpConfig()) {
    return sendError(
      res,
      503,
      "Pagamentos ainda não configurados. O administrador precisa definir MERCADOPAGO_ACCESS_TOKEN."
    );
  }

  const user = await ensureUserRecord({
    uid: auth.uid,
    email: auth.email,
    displayName: auth.name || ""
  });

  if (user.suspended) {
    return sendError(res, 403, "Sua conta está suspensa. Fale com o suporte.");
  }

  const existing = await loadSubscription(user.id);
  const entitlement = computeEntitlement(user, existing);
  if (existing?.preapproval_id && existing.status === "pending") {
    return sendError(res, 409, "Você já tem uma assinatura aguardando confirmação do Mercado Pago.", {
      code: "PENDING_SUBSCRIPTION"
    });
  }
  if (entitlement.source === "manual") {
    return sendError(res, 409, "Seu acesso já foi liberado manualmente pelo administrador.");
  }
  if (entitlement.source === "subscription") {
    return sendError(res, 409, "Sua assinatura já está ativa.", { code: "ALREADY_ACTIVE" });
  }

  const origin = appOrigin(req);
  const email = user.email || auth.email;
  if (!email) return sendError(res, 400, "Sua conta precisa ter um e-mail válido.");

  let preapproval;
  try {
    preapproval = await createPreapproval({
      userId: user.id,
      email,
      reason: `${settings.planName} · mensal`,
      amount: settings.price,
      currency: settings.currency,
      backUrl: `${origin}/?view=account&checkout=return`
    });
  } catch (error) {
    console.error("[mp] falha ao criar preapproval:", error?.details || error?.message || error);
    return sendError(res, error.statusCode || 502, error.message || "Mercado Pago indisponível agora.");
  }

  const initPoint = preapproval?.init_point || preapproval?.sandbox_init_point || null;
  if (!initPoint) return sendError(res, 502, "O Mercado Pago não retornou o link de pagamento.");

  await dbQuery(
    `INSERT INTO mp_subscriptions (user_id, preapproval_id, status, amount, payer_email, last_event, updated_at)
     VALUES ($1, $2, $3, $4, $5, 'checkout.created', now())
     ON CONFLICT (user_id) DO UPDATE
       SET preapproval_id = EXCLUDED.preapproval_id,
           status = EXCLUDED.status,
           amount = EXCLUDED.amount,
           payer_email = EXCLUDED.payer_email,
           next_payment_date = NULL,
           last_event = EXCLUDED.last_event,
           updated_at = now()`,
    [
      user.id,
      preapproval.id,
      mapPreapprovalStatus(preapproval) || "pending",
      settings.price,
      email
    ]
  );

  noStore(res);
  return sendJson(res, 201, {
    initPoint,
    preapprovalId: preapproval.id,
    price: settings.price,
    currency: settings.currency,
    createdAt: toIso(new Date())
  });
}

export default async function handler(req, res) {
  const params = getSearchParams(req);
  const action = String(params.get("action") || "config").trim();

  try {
    if (req.method === "GET" && action === "config") {
      return await getConfig(res);
    }

    if (req.method === "GET" && action === "status") {
      const auth = await requireUser(req, res);
      if (!auth) return res;
      const row = await ensureUserRecord({ uid: auth.uid, email: auth.email });
      const sub = await loadSubscription(row.id);
      noStore(res);
      return sendJson(res, 200, {
        entitlement: computeEntitlement(row, sub),
        subscription: serializeSubscription(sub)
      });
    }

    if (req.method === "POST" && action === "subscribe") {
      const auth = await requireUser(req, res);
      if (!auth) return res;
      return await subscribe(auth, req, res);
    }

    // Aceita um POST vazio como "iniciar assinatura" (retrocompatível).
    if (req.method === "POST" && action === "config") {
      const auth = await requireUser(req, res);
      if (!auth) return res;
      return await subscribe(auth, req, res);
    }

    if (!["GET", "POST"].includes(req.method)) {
      return methodNotAllowed(res, ["GET", "POST"]);
    }

    return sendError(res, 400, "Ação inválida. Use config, subscribe ou status.");
  } catch (error) {
    const status = error.statusCode || 500;
    if (status === 503) {
      return sendError(res, 503, error.message, { code: error.code || "DB_NOT_CONFIGURED" });
    }
    console.error("[mp] falha:", error);
    return sendError(res, 500, "Não foi possível processar a assinatura agora.");
  }
}
