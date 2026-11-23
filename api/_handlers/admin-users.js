import { requireAdmin } from "../_lib/auth.js";
import { dbQuery, toIso } from "../_lib/db.js";
import {
  cleanText,
  getSearchParams,
  methodNotAllowed,
  noStore,
  readJsonBody,
  sendError,
  sendJson
} from "../_lib/http.js";
import { getSettings, updateSettings } from "../_lib/settings.js";
import { computeEntitlement } from "../_lib/users.js";

const ONLINE_WINDOW_SECONDS = 90;

function mapUser(row) {
  const subscription = row.preapproval_id
    ? {
        status: row.status,
        amount: row.amount === null || row.amount === undefined ? null : Number(row.amount),
        nextPaymentDate: toIso(row.next_payment_date)
      }
    : null;

  const entitlement = computeEntitlement(
    {
      role: row.role,
      suspended: row.suspended,
      trial_ends_at: row.trial_ends_at
    },
    subscription
      ? { status: row.status, next_payment_date: row.next_payment_date }
      : null
  );

  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name || "",
    role: row.role,
    suspended: Boolean(row.suspended),
    trialEndsAt: toIso(row.trial_ends_at),
    createdAt: toIso(row.created_at),
    lastSeenAt: toIso(row.last_seen_at),
    hasObtrelloToken: Boolean(row.obtrello_token_hash),
    subscription,
    entitlement
  };
}

async function loadOverview(res, query) {
  const search = cleanText(query, 80).replace(/[%_]/g, "");
  const values = [];
  let where = "";
  if (search) {
    values.push(`%${search}%`);
    where = `WHERE u.email ILIKE $1 OR u.display_name ILIKE $1`;
  }

  const [users, settings, counts, onlineRows, obtrelloRows] = await Promise.all([
    dbQuery(
      `SELECT u.*, s.preapproval_id, s.status, s.amount, s.next_payment_date
       FROM app_users u
       LEFT JOIN mp_subscriptions s ON s.user_id = u.id
       ${where}
       ORDER BY u.created_at DESC
       LIMIT 200`,
      values
    ),
    getSettings(),
    dbQuery(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE suspended = true)::int AS suspended,
         COUNT(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS novos_7d,
         COUNT(*) FILTER (WHERE trial_ends_at > now())::int AS trial
       FROM app_users`
    ),
    dbQuery(
      `SELECT COUNT(*)::int AS online FROM presence_sessions
       WHERE last_seen > now() - ($1 || ' seconds')::interval`,
      [String(ONLINE_WINDOW_SECONDS)]
    ),
    dbQuery(
      `SELECT (SELECT COUNT(*)::int FROM obtrello_boards) AS boards,
              (SELECT COUNT(*)::int FROM obtrello_cards) AS cards`
    )
  ]);

  const mapped = users.map(mapUser);
  const premium = mapped.filter((user) => user.entitlement.active && user.role !== "admin");
  const mrrCents = premium.reduce(
    (sum, user) =>
      sum + (user.subscription && user.subscription.amount ? Math.round(user.subscription.amount * 100) : 0),
    0
  );

  noStore(res);
  return sendJson(res, 200, {
    users: mapped,
    settings,
    metrics: {
      totalUsers: counts[0]?.total || 0,
      newUsers7d: counts[0]?.novos_7d || 0,
      trials: counts[0]?.trial || 0,
      suspended: counts[0]?.suspended || 0,
      premium: premium.length,
      mrrCents,
      online: onlineRows[0]?.online || 0,
      obtrelloBoards: obtrelloRows[0]?.boards || 0,
      obtrelloCards: obtrelloRows[0]?.cards || 0
    }
  });
}

async function updateUser(req, res) {
  const body = await readJsonBody(req);
  const userId = cleanText(body?.userId, 120);
  const action = cleanText(body?.action, 40);

  if (!userId || !action) return sendError(res, 400, "Informe o usuário e a ação.");

  const rows = await dbQuery(`SELECT * FROM app_users WHERE id = $1 LIMIT 1`, [userId]);
  const user = rows[0];
  if (!user) return sendError(res, 404, "Usuário não encontrado.");

  const settings = await getSettings();

  if (action === "suspend") {
    await dbQuery(`UPDATE app_users SET suspended = true WHERE id = $1`, [userId]);
    return sendJson(res, 200, { success: true });
  }

  if (action === "unsuspend") {
    await dbQuery(`UPDATE app_users SET suspended = false WHERE id = $1`, [userId]);
    return sendJson(res, 200, { success: true });
  }

  if (action === "grant") {
    const days = Math.min(3650, Math.max(1, Number.parseInt(String(body?.days ?? 30), 10) || 30));
    await dbQuery(
      `INSERT INTO mp_subscriptions
         (user_id, status, amount, next_payment_date, last_event, updated_at)
       VALUES ($1, 'manual', $2, now() + ($3 || ' days')::interval, 'admin.grant', now())
       ON CONFLICT (user_id) DO UPDATE
         SET status = 'manual',
             amount = EXCLUDED.amount,
             next_payment_date = EXCLUDED.next_payment_date,
             preapproval_id = NULL,
             last_event = 'admin.grant',
             updated_at = now()`,
      [userId, settings.price, String(days)]
    );
    return sendJson(res, 200, { success: true, days });
  }

  if (action === "revoke") {
    await dbQuery(
      `UPDATE mp_subscriptions
       SET status = 'revoked', next_payment_date = now(), last_event = 'admin.revoke', updated_at = now()
       WHERE user_id = $1`,
      [userId]
    );
    return sendJson(res, 200, { success: true });
  }

  if (action === "trial") {
    const days = Math.min(365, Math.max(0, Number.parseInt(String(body?.days ?? settings.trialDays), 10) || 0));
    if (days === 0) {
      await dbQuery(`UPDATE app_users SET trial_ends_at = NULL WHERE id = $1`, [userId]);
    } else {
      await dbQuery(
        `UPDATE app_users SET trial_ends_at = now() + ($2 || ' days')::interval WHERE id = $1`,
        [userId, String(days)]
      );
    }
    return sendJson(res, 200, { success: true, days });
  }

  if (action === "revoke-link") {
    await dbQuery(
      `UPDATE app_users SET obtrello_token_hash = NULL, obtrello_token_at = NULL WHERE id = $1`,
      [userId]
    );
    return sendJson(res, 200, { success: true });
  }

  return sendError(res, 400, "Ação inválida. Use suspend, unsuspend, grant, revoke, trial ou revoke-link.");
}

async function saveSettings(req, res) {
  const body = await readJsonBody(req);
  const patch = {};

  if (body?.priceCents !== undefined) {
    const cents = Number.parseInt(String(body.priceCents), 10);
    if (!Number.isFinite(cents) || cents < 100 || cents > 100000) {
      return sendError(res, 400, "Preço inválido. Use entre R$ 1,00 e R$ 1.000,00.");
    }
    patch.price_cents = String(cents);
  }

  if (body?.trialEnabled !== undefined) {
    patch.trial_enabled = body.trialEnabled ? "1" : "0";
  }

  if (body?.trialDays !== undefined) {
    const days = Number.parseInt(String(body.trialDays), 10);
    if (!Number.isFinite(days) || days < 0 || days > 365) {
      return sendError(res, 400, "Dias de teste inválidos. Use entre 0 e 365.");
    }
    patch.trial_days = String(days);
  }

  if (!Object.keys(patch).length) return sendError(res, 400, "Nada para atualizar.");

  const settings = await updateSettings(patch);
  noStore(res);
  return sendJson(res, 200, { settings });
}

export default async function handler(req, res) {
  const admin = await requireAdmin(req, res);
  if (!admin) return res;

  const params = getSearchParams(req);
  const resource = params.get("resource") || "overview";

  try {
    if (req.method === "GET" && resource === "overview") {
      return await loadOverview(res, params.get("q"));
    }

    if (req.method === "POST" && resource === "user") {
      return await updateUser(req, res);
    }

    if (req.method === "POST" && resource === "settings") {
      return await saveSettings(req, res);
    }

    if (!["GET", "POST"].includes(req.method)) {
      return methodNotAllowed(res, ["GET", "POST"]);
    }

    return sendError(res, 400, "Recurso inválido. Use overview, user ou settings.");
  } catch (error) {
    const status = error.statusCode || 500;
    if (status === 503) {
      return sendError(res, 503, error.message, { code: error.code || "DB_NOT_CONFIGURED" });
    }
    console.error("[admin-users] falha:", error);
    return sendError(res, 500, "Não foi possível carregar os dados de usuários.");
  }
}
