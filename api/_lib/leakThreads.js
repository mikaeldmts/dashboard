// Conversas ao vivo do Leak (leak_threads + leak_messages).
// O canal de recados simples continua em chat_messages; os dois contam no
// mesmo pending_count do status público (api/chat.js?action=status).

import { dbQuery, newId, toIso } from "./db.js";

// Um claim expira em 3 minutos para não travar a conversa se o vigia morrer.
export const CLAIM_WINDOW_SECONDS = 180;
const CLAIM_INTERVAL_SQL = "now() - interval '3 minutes'";

export function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    String(value ?? "").trim()
  );
}

export function mapLeakMessage(row) {
  return {
    id: row.id,
    thread_id: row.thread_id,
    role: row.role,
    content: row.content,
    criado_em: toIso(row.criado_em)
  };
}

export function mapThread(row) {
  return {
    thread_id: row.thread_id,
    visitor_name: row.visitor_name || null,
    mode: row.mode || "github",
    language: row.language || "pt",
    active_agent: row.active_agent === "muza" ? "muza" : "leak",
    status: row.status,
    needs_mikael: Boolean(row.needs_mikael),
    last_pending_at: toIso(row.last_pending_at),
    claimed_at: toIso(row.claimed_at),
    claim_ativo: Boolean(row.claim_ativo),
    total_mensagens: row.total_mensagens ?? undefined,
    ultima_mensagem: row.ultima_mensagem ?? undefined,
    ultimo_papel: row.ultimo_papel ?? undefined,
    criado_em: toIso(row.criado_em),
    atualizado_em: toIso(row.atualizado_em)
  };
}

export async function createLeakThread({ visitorName = null, mode = "github", language = "pt" }) {
  const threadId = newId();
  const rows = await dbQuery(
    `INSERT INTO leak_threads (thread_id, visitor_name, mode, language)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [threadId, visitorName, mode === "world" ? "world" : "github", language === "en" ? "en" : "pt"]
  );
  return rows[0];
}

export async function getThreadRow(threadId) {
  if (!isUuid(threadId)) return null;
  const rows = await dbQuery(
    `SELECT t.*,
            (t.claimed_at IS NOT NULL AND t.claimed_at > ${CLAIM_INTERVAL_SQL}) AS claim_ativo
     FROM leak_threads t
     WHERE t.thread_id = $1`,
    [threadId]
  );
  return rows[0] || null;
}

export async function getThreadMessages(threadId) {
  if (!isUuid(threadId)) return [];
  const rows = await dbQuery(
    `SELECT id, thread_id, role, content, criado_em
     FROM leak_messages
     WHERE thread_id = $1
     ORDER BY criado_em ASC, id ASC
     LIMIT 500`,
    [threadId]
  );
  return rows.map(mapLeakMessage);
}

/** Lista threads (pendentes da Muza ou todas, para o painel). */
export async function listLeakThreads({ onlyPending = false, limit = 100 } = {}) {
  const rows = await dbQuery(
    `SELECT t.thread_id, t.visitor_name, t.mode, t.language, t.active_agent, t.status,
            t.needs_mikael, t.last_pending_at, t.claimed_at, t.criado_em, t.atualizado_em,
            COUNT(m.id)::int AS total_mensagens,
            (ARRAY_AGG(m.content ORDER BY m.criado_em DESC))[1] AS ultima_mensagem,
            (ARRAY_AGG(m.role ORDER BY m.criado_em DESC))[1] AS ultimo_papel,
            (t.claimed_at IS NOT NULL AND t.claimed_at > ${CLAIM_INTERVAL_SQL}) AS claim_ativo
     FROM leak_threads t
     LEFT JOIN leak_messages m ON m.thread_id = t.thread_id
     WHERE ($1::boolean = false OR t.status = 'pending_muza')
     GROUP BY t.thread_id
     ORDER BY t.atualizado_em DESC
     LIMIT $2`,
    [Boolean(onlyPending), limit]
  );
  return rows.map(mapThread);
}

/**
 * Grava uma mensagem na thread. Com idempotency_key, repetir a mesma escrita
 * devolve a mensagem existente sem duplicar.
 */
export async function appendLeakMessage({ threadId, role, content, idempotencyKey = null }) {
  if (!isUuid(threadId)) {
    throw Object.assign(new Error("Thread inválida."), { statusCode: 400 });
  }
  const cleanRole = ["visitor", "leak", "muza", "mikael"].includes(role) ? role : "leak";
  const cleanContent = String(content ?? "").trim();

  if (idempotencyKey) {
    const existing = await dbQuery(
      `SELECT id, thread_id, role, content, criado_em
       FROM leak_messages
       WHERE thread_id = $1 AND idempotency_key = $2
       LIMIT 1`,
      [threadId, idempotencyKey]
    );
    if (existing.length) {
      return { message: mapLeakMessage(existing[0]), duplicate: true };
    }
  }

  const id = newId();
  const rows = await dbQuery(
    `INSERT INTO leak_messages (id, thread_id, role, content, idempotency_key)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (thread_id, idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
     RETURNING id, thread_id, role, content, criado_em`,
    [id, threadId, cleanRole, cleanContent, idempotencyKey]
  );

  if (!rows.length) {
    const existing = await dbQuery(
      `SELECT id, thread_id, role, content, criado_em
       FROM leak_messages
       WHERE thread_id = $1 AND idempotency_key = $2
       LIMIT 1`,
      [threadId, idempotencyKey]
    );
    return existing.length
      ? { message: mapLeakMessage(existing[0]), duplicate: true }
      : { message: null, duplicate: true };
  }

  await dbQuery(`UPDATE leak_threads SET atualizado_em = now() WHERE thread_id = $1`, [threadId]);
  return { message: mapLeakMessage(rows[0]), duplicate: false };
}

/** O Leak chamou a Muza: thread vira pending_muza e libera claim. */
export async function markPendingMuza(threadId) {
  const rows = await dbQuery(
    `UPDATE leak_threads
     SET status = 'pending_muza',
         active_agent = 'muza',
         last_pending_at = now(),
         claimed_at = NULL,
         claim_token = NULL,
         atualizado_em = now()
     WHERE thread_id = $1
     RETURNING *`,
    [threadId]
  );
  return rows[0] || null;
}

/** Visitante escreveu com a Muza ainda à frente: mantém pendente e atualiza o gatilho. */
export async function touchPendingMuza(threadId) {
  const rows = await dbQuery(
    `UPDATE leak_threads
     SET last_pending_at = now(), atualizado_em = now()
     WHERE thread_id = $1 AND status = 'pending_muza'
     RETURNING *`,
    [threadId]
  );
  return rows[0] || null;
}

export async function markThreadClosed(threadId) {
  const rows = await dbQuery(
    `UPDATE leak_threads
     SET status = 'closed',
         active_agent = 'leak',
         last_pending_at = NULL,
         claimed_at = NULL,
         claim_token = NULL,
         atualizado_em = now()
     WHERE thread_id = $1
     RETURNING *`,
    [threadId]
  );
  return rows[0] || null;
}

/**
 * Claim atômico de thread pendente para a Muza. Só um vigia vence; claim
 * expirado (> 3 min) pode ser retomado.
 */
export async function claimLeakThread(threadId, claimToken) {
  if (!isUuid(threadId)) return null;
  const rows = await dbQuery(
    `UPDATE leak_threads
     SET claimed_at = now(), claim_token = $2
     WHERE thread_id = $1
       AND status = 'pending_muza'
       AND (claimed_at IS NULL OR claimed_at < ${CLAIM_INTERVAL_SQL})
     RETURNING thread_id, claim_token, claimed_at`,
    [threadId, claimToken]
  );
  return rows[0] || null;
}

/**
 * Consome o claim ao postar uma mensagem da Muza. Atômico: só um POST com o
 * mesmo claim_token vence. Com @leak devolve a thread ao Leak (open, pending
 * zera). Com @mikael marca needs_mikael e mantém a Muza à frente.
 */
export async function consumeThreadClaim(threadId, claimToken, command = "") {
  if (!isUuid(threadId)) return null;
  const cmd = command === "@leak" || command === "@mikael" ? command : "";
  const rows = await dbQuery(
    `UPDATE leak_threads
     SET claimed_at = NULL,
         claim_token = NULL,
         atualizado_em = now(),
         status = CASE WHEN $3::text = '@leak' THEN 'open' ELSE status END,
         active_agent = CASE WHEN $3::text = '@leak' THEN 'leak' ELSE active_agent END,
         last_pending_at = CASE WHEN $3::text = '@leak' THEN NULL ELSE last_pending_at END,
         needs_mikael = needs_mikael OR ($3::text = '@mikael')
     WHERE thread_id = $1
       AND claim_token = $2
       AND status = 'pending_muza'
       AND claimed_at > ${CLAIM_INTERVAL_SQL}
     RETURNING thread_id, status, active_agent, needs_mikael, last_pending_at, atualizado_em`,
    [threadId, claimToken, cmd]
  );
  return rows[0] || null;
}

/**
 * Status público barato para o vigia da Muza.
 * pending_count = recados chat_messages não respondidos + threads do Leak com
 * status 'pending_muza' (thread devolvida ao Leak fica 'open' e não conta).
 * last_pending_at = horário do pendente MAIS RECENTE (MAX), para mudar sempre
 * que entra pendência nova e servir de gatilho do vigia.
 */
export async function getPublicPendingStatus() {
  const rows = await dbQuery(
    `SELECT
       (SELECT COUNT(*)::int FROM chat_messages WHERE respondido = false)
       + (SELECT COUNT(*)::int FROM leak_threads WHERE status = 'pending_muza') AS pending_count,
       GREATEST(
         (SELECT MAX(criado_em) FROM chat_messages WHERE respondido = false),
         (SELECT MAX(last_pending_at) FROM leak_threads WHERE status = 'pending_muza')
       ) AS last_pending_at`
  );
  const row = rows[0] || {};
  return {
    pending_count: Number(row.pending_count || 0),
    last_pending_at: toIso(row.last_pending_at)
  };
}
