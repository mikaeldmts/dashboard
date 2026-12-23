import { dbQuery, newId, toIso } from "./_lib/db.js";
import { getPublicPendingStatus } from "./_lib/leakThreads.js";
import {
  listPublicWelcomeProjects,
  WELCOME_PROJECTS
} from "./_lib/welcomeProjects.js";
import { registerVisitorMessage } from "./_lib/myagent.js";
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

function buildChatId(name, nowMs = Date.now()) {
  const cleanName = String(name || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
  return `${cleanName}_${nowMs}`;
}

function mapMessage(row) {
  return {
    id: row.id,
    chat_id: row.chat_id,
    nome: row.nome,
    mensagem: row.mensagem,
    hora: toIso(row.criado_em),
    respondido: Boolean(row.respondido),
    resposta: row.resposta || null,
    horaResposta: toIso(row.respondido_em)
  };
}

async function handleMessage(req, res) {
  const ip = getClientIp(req);
  if (!rateLimit(`chat:${ip}`, 8, 60_000)) {
    return sendError(res, 429, "Muitas mensagens em sequência. Aguarde um minuto.");
  }

  const body = await readJsonBody(req);
  const nome = cleanText(body?.nome, 80);
  const mensagem = cleanText(body?.mensagem, 500);

  if (!nome || !mensagem) {
    return sendError(res, 400, "Preencha nome e mensagem.");
  }

  const chatId = buildChatId(nome);
  const id = newId();

  const rows = await dbQuery(
    `INSERT INTO chat_messages (id, chat_id, nome, mensagem)
     VALUES ($1, $2, $3, $4)
     RETURNING id, criado_em`,
    [id, chatId, nome, mensagem]
  );

  // Registra o recado também no hub myagent do Mikael (falha silenciosa:
  // o envio no chat do site não depende do myagent).
  try {
    await registerVisitorMessage({ name: nome, message: mensagem });
  } catch {
    // Ignora falhas de integração para não perder a mensagem já salva.
  }

  noStore(res);
  return sendJson(res, 201, {
    success: true,
    messageId: rows[0].id,
    chatId,
    criadoEm: toIso(rows[0].criado_em)
  });
}

async function handleThread(req, res, params) {
  const nome = cleanText(params.get("name"), 80);
  if (!nome) return sendError(res, 400, "Informe o nome do visitante.");

  const ip = getClientIp(req);
  if (!rateLimit(`thread:${ip}`, 90, 60_000)) {
    return sendError(res, 429, "Muitas consultas em sequência. Aguarde um instante.");
  }

  const rows = await dbQuery(
    `SELECT id, chat_id, nome, mensagem, criado_em, respondido, resposta, respondido_em
     FROM chat_messages
     WHERE lower(nome) = lower($1) AND criado_em > now() - interval '45 days'
     ORDER BY criado_em ASC
     LIMIT 200`,
    [nome]
  );

  noStore(res);
  return sendJson(res, 200, { messages: rows.map(mapMessage) });
}

async function handlePresence(req, res) {
  const body = await readJsonBody(req);
  const sessionId = cleanText(body?.sessionId, 80);
  if (!sessionId) return sendError(res, 400, "sessionId obrigatório.");

  const viewport = Number.parseInt(String(body?.viewport ?? ""), 10);

  await dbQuery(
    `INSERT INTO presence_sessions (session_id, last_seen, viewport)
     VALUES ($1, now(), $2)
     ON CONFLICT (session_id) DO UPDATE SET last_seen = now(), viewport = EXCLUDED.viewport`,
    [sessionId, Number.isFinite(viewport) ? viewport : null]
  );

  noStore(res);
  return sendJson(res, 200, { ok: true });
}

async function handleLeave(req, res) {
  const body = await readJsonBody(req);
  const sessionId = cleanText(body?.sessionId, 80);
  if (sessionId) {
    await dbQuery(`DELETE FROM presence_sessions WHERE session_id = $1`, [sessionId]);
  }
  noStore(res);
  return sendJson(res, 200, { ok: true });
}

async function handleQuestion(req, res) {
  const ip = getClientIp(req);
  if (!rateLimit(`question:${ip}`, 15, 60_000)) {
    return sendError(res, 429, "Muitas perguntas em sequência. Aguarde um instante.");
  }

  const body = await readJsonBody(req);
  const pergunta = cleanText(body?.pergunta, 800);
  if (!pergunta) return sendError(res, 400, "Pergunta vazia.");

  // Tabela legada overthinker_questions: guarda as perguntas feitas ao Leak
  // (o antigo Overthinker) para as métricas do painel admin.
  await dbQuery(
    `INSERT INTO overthinker_questions (id, pergunta, modo, sessao) VALUES ($1, $2, $3, $4)`,
    [
      newId(),
      pergunta,
      body?.modo === "world" ? "world" : "github",
      cleanText(body?.sessao, 80) || null
    ]
  );

  noStore(res);
  return sendJson(res, 201, { success: true });
}

// Status público e barato para o vigia da Muza: só contagem e gatilho, nunca
// conteúdo, nome ou id. pending_count soma recados pendentes e threads do Leak
// aguardando a Muza; last_pending_at muda quando entra pendência nova.
async function handleStatus(req, res) {
  const ip = getClientIp(req);
  if (!rateLimit(`status:${ip}`, 240, 60_000)) {
    return sendError(res, 429, "Muitas consultas em sequência. Aguarde um instante.");
  }
  const status = await getPublicPendingStatus();
  noStore(res);
  res.setHeader("Cache-Control", "no-store, max-age=0, must-revalidate");
  return sendJson(res, 200, {
    pending_count: status.pending_count,
    last_pending_at: status.last_pending_at
  });
}

// Projetos visíveis na seção "O que está no ar agora" das boas-vindas.
// Sem banco ou com falha na leitura, devolve o catálogo padrão inteiro.
async function handleWelcome(req, res) {
  const ip = getClientIp(req);
  if (!rateLimit(`welcome:${ip}`, 120, 60_000)) {
    return sendError(res, 429, "Muitas consultas em sequência. Aguarde um instante.");
  }

  let projects;
  try {
    projects = await listPublicWelcomeProjects();
  } catch {
    projects = WELCOME_PROJECTS.map(({ id, name, url, host, preview }) => ({
      id,
      name,
      url,
      host,
      preview
    }));
  }

  noStore(res);
  return sendJson(res, 200, { projects });
}

function resolveAction(req, params) {
  return String(params.get("action") || "").trim();
}

export default async function handler(req, res) {
  const params = getSearchParams(req);
  const action = resolveAction(req, params);

  try {
    if (action === "status") {
      if (req.method !== "GET") {
        res.setHeader("Allow", "GET");
        return sendError(res, 405, "Método não permitido. Use GET.");
      }
      return await handleStatus(req, res);
    }

    if (action === "welcome") {
      if (req.method !== "GET") {
        res.setHeader("Allow", "GET");
        return sendError(res, 405, "Método não permitido. Use GET.");
      }
      return await handleWelcome(req, res);
    }

    if (req.method === "GET") {
      if (action !== "thread") {
        return sendError(
          res,
          400,
          "Ação GET inválida. Use action=thread, action=status ou action=welcome."
        );
      }
      return await handleThread(req, res, params);
    }

    if (req.method !== "POST") {
      return methodNotAllowed(res, ["GET", "POST"]);
    }

    if (action === "message") return await handleMessage(req, res);
    if (action === "presence") return await handlePresence(req, res);
    if (action === "leave") return await handleLeave(req, res);
    if (action === "question") return await handleQuestion(req, res);

    return sendError(res, 400, "Ação inválida. Use message, thread, presence, leave ou question.");
  } catch (error) {
    const status = error.statusCode || 500;
    if (status === 503) {
      return sendError(res, 503, error.message, { code: error.code || "DB_NOT_CONFIGURED" });
    }
    console.error("[chat] falha:", error);
    return sendError(res, 500, "Não foi possível concluir a operação agora.");
  }
}
