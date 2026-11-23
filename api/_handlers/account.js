import { requireUser } from "../_lib/auth.js";
import { dbQuery } from "../_lib/db.js";
import { appOrigin, cancelPreapproval, fetchPreapproval, hasMpConfig, mapPreapprovalStatus } from "../_lib/mp.js";
import { getSearchParams, methodNotAllowed, noStore, publicCache, readJsonBody, sendError, sendJson } from "../_lib/http.js";
import { getSettings } from "../_lib/settings.js";
import {
  computeEntitlement,
  ensureUserRecord,
  generateObtrelloToken,
  hashToken,
  loadSubscription,
  serializeSubscription,
  serializeUser
} from "../_lib/users.js";

const ONLINE_WINDOW_SECONDS = 90;

async function publicStats(res) {
  const [usersRows, premiumRows, onlineRows, boardsRows] = await Promise.all([
    dbQuery(`SELECT COUNT(*)::int AS total FROM app_users`),
    dbQuery(
      `SELECT COUNT(*)::int AS total FROM mp_subscriptions
       WHERE status IN ('authorized', 'active', 'manual')
         AND (next_payment_date IS NULL OR next_payment_date > now())`
    ),
    dbQuery(
      `SELECT COUNT(*)::int AS online FROM presence_sessions
       WHERE last_seen > now() - ($1 || ' seconds')::interval`,
      [String(ONLINE_WINDOW_SECONDS)]
    ),
    dbQuery(`SELECT COUNT(*)::int AS total FROM obtrello_boards`)
  ]);

  publicCache(res, 15);
  return sendJson(res, 200, {
    users: usersRows[0]?.total || 0,
    subscribers: premiumRows[0]?.total || 0,
    online: onlineRows[0]?.online || 0,
    obtrelloBoards: boardsRows[0]?.total || 0
  });
}

async function getMe(auth, res) {
  const row = await ensureUserRecord({
    uid: auth.uid,
    email: auth.email,
    displayName: auth.name || ""
  });
  let sub = await loadSubscription(row.id);

  // Depois do checkout o Mercado Pago pode demorar a notificar: confirma na API
  // oficial para liberar o acesso assim que o usuário volta ao site.
  if (sub?.preapproval_id && sub.status === "pending" && hasMpConfig()) {
    try {
      const preapproval = await fetchPreapproval(sub.preapproval_id);
      if (preapproval) {
        await dbQuery(
          `UPDATE mp_subscriptions
           SET status = $2, next_payment_date = $3, updated_at = now(), last_event = 'account.sync'
           WHERE user_id = $1`,
          [row.id, mapPreapprovalStatus(preapproval), preapproval.next_payment_date || null]
        );
        sub = await loadSubscription(row.id);
      }
    } catch (error) {
      console.warn("[account] não foi possível sincronizar preapproval pendente:", error?.message);
    }
  }

  const settings = await getSettings();
  const entitlement = computeEntitlement(row, sub);

  noStore(res);
  return sendJson(res, 200, {
    user: serializeUser(row),
    entitlement,
    subscription: serializeSubscription(sub),
    settings: {
      priceCents: settings.priceCents,
      currency: settings.currency,
      trialEnabled: settings.trialEnabled,
      trialDays: settings.trialDays,
      planName: settings.planName
    },
    isAdmin: auth.isAdmin,
    paymentsConfigured: hasMpConfig()
  });
}

async function rotateToken(auth, req, res) {
  await ensureUserRecord({ uid: auth.uid, email: auth.email, displayName: auth.name || "" });
  const token = generateObtrelloToken();
  await dbQuery(
    `UPDATE app_users SET obtrello_token_hash = $2, obtrello_token_at = now() WHERE id = $1`,
    [auth.uid, hashToken(token)]
  );
  noStore(res);
  return sendJson(res, 200, {
    token,
    url: `${appOrigin(req)}/?obtrello=${token}`,
    createdAt: new Date().toISOString()
  });
}

async function revokeToken(auth, res) {
  await ensureUserRecord({ uid: auth.uid, email: auth.email });
  await dbQuery(
    `UPDATE app_users SET obtrello_token_hash = NULL, obtrello_token_at = NULL WHERE id = $1`,
    [auth.uid]
  );
  noStore(res);
  return sendJson(res, 200, { success: true });
}

async function updateProfile(auth, req, res) {
  const body = await readJsonBody(req);
  const displayName = String(body?.displayName ?? "").trim().slice(0, 80);
  if (!displayName) return sendError(res, 400, "Informe um nome para exibição.");

  await dbQuery(
    `INSERT INTO app_users (id, email, display_name)
     VALUES ($1, $2, $3)
     ON CONFLICT (id) DO UPDATE SET display_name = EXCLUDED.display_name`,
    [auth.uid, String(auth.email || `${auth.uid}@firebase.local`), displayName]
  );
  noStore(res);
  return sendJson(res, 200, { success: true, displayName });
}

async function cancelSubscription(auth, res) {
  await ensureUserRecord({ uid: auth.uid, email: auth.email });
  const sub = await loadSubscription(auth.uid);
  if (!sub || !sub.preapproval_id || !["authorized", "active", "paused", "pending"].includes(sub.status)) {
    return sendError(res, 400, "Não há assinatura ativa do Mercado Pago para cancelar.");
  }

  try {
    await cancelPreapproval(sub.preapproval_id);
  } catch (error) {
    console.error("[account] falha ao cancelar preapproval:", error?.message || error);
    return sendError(
      res,
      502,
      "O Mercado Pago não confirmou o cancelamento agora. Tente novamente em instantes."
    );
  }

  await dbQuery(
    `UPDATE mp_subscriptions
     SET status = 'cancelled', last_event = 'user.cancel', updated_at = now()
     WHERE user_id = $1`,
    [auth.uid]
  );

  noStore(res);
  return sendJson(res, 200, { success: true });
}

export default async function handler(req, res) {
  const params = getSearchParams(req);
  const action = String(params.get("action") || "me").trim();

  try {
    if (req.method === "GET" && action === "stats") {
      return await publicStats(res);
    }

    const auth = await requireUser(req, res);
    if (!auth) return res;

    if (req.method === "GET" && action === "me") {
      return await getMe(auth, res);
    }

    if (req.method === "POST" && action === "token") {
      return await rotateToken(auth, req, res);
    }

    if (req.method === "POST" && action === "revoke") {
      return await revokeToken(auth, res);
    }

    if (req.method === "POST" && action === "profile") {
      return await updateProfile(auth, req, res);
    }

    if (req.method === "POST" && action === "cancel") {
      return await cancelSubscription(auth, res);
    }

    if (!["GET", "POST"].includes(req.method)) {
      return methodNotAllowed(res, ["GET", "POST"]);
    }

    return sendError(res, 400, "Ação inválida. Use me, stats, token, revoke, profile ou cancel.");
  } catch (error) {
    const status = error.statusCode || 500;
    if (status === 503) {
      return sendError(res, 503, error.message, { code: error.code || "DB_NOT_CONFIGURED" });
    }
    console.error("[account] falha:", error);
    return sendError(res, 500, "Não foi possível concluir a operação da conta agora.");
  }
}
