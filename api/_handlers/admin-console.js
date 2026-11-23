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

const ONLINE_WINDOW_SECONDS = 90;

async function loadChats() {
  const rows = await dbQuery(
    `SELECT chat_id,
            MAX(nome) AS nome,
            COUNT(*)::int AS total_mensagens,
            COUNT(*) FILTER (WHERE respondido = false)::int AS nao_respondidas,
            MAX(criado_em) AS ultima_em,
            (ARRAY_AGG(mensagem ORDER BY criado_em DESC))[1] AS ultima_mensagem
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
    ultimaHora: toIso(row.ultima_em)
  }));
}

async function loadMessages(chatId) {
  const rows = await dbQuery(
    `SELECT id, mensagem, criado_em, respondido, resposta, respondido_em
     FROM chat_messages
     WHERE chat_id = $1
     ORDER BY criado_em ASC
     LIMIT 300`,
    [chatId]
  );

  return rows.map((row) => ({
    id: row.id,
    mensagem: row.mensagem,
    hora: toIso(row.criado_em),
    respondido: Boolean(row.respondido),
    resposta: row.resposta || null,
    horaResposta: toIso(row.respondido_em)
  }));
}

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
    pending: chatRows[0]?.pendentes || 0,
    questionsLast24h: questions.filter((question) => {
      return question.criadoEmMs && Date.now() - question.criadoEmMs <= 24 * 60 * 60 * 1000;
    }).length,
    questions
  };
}

async function replyToMessage(req, res) {
  const body = await readJsonBody(req);
  const id = cleanText(body?.id, 60);
  const resposta = cleanText(body?.resposta, 1000);

  if (!id) return sendError(res, 400, "Mensagem não identificada.");
  if (!resposta) return sendError(res, 400, "Digite uma resposta antes de enviar.");

  const rows = await dbQuery(
    `UPDATE chat_messages
     SET resposta = $2, respondido = true, respondido_em = now()
     WHERE id = $1
     RETURNING id`,
    [id, resposta]
  );

  if (!rows.length) return sendError(res, 404, "Mensagem não encontrada.");
  return sendJson(res, 200, { success: true, id: rows[0].id });
}

export default async function handler(req, res) {
  const admin = await requireAdmin(req, res);
  if (!admin) return res;

  const params = getSearchParams(req);
  const resource = params.get("resource") || "chats";

  try {
    noStore(res);

    if (req.method === "GET" && resource === "chats") {
      return sendJson(res, 200, { chats: await loadChats() });
    }

    if (req.method === "GET" && resource === "messages") {
      const chatId = cleanText(params.get("chatId"), 200);
      if (!chatId) return sendError(res, 400, "Informe o chatId.");
      return sendJson(res, 200, { messages: await loadMessages(chatId) });
    }

    if (req.method === "GET" && resource === "metrics") {
      // Limpa sessões antigas de presença para manter a tabela pequena.
      await dbQuery(`DELETE FROM presence_sessions WHERE last_seen < now() - interval '2 days'`);
      return sendJson(res, 200, await loadMetrics());
    }

    if (req.method === "POST" && resource === "reply") {
      return await replyToMessage(req, res);
    }

    if (!["GET", "POST"].includes(req.method)) {
      return methodNotAllowed(res, ["GET", "POST"]);
    }

    return sendError(res, 400, "Recurso inválido. Use chats, messages, metrics ou reply.");
  } catch (error) {
    const status = error.statusCode || 500;
    if (status === 503) {
      return sendError(res, 503, error.message, { code: error.code || "DB_NOT_CONFIGURED" });
    }
    console.error("[admin-console] falha:", error);
    return sendError(res, 500, "Não foi possível carregar os dados do painel.");
  }
}
