import {
  clearSessionCookie,
  getSessionFromRequest,
  requireAdmin,
  requireAdminOrMuza,
  setSessionCookie,
  verifyAdminCredentials
} from "./_lib/auth.js";
import { dbQuery, newId, toIso } from "./_lib/db.js";
import { listWelcomeProjects, saveWelcomeProjects } from "./_lib/welcomeProjects.js";
import {
  CLAIM_WINDOW_SECONDS,
  getThreadMessages,
  getThreadRow,
  isUuid,
  listLeakThreads,
  mapThread
} from "./_lib/leakThreads.js";
import {
  cleanText,
  getClientIp,
  getSearchParams,
  methodNotAllowed,
  noStore,
  rateLimit,
  readJsonBody,
  sendError,
  sendJson
} from "./_lib/http.js";

const ONLINE_WINDOW_SECONDS = 90;
const LOGIN_RATE_LIMIT = 10;
const LOGIN_RATE_WINDOW_MS = 10 * 60_000;
const LOGIN_ERROR = "Email ou senha inválidos.";

const MESSAGE_RESOURCES = new Set([
  "chats",
  "messages",
  "reply",
  "pending",
  "claim",
  "threads",
  "thread"
]);

// ------------------------------------------------------------------ auth

async function handleLogin(req, res) {
  const ip = getClientIp(req);
  if (!rateLimit(`admin-login:${ip}`, LOGIN_RATE_LIMIT, LOGIN_RATE_WINDOW_MS)) {
    noStore(res);
    return sendError(res, 429, "Muitas tentativas de login. Aguarde alguns minutos.");
  }

  const body = await readJsonBody(req);
  const email = cleanText(body?.email, 200);
  const password = typeof body?.password === "string" ? body.password.slice(0, 500) : "";

  // Erro genérico único para email errado, senha errada ou campo vazio.
  if (!email || !password || !verifyAdminCredentials(email, password)) {
    noStore(res);
    return sendError(res, 401, LOGIN_ERROR);
  }

  setSessionCookie(res, email);
  noStore(res);
  return sendJson(res, 200, {
    success: true,
    email: email.toLowerCase(),
    expiresInSeconds: 7 * 24 * 60 * 60
  });
}

function handleLogout(res) {
  clearSessionCookie(res);
  noStore(res);
  return sendJson(res, 200, { success: true });
}

function handleSession(req, res) {
  noStore(res);
  const session = getSessionFromRequest(req);
  if (!session) return sendError(res, 401, "Sessão ausente ou expirada.");
  return sendJson(res, 200, { email: session.email, expiresAt: session.expiresAt });
}

// ------------------------------------------------------------------ chats

async function loadChats() {
  const rows = await dbQuery(
    `SELECT chat_id,
            MAX(nome) AS nome,
            COUNT(*)::int AS total_mensagens,
            COUNT(*) FILTER (WHERE respondido = false)::int AS nao_respondidas,
            MAX(criado_em) AS ultima_em,
            (ARRAY_AGG(mensagem ORDER BY criado_em DESC))[1] AS ultima_mensagem,
            (ARRAY_AGG(respondido_por ORDER BY respondido_em DESC NULLS LAST))[1] AS ultimo_respondido_por
     FROM chat_messages
     GROUP BY chat_id
     ORDER BY MAX(criado_em) DESC
     LIMIT 200`
  );

  return rows.map((row) => ({
    chatId: row.chat_id,
    nome: row.nome,
    totalMensagens: row.total_mensagens,
    mensagensNaoRespondidas: row.nao_respondidas,
    ultimaMensagem: row.ultima_mensagem,
    ultimoRespondidoPor: row.ultimo_respondido_por || null,
    ultimaHora: toIso(row.ultima_em)
  }));
}

function mapChatMessage(row) {
  return {
    id: row.id,
    mensagem: row.mensagem,
    hora: toIso(row.criado_em),
    respondido: Boolean(row.respondido),
    resposta: row.resposta || null,
    horaResposta: toIso(row.respondido_em),
    respondidoPor: row.respondido_por || null,
    claimAtivo: Boolean(row.claim_ativo),
    claimedAt: toIso(row.claimed_at)
  };
}

async function loadMessages(chatId) {
  const rows = await dbQuery(
    `SELECT id, mensagem, criado_em, respondido, resposta, respondido_em, respondido_por,
            claimed_at,
            (claimed_at IS NOT NULL AND claimed_at > now() - interval '3 minutes') AS claim_ativo
     FROM chat_messages
     WHERE chat_id = $1
     ORDER BY criado_em ASC
     LIMIT 300`,
    [chatId]
  );
  return rows.map(mapChatMessage);
}

/** Pendentes para a Muza ler (sem expor claim_token de terceiros). */
async function loadPendingMessages() {
  const rows = await dbQuery(
    `SELECT id, chat_id, nome, mensagem, criado_em, respondido, claimed_at,
            (claimed_at IS NOT NULL AND claimed_at > now() - interval '3 minutes') AS claim_ativo
     FROM chat_messages
     WHERE respondido = false
     ORDER BY criado_em ASC
     LIMIT 200`
  );
  return rows.map((row) => ({
    id: row.id,
    chat_id: row.chat_id,
    nome: row.nome,
    mensagem: row.mensagem,
    criado_em: toIso(row.criado_em),
    respondido: Boolean(row.respondido),
    claimed_at: toIso(row.claimed_at),
    claim_ativo: Boolean(row.claim_ativo),
    claim_expirado: Boolean(row.claimed_at) && !row.claim_ativo
  }));
}

/**
 * Claim atômico de um recado. Só um vigia vence. O claim expira em ~3 min
 * (claimed_at < now() - 3 min pode ser retomado). Sem linha retornada: 409
 * { claimed: false } e o vigia sai em silêncio.
 */
async function claimMessage(req, res) {
  const body = await readJsonBody(req);
  const id = cleanText(body?.id, 60);
  if (!id) return sendError(res, 400, "Mensagem não identificada.");
  if (!isUuid(id)) return sendError(res, 404, "Mensagem não encontrada.");

  const token = cleanText(body?.claim_token, 120) || newId();
  const rows = await dbQuery(
    `UPDATE chat_messages
     SET claimed_at = now(), claim_token = $2
     WHERE id = $1
       AND respondido = false
       AND (claimed_at IS NULL OR claimed_at < now() - interval '3 minutes')
     RETURNING id, claimed_at`,
    [id, token]
  );

  if (!rows.length) {
    return sendJson(res, 409, {
      claimed: false,
      error: "Mensagem já respondida ou com claim ativo de outro vigia."
    });
  }

  return sendJson(res, 200, {
    claimed: true,
    id: rows[0].id,
    claim_token: token,
    claimed_at: toIso(rows[0].claimed_at),
    expires_in_seconds: CLAIM_WINDOW_SECONDS
  });
}

function mapReplyResult(row) {
  return {
    success: true,
    id: row.id,
    resposta: row.resposta,
    respondido_por: row.respondido_por,
    respondido_em: toIso(row.respondido_em)
  };
}

/**
 * Resposta idempotente a um recado. Muza precisa de claim_token válido; admin
 * (cookie) responde direto. Mesma idempotency_key repetida devolve 200 com a
 * resposta existente sem gravar de novo; já respondido por outro → 409.
 */
async function replyToMessage(req, res, auth) {
  const body = await readJsonBody(req);
  const id = cleanText(body?.id, 60);
  const resposta = cleanText(body?.resposta, 1000);
  const claimToken = cleanText(body?.claim_token, 120) || null;
  const idempotencyKey = cleanText(body?.idempotency_key, 200) || null;

  if (!id) return sendError(res, 400, "Mensagem não identificada.");
  if (!resposta) return sendError(res, 400, "Digite uma resposta antes de enviar.");
  if (!isUuid(id)) return sendError(res, 404, "Mensagem não encontrada.");

  const actor = auth.kind === "muza" ? "muza" : "admin";

  const readRow = async () => {
    const rows = await dbQuery(
      `SELECT id, respondido, resposta, respondido_por, respondido_em, idempotency_key,
              claimed_at, claim_token,
              (claimed_at IS NOT NULL AND claimed_at > now() - interval '3 minutes') AS claim_ativo
       FROM chat_messages
       WHERE id = $1`,
      [id]
    );
    return rows[0] || null;
  };

  const existing = await readRow();
  if (!existing) return sendError(res, 404, "Mensagem não encontrada.");

  if (existing.respondido) {
    if (idempotencyKey && existing.idempotency_key === idempotencyKey) {
      return sendJson(res, 200, { ...mapReplyResult(existing), idempotent: true });
    }
    return sendJson(res, 409, {
      error: "Mensagem já respondida.",
      code: "already_answered",
      respondido_por: existing.respondido_por || null
    });
  }

  let updated;
  if (actor === "muza") {
    if (!claimToken) {
      return sendJson(res, 409, {
        claimed: false,
        error: "Faça claim da mensagem antes de responder."
      });
    }
    updated = await dbQuery(
      `UPDATE chat_messages
       SET resposta = $3,
           respondido = true,
           respondido_em = now(),
           respondido_por = $4,
           idempotency_key = $5,
           claim_token = NULL,
           claimed_at = NULL
       WHERE id = $1
         AND respondido = false
         AND claim_token = $2
         AND claimed_at > now() - interval '3 minutes'
       RETURNING id, resposta, respondido_por, respondido_em`,
      [id, claimToken, resposta, actor, idempotencyKey]
    );
  } else {
    updated = await dbQuery(
      `UPDATE chat_messages
       SET resposta = $2,
           respondido = true,
           respondido_em = now(),
           respondido_por = $3,
           idempotency_key = $4,
           claim_token = NULL,
           claimed_at = NULL
       WHERE id = $1 AND respondido = false
       RETURNING id, resposta, respondido_por, respondido_em`,
      [id, resposta, actor, idempotencyKey]
    );
  }

  if (!updated.length) {
    // Corrida: outra requisição respondeu/consumiu o claim primeiro.
    const after = await readRow();
    if (!after) return sendError(res, 404, "Mensagem não encontrada.");
    if (after.respondido) {
      if (idempotencyKey && after.idempotency_key === idempotencyKey) {
        return sendJson(res, 200, { ...mapReplyResult(after), idempotent: true });
      }
      return sendJson(res, 409, {
        error: "Mensagem já respondida.",
        code: "already_answered",
        respondido_por: after.respondido_por || null
      });
    }
    return sendJson(res, 409, {
      claimed: false,
      error: "Claim inválido ou expirado. Faça claim novamente."
    });
  }

  return sendJson(res, 200, mapReplyResult(updated[0]));
}

// ------------------------------------------------------------------ threads

async function loadThreadDetail(threadId) {
  if (!isUuid(threadId)) return null;
  const thread = await getThreadRow(threadId);
  if (!thread) return null;
  const messages = await getThreadMessages(threadId);
  return { thread: mapThread(thread), messages };
}

// ------------------------------------------------------------------ metrics

async function loadMetrics() {
  const [onlineRows, chatRows, questionRows] = await Promise.all([
    dbQuery(
      `SELECT COUNT(*)::int AS online FROM presence_sessions WHERE last_seen > now() - ($1 || ' seconds')::interval`,
      [String(ONLINE_WINDOW_SECONDS)]
    ),
    dbQuery(
      `SELECT COUNT(DISTINCT chat_id)::int AS chats,
              COUNT(*) FILTER (WHERE respondido = false)::int AS pendentes
       FROM chat_messages`
    ),
    dbQuery(
      `SELECT id, pergunta, modo, criado_em,
              criado_em > now() - interval '24 hours' AS recente
       FROM overthinker_questions
       ORDER BY criado_em DESC
       LIMIT 50`
    )
  ]);

  const threadRows = await dbQuery(
    `SELECT COUNT(*) FILTER (WHERE status = 'pending_muza')::int AS pendentes,
            COUNT(*)::int AS total
     FROM leak_threads`
  );

  const questions = questionRows.map((row) => ({
    id: row.id,
    pergunta: row.pergunta,
    modo: row.modo === "world" ? "world" : "github",
    criadoEmMs: row.criado_em ? new Date(row.criado_em).getTime() : null
  }));

  return {
    online: onlineRows[0]?.online || 0,
    onlineWindowSeconds: ONLINE_WINDOW_SECONDS,
    chats: chatRows[0]?.chats || 0,
    pending: (chatRows[0]?.pendentes || 0) + (threadRows[0]?.pendentes || 0),
    pendingMessages: chatRows[0]?.pendentes || 0,
    pendingThreads: threadRows[0]?.pendentes || 0,
    threads: threadRows[0]?.total || 0,
    questionsLast24h: questions.filter((question) => {
      return question.criadoEmMs && Date.now() - question.criadoEmMs <= 24 * 60 * 60 * 1000;
    }).length,
    questions
  };
}

// ------------------------------------------------------------------ handler

export default async function handler(req, res) {
  const params = getSearchParams(req);
  const resource = params.get("resource") || "chats";

  try {
    // Rotas de sessão/login ficam fora do requireAdmin.
    if (resource === "login") {
      if (req.method !== "POST") return methodNotAllowed(res, ["POST"]);
      return await handleLogin(req, res);
    }
    if (resource === "logout") {
      if (req.method !== "POST") return methodNotAllowed(res, ["POST"]);
      return handleLogout(res);
    }
    if (resource === "session") {
      if (req.method !== "GET") return methodNotAllowed(res, ["GET"]);
      return handleSession(req, res);
    }

    // A chave da Muza só entra em mensagens/threads; métricas exigem cookie admin.
    const auth = MESSAGE_RESOURCES.has(resource)
      ? requireAdminOrMuza(req, res)
      : requireAdmin(req, res);
    if (!auth) return res;

    noStore(res);

    if (req.method === "GET" && resource === "chats") {
      return sendJson(res, 200, { chats: await loadChats() });
    }

    if (req.method === "GET" && resource === "messages") {
      const chatId = cleanText(params.get("chatId"), 200);
      if (!chatId) return sendError(res, 400, "Informe o chatId.");
      return sendJson(res, 200, { messages: await loadMessages(chatId) });
    }

    if (req.method === "GET" && resource === "pending") {
      return sendJson(res, 200, { messages: await loadPendingMessages() });
    }

    if (req.method === "GET" && resource === "threads") {
      const onlyPending = params.get("pending") === "1" || params.get("pending") === "true";
      return sendJson(res, 200, { threads: await listLeakThreads({ onlyPending }) });
    }

    if (req.method === "GET" && resource === "thread") {
      const threadId = cleanText(params.get("threadId") || params.get("thread_id"), 60);
      if (!threadId) return sendError(res, 400, "Informe o threadId.");
      const detail = await loadThreadDetail(threadId);
      if (!detail) return sendError(res, 404, "Thread não encontrada.");
      return sendJson(res, 200, detail);
    }

    if (resource === "welcome") {
      if (req.method === "GET") {
        return sendJson(res, 200, { projects: await listWelcomeProjects() });
      }
      if (req.method === "PUT" || req.method === "POST") {
        const body = await readJsonBody(req);
        const saved = await saveWelcomeProjects(body?.projects);
        if (saved.error) return sendError(res, 400, saved.error);
        return sendJson(res, 200, { projects: saved.projects });
      }
      return methodNotAllowed(res, ["GET", "PUT", "POST"]);
    }

    if (req.method === "GET" && resource === "metrics") {
      // Limpa sessões antigas de presença para manter a tabela pequena.
      await dbQuery(`DELETE FROM presence_sessions WHERE last_seen < now() - interval '2 days'`);
      return sendJson(res, 200, await loadMetrics());
    }

    if (req.method === "POST" && resource === "claim") {
      return await claimMessage(req, res);
    }

    if (req.method === "POST" && resource === "reply") {
      return await replyToMessage(req, res, auth);
    }

    if (!["GET", "POST"].includes(req.method)) {
      return methodNotAllowed(res, ["GET", "POST"]);
    }

    return sendError(
      res,
      400,
      "Recurso inválido. Use chats, messages, pending, claim, reply, threads, thread, metrics, welcome, login, logout ou session."
    );
  } catch (error) {
    const status = error.statusCode || 500;
    if (status === 503) {
      return sendError(res, 503, error.message, { code: error.code || "DB_NOT_CONFIGURED" });
    }
    console.error("[admin-console] falha:", error);
    return sendError(res, 500, "Não foi possível carregar os dados do painel.");
  }
}
