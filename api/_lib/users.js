import crypto from "node:crypto";
import { dbQuery, newId, toIso } from "./db.js";
import { getSettings } from "./settings.js";

const ACTIVE_SUB_STATUSES = ["authorized", "active", "manual"];

export function hashToken(token) {
  return crypto.createHash("sha256").update(String(token || "")).digest("hex");
}

export function generateObtrelloToken() {
  return crypto.randomBytes(24).toString("hex");
}

export function serializeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name || "",
    role: row.role === "admin" ? "admin" : "user",
    suspended: Boolean(row.suspended),
    trialEndsAt: toIso(row.trial_ends_at),
    createdAt: toIso(row.created_at),
    lastSeenAt: toIso(row.last_seen_at),
    hasObtrelloToken: Boolean(row.obtrello_token_hash),
    obtrelloTokenCreatedAt: toIso(row.obtrello_token_at)
  };
}

/** Busca ou cria o usuário no Postgres. O trial só é concedido na criação. */
export async function ensureUserRecord({ uid, email, displayName }) {
  const id = String(uid || "").trim();
  if (!id) throw Object.assign(new Error("Sessão inválida."), { statusCode: 401 });

  const settings = await getSettings();
  const trialEndsAt =
    settings.trialEnabled && settings.trialDays > 0
      ? new Date(Date.now() + settings.trialDays * 24 * 60 * 60 * 1000)
      : null;

  const safeEmail = String(email || `${id}@firebase.local`).toLowerCase();
  const name = String(displayName || "").trim().slice(0, 80) || null;

  const rows = await dbQuery(
    `INSERT INTO app_users (id, email, display_name, trial_ends_at, created_at, last_seen_at)
     VALUES ($1, $2, $3, $4, now(), now())
     ON CONFLICT (id) DO UPDATE
       SET email = EXCLUDED.email,
           display_name = COALESCE(app_users.display_name, EXCLUDED.display_name),
           last_seen_at = now()
     RETURNING *`,
    [id, safeEmail, name, trialEndsAt]
  );

  return rows[0];
}

export async function loadUserById(id) {
  const rows = await dbQuery(`SELECT * FROM app_users WHERE id = $1 LIMIT 1`, [id]);
  return rows[0] || null;
}

export async function loadSubscription(userId) {
  const rows = await dbQuery(`SELECT * FROM mp_subscriptions WHERE user_id = $1 LIMIT 1`, [userId]);
  return rows[0] || null;
}

export function computeEntitlement(user, sub, now = Date.now()) {
  if (!user) {
    return { active: false, plan: "free", source: "none", until: null };
  }
  if (user.suspended) {
    return { active: false, plan: "free", source: "suspended", until: null };
  }
  if (user.role === "admin") {
    return { active: true, plan: "premium", source: "admin", until: null };
  }

  const nextPaymentMs = sub?.next_payment_date ? new Date(sub.next_payment_date).getTime() : null;
  const subActive =
    Boolean(sub) &&
    ACTIVE_SUB_STATUSES.includes(sub.status) &&
    (nextPaymentMs === null || nextPaymentMs > now);

  if (subActive) {
    return {
      active: true,
      plan: "premium",
      source: sub.status === "manual" ? "manual" : "subscription",
      until: nextPaymentMs ? new Date(nextPaymentMs).toISOString() : null
    };
  }

  const trialMs = user.trial_ends_at ? new Date(user.trial_ends_at).getTime() : 0;
  if (trialMs > now) {
    return {
      active: true,
      plan: "premium",
      source: "trial",
      until: new Date(trialMs).toISOString(),
      trial: true
    };
  }

  return {
    active: false,
    plan: "free",
    source: "none",
    until: null,
    trialUsed: trialMs > 0,
    subscriptionStatus: sub?.status || "none"
  };
}

export function serializeSubscription(sub) {
  if (!sub) {
    return { status: "none", amount: null, nextPaymentDate: null, preapprovalId: null };
  }
  return {
    status: sub.status || "none",
    amount: sub.amount === null || sub.amount === undefined ? null : Number(sub.amount),
    nextPaymentDate: toIso(sub.next_payment_date),
    preapprovalId: sub.preapproval_id || null,
    updatedAt: toIso(sub.updated_at)
  };
}

/** Cria o workspace inicial do Obtrello para quem ainda não tem nenhum quadro. */
export async function ensureStarterBoard(userId) {
  const existing = await dbQuery(
    `SELECT id FROM obtrello_boards WHERE user_id = $1 LIMIT 1`,
    [userId]
  );
  if (existing.length) return;

  const boardRows = await dbQuery(
    `INSERT INTO obtrello_boards (id, user_id, title, emoji, position)
     VALUES ($1, $2, $3, $4, 0)
     RETURNING id`,
    [newId(), userId, "Meu Obtrello", "🧠"]
  );
  const boardId = boardRows[0].id;

  const starterColumns = [
    { title: "Inbox", color: "slate" },
    { title: "Em andamento", color: "amber" },
    { title: "Concluído", color: "emerald" }
  ];

  for (let index = 0; index < starterColumns.length; index += 1) {
    const column = starterColumns[index];
    await dbQuery(
      `INSERT INTO obtrello_columns (id, board_id, user_id, title, color, position)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [newId(), boardId, userId, column.title, column.color, index]
    );
  }
}
