import { requireUser } from "../_lib/auth.js";
import { dbQuery, newId, toIso } from "../_lib/db.js";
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
} from "../_lib/http.js";
import {
  computeEntitlement,
  ensureStarterBoard,
  ensureUserRecord,
  hashToken,
  loadSubscription
} from "../_lib/users.js";

const WIKI_LINK_RE = /\[\[([^[\]\n]{1,120})\]\]/g;
const COLUMN_COLORS = new Set(["slate", "emerald", "amber", "sky", "rose", "violet"]);

const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const AI_MODELS = [process.env.GROQ_MODEL, "openai/gpt-oss-120b", "openai/gpt-oss-20b"].filter(
  Boolean
);

const AI_TOOLS = [
  {
    type: "function",
    function: {
      name: "create_card",
      description:
        "Cria um cartão (nota) no quadro ativo do Obtrello. Use apenas quando o usuário pedir para criar um cartão ou quando ele pedir para registrar/organizar algo no quadro.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Título curto e específico do cartão." },
          content: {
            type: "string",
            description:
              "Conteúdo em Markdown. Use [[Título de outro cartão]] para criar conexões com notas existentes."
          },
          column: { type: "string", description: "Nome da coluna de destino (opcional)." },
          labels: { type: "array", items: { type: "string" } },
          connect_to: {
            type: "array",
            items: { type: "string" },
            description: "Títulos exatos de cartões existentes que devem ser conectados ao novo cartão."
          }
        },
        required: ["title"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "connect_cards",
      description:
        "Cria uma conexão neural entre dois cartões que já existem, usando os títulos exatos.",
      parameters: {
        type: "object",
        properties: {
          source: { type: "string", description: "Título exato do cartão de origem." },
          target: { type: "string", description: "Título exato do cartão de destino." }
        },
        required: ["source", "target"]
      }
    }
  }
];

function sanitizeAiHistory(rawMessages) {
  if (!Array.isArray(rawMessages)) return [];
  return rawMessages
    .filter(
      (item) =>
        item &&
        (item.role === "user" || item.role === "assistant") &&
        typeof item.content === "string" &&
        item.content.trim()
    )
    .slice(-12)
    .map((item) => ({ role: item.role, content: item.content.trim().slice(0, 2000) }));
}

async function aiBoardContext(userId, boardId) {
  const boards = await dbQuery(
    `SELECT id, title FROM obtrello_boards WHERE user_id = $1 ORDER BY position ASC, created_at ASC`,
    [userId]
  );
  const board = boards.find((item) => item.id === boardId) || boards[0] || null;
  if (!board) return { boards, board: null, columns: [], cards: [] };

  const [columns, cards] = await Promise.all([
    dbQuery(
      `SELECT id, title FROM obtrello_columns WHERE board_id = $1 AND user_id = $2 ORDER BY position ASC`,
      [board.id, userId]
    ),
    dbQuery(
      `SELECT id, title, column_id FROM obtrello_cards
       WHERE board_id = $1 AND user_id = $2 ORDER BY position ASC, created_at ASC`,
      [board.id, userId]
    )
  ]);

  return { boards, board, columns, cards };
}

function buildAiPrompt(ctx) {
  const columns = ctx.columns.map((column) => column.title).join(" · ") || "nenhuma";
  const cards = ctx.cards.slice(0, 60).map((card) => {
    const column = ctx.columns.find((item) => item.id === card.column_id);
    return `- ${card.title}${column ? ` (${column.title})` : ""}`;
  });

  return `Você é o **Overthinker do Obtrello**, um segundo cérebro que ajuda a organizar ideias em notas conectadas.

## Quadro ativo
- Nome: ${ctx.board ? ctx.board.title : "nenhum quadro ainda"}
- Colunas: ${columns}
- Cartões existentes (use os títulos exatos ao conectar):
${cards.length ? cards.join("\n") : "- (nenhum cartão ainda)"}

## Como responder
- Fale em português do Brasil, de forma direta (2 a 6 frases ou tópicos curtos).
- Você pode criar cartões e conexões com as ferramentas. Só crie cartões quando o usuário pedir para criar/registrar algo; em perguntas, apenas responda.
- Ao criar um cartão, escreva conteúdo útil em Markdown e use [[Título de outro cartão]] quando fizer sentido.
- Conecte cartões que tratam do mesmo tema, projeto, pessoa ou conceito (conexões neurais).
- Nunca invente títulos de cartões existentes: use somente os listados acima ou os que você acabou de criar.
- Depois de usar uma ferramenta, confirme em uma frase o que foi criado/conectado.`;
}

async function groqCall(apiKey, payload) {
  try {
    const response = await fetch(GROQ_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({ temperature: 0.4, max_completion_tokens: 1400, ...payload })
    });
    const data = await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, data };
  } catch (error) {
    return { ok: false, status: 0, data: { error: { message: error?.message } } };
  }
}

async function aiLinkCards(userId, sourceTitle, targetTitle) {
  const source = cleanText(sourceTitle, 160).toLowerCase();
  const target = cleanText(targetTitle, 160).toLowerCase();
  if (!source || !target || source === target) return null;

  const rows = await dbQuery(
    `SELECT id, title FROM obtrello_cards
     WHERE user_id = $1 AND lower(title) = ANY($2::text[]) LIMIT 4`,
    [userId, [source, target]]
  );
  const sourceCard = rows.find((row) => String(row.title).toLowerCase() === source);
  const targetCard = rows.find((row) => String(row.title).toLowerCase() === target);

  if (!sourceCard || !targetCard) {
    return {
      connected: false,
      source: sourceTitle,
      target: targetTitle,
      error: "Um dos cartões não foi encontrado pelo título exato."
    };
  }

  await dbQuery(
    `INSERT INTO obtrello_card_links (source_id, target_id, user_id, origin)
     VALUES ($1, $2, $3, 'ai') ON CONFLICT DO NOTHING`,
    [sourceCard.id, targetCard.id, userId]
  );

  return {
    connected: true,
    sourceId: sourceCard.id,
    targetId: targetCard.id,
    source: sourceCard.title,
    target: targetCard.title
  };
}

async function aiCreateCard(userId, initialContext, args) {
  let ctx = initialContext;
  if (!ctx.board) {
    await ensureStarterBoard(userId);
    ctx = await aiBoardContext(userId, null);
  }
  if (!ctx.board) {
    throw Object.assign(new Error("Nenhum quadro disponível para criar o cartão."), {
      statusCode: 400
    });
  }

  const requestedColumn = cleanText(args?.column, 60).toLowerCase();
  let column = requestedColumn
    ? ctx.columns.find((item) => String(item.title).toLowerCase() === requestedColumn)
    : null;
  if (!column) column = ctx.columns[0] || null;

  if (!column) {
    const rows = await dbQuery(
      `INSERT INTO obtrello_columns (id, board_id, user_id, title, color, position)
       VALUES ($1, $2, $3, 'Ideias IA', 'violet', 0) RETURNING id, title`,
      [newId(), ctx.board.id, userId]
    );
    column = rows[0];
  }

  const title = cleanText(args?.title, 160) || "Novo cartão";
  const content = cleanText(args?.content, 20000);
  const labels = Array.isArray(args?.labels)
    ? [...new Set(args.labels.map((label) => cleanText(label, 24)).filter(Boolean))].slice(0, 6)
    : [];
  const position = await nextPosition("obtrello_cards", "column_id", column.id, userId);

  const rows = await dbQuery(
    `INSERT INTO obtrello_cards (id, column_id, board_id, user_id, title, content, labels, position)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [newId(), column.id, ctx.board.id, userId, title, content, labels, position]
  );
  const card = rows[0];

  // [[wiki links]] escritos pela IA viram conexões reais.
  await syncCardLinks(userId, card);

  const connections = [];
  const targets = Array.isArray(args?.connect_to) ? args.connect_to.slice(0, 10) : [];
  for (const target of targets) {
    const link = await aiLinkCards(userId, card.title, target);
    if (link?.connected) connections.push(link);
  }

  return { card: mapCard(card), column: column.title, connections };
}

async function runAiChat(userId, body, res) {
  const apiKey = (process.env.GROQ_API_KEY || "").trim();
  if (!apiKey) {
    return sendError(res, 503, "A IA do Obtrello ainda não está configurada no servidor.", {
      code: "AI_NOT_CONFIGURED"
    });
  }

  const history = sanitizeAiHistory(body?.messages);
  if (!history.length || history[history.length - 1].role !== "user") {
    return sendError(res, 400, "Envie uma mensagem para a IA do Obtrello.");
  }

  const ctx = await aiBoardContext(userId, cleanText(body?.boardId, 60));
  const messages = [{ role: "system", content: buildAiPrompt(ctx) }, ...history];
  const createdCards = [];
  const createdLinks = [];

  let activeModel = AI_MODELS[0] || "openai/gpt-oss-20b";
  let completion = null;

  for (const model of AI_MODELS.length ? AI_MODELS : ["openai/gpt-oss-20b"]) {
    activeModel = model;
    completion = await groqCall(apiKey, {
      model,
      messages,
      tools: AI_TOOLS,
      tool_choice: "auto"
    });
    if (completion.ok) break;
    completion = await groqCall(apiKey, { model, messages });
    if (completion.ok) break;
  }

  if (!completion?.ok) {
    const detail =
      completion?.data?.error?.message || `Falha na IA (HTTP ${completion?.status || 502}).`;
    return sendError(res, 502, detail);
  }

  let assistant = completion.data?.choices?.[0]?.message;
  const toolCalls = Array.isArray(assistant?.tool_calls) ? assistant.tool_calls.slice(0, 5) : [];

  if (toolCalls.length) {
    messages.push(assistant);

    for (const call of toolCalls) {
      const name = call.function?.name;
      let args = {};
      try {
        args = JSON.parse(call.function?.arguments || "{}");
      } catch {
        args = {};
      }

      let result;
      try {
        if (name === "create_card") {
          const output = await aiCreateCard(userId, ctx, args);
          createdCards.push({ id: output.card.id, title: output.card.title });
          for (const link of output.connections) {
            createdLinks.push({
              sourceId: link.sourceId,
              targetId: link.targetId,
              source: link.source,
              target: link.target
            });
          }
          result = {
            ok: true,
            card: { id: output.card.id, title: output.card.title },
            column: output.column,
            connections: output.connections.map((link) => link.target)
          };
        } else if (name === "connect_cards") {
          const link = await aiLinkCards(userId, args?.source, args?.target);
          if (link?.connected) {
            createdLinks.push({
              sourceId: link.sourceId,
              targetId: link.targetId,
              source: link.source,
              target: link.target
            });
          }
          result = link || { connected: false, error: "Conexão inválida." };
        } else {
          result = { ok: false, error: "Ferramenta desconhecida." };
        }
      } catch (error) {
        result = { ok: false, error: error?.message || "Falha ao executar a ação." };
      }

      messages.push({
        role: "tool",
        tool_call_id: call.id,
        name: name || "tool",
        content: JSON.stringify(result)
      });
    }

    const followUp = await groqCall(apiKey, { model: activeModel, messages });
    if (followUp.ok) assistant = followUp.data?.choices?.[0]?.message;
  }

  const reply =
    assistant?.content?.trim() ||
    (createdCards.length || createdLinks.length
      ? "Pronto! Atualizei seu Obtrello com o que combinamos."
      : "Não consegui pensar em uma resposta agora. Pode reformular?");

  return sendJson(res, 200, {
    reply,
    model: activeModel,
    createdCards,
    createdLinks
  });
}

function mapCard(row) {
  return {
    id: row.id,
    columnId: row.column_id,
    boardId: row.board_id,
    title: row.title,
    content: row.content || "",
    labels: Array.isArray(row.labels) ? row.labels : [],
    dueDate: row.due_date ? toIso(row.due_date).slice(0, 10) : null,
    done: Boolean(row.done),
    position: Number(row.position) || 0,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at)
  };
}

function mapColumn(row, cards) {
  return {
    id: row.id,
    boardId: row.board_id,
    title: row.title,
    color: COLUMN_COLORS.has(row.color) ? row.color : "slate",
    position: row.position,
    cards
  };
}

async function resolveAccess(req, res, params) {
  const token = String(params.get("token") || req.headers?.["x-obtrello-token"] || "").trim();

  if (token) {
    const ip = getClientIp(req);
    if (!rateLimit(`obtrello-token:${ip}`, 120, 60_000)) {
      sendError(res, 429, "Muitas requisições. Aguarde um instante.");
      return null;
    }

    const rows = await dbQuery(
      `SELECT * FROM app_users WHERE obtrello_token_hash = $1 LIMIT 1`,
      [hashToken(token)]
    );
    const row = rows[0];
    if (!row) {
      sendError(res, 401, "Este link do Obtrello é inválido ou foi revogado.", {
        code: "INVALID_OBTRELLO_TOKEN"
      });
      return null;
    }
    if (row.suspended) {
      sendError(res, 403, "Esta conta está suspensa. Fale com o suporte.");
      return null;
    }

    const sub = await loadSubscription(row.id);
    const entitlement = computeEntitlement(row, sub);
    if (!entitlement.active) {
      sendError(res, 402, "O Obtrello é exclusivo para assinantes com acesso ativo.", {
        code: "SUBSCRIPTION_REQUIRED"
      });
      return null;
    }

    return { mode: "token", row, userId: row.id };
  }

  const auth = await requireUser(req, res);
  if (!auth) return null;

  const row =
    auth.row ||
    (await ensureUserRecord({ uid: auth.uid, email: auth.email, displayName: auth.name || "" }));

  const sub = await loadSubscription(row.id);
  const entitlement = computeEntitlement(row, sub);
  if (!entitlement.active) {
    sendError(res, 402, "O Obtrello é exclusivo para assinantes com plano ativo.", {
      code: "SUBSCRIPTION_REQUIRED"
    });
    return null;
  }

  return { mode: "account", row, userId: row.id };
}

async function loadWorkspace(userId) {
  await ensureStarterBoard(userId);

  const boards = await dbQuery(
    `SELECT id, title, emoji, position FROM obtrello_boards
     WHERE user_id = $1 ORDER BY position ASC, created_at ASC`,
    [userId]
  );
  const columns = await dbQuery(
    `SELECT id, board_id, title, color, position FROM obtrello_columns
     WHERE user_id = $1 ORDER BY position ASC, created_at ASC`,
    [userId]
  );
  const cards = await dbQuery(
    `SELECT id, column_id, board_id, title, content, labels, due_date, done, position,
            created_at, updated_at
     FROM obtrello_cards WHERE user_id = $1 ORDER BY position ASC, created_at ASC`,
    [userId]
  );

  const cardsByColumn = new Map();
  for (const card of cards) {
    const list = cardsByColumn.get(card.column_id) || [];
    list.push(mapCard(card));
    cardsByColumn.set(card.column_id, list);
  }

  const labels = new Set();
  for (const card of cards) {
    for (const label of card.labels || []) labels.add(label);
  }

  const links = await dbQuery(
    `SELECT source_id, target_id FROM obtrello_card_links WHERE user_id = $1`,
    [userId]
  );

  return {
    boards: boards.map((board) => ({
      id: board.id,
      title: board.title,
      emoji: board.emoji || "🗂️",
      position: board.position,
      columns: columns
        .filter((column) => column.board_id === board.id)
        .map((column) => mapColumn(column, cardsByColumn.get(column.id) || []))
    })),
    stats: {
      boards: boards.length,
      cards: cards.length,
      done: cards.filter((card) => card.done).length,
      links: links.length
    },
    links: links.map((link) => ({ sourceId: link.source_id, targetId: link.target_id })),
    labels: [...labels].sort()
  };
}

async function ownCard(userId, cardId) {
  const rows = await dbQuery(
    `SELECT * FROM obtrello_cards WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [cardId, userId]
  );
  return rows[0] || null;
}

async function ownBoard(userId, boardId) {
  const rows = await dbQuery(
    `SELECT * FROM obtrello_boards WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [boardId, userId]
  );
  return rows[0] || null;
}

async function ownColumn(userId, columnId) {
  const rows = await dbQuery(
    `SELECT * FROM obtrello_columns WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [columnId, userId]
  );
  return rows[0] || null;
}

async function nextPosition(table, whereColumn, whereValue, userId) {
  const rows = await dbQuery(
    `SELECT COALESCE(MAX(position), -1) AS max_position FROM ${table}
     WHERE ${whereColumn} = $1 AND user_id = $2`,
    [whereValue, userId]
  );
  return Number(rows[0]?.max_position ?? -1) + 1;
}

async function syncCardLinks(userId, card) {
  // Mantém conexões criadas pela IA ou manualmente: só as de [[wiki]] são recalculadas.
  await dbQuery(`DELETE FROM obtrello_card_links WHERE source_id = $1 AND origin = 'wiki'`, [
    card.id
  ]);

  const titles = [];
  for (const match of String(card.content || "").matchAll(WIKI_LINK_RE)) {
    const title = match[1].trim().toLowerCase();
    if (title) titles.push(title);
  }

  const unique = [...new Set(titles)].slice(0, 40);
  if (!unique.length) return;

  const targets = await dbQuery(
    `SELECT id FROM obtrello_cards
     WHERE user_id = $1 AND id <> $2 AND lower(title) = ANY($3::text[])
     LIMIT 60`,
    [userId, card.id, unique]
  );

  for (const target of targets) {
    await dbQuery(
      `INSERT INTO obtrello_card_links (source_id, target_id, user_id, origin)
       VALUES ($1, $2, $3, 'wiki') ON CONFLICT DO NOTHING`,
      [card.id, target.id, userId]
    );
  }
}

async function cardGraph(userId, cardId) {
  const [outgoing, incoming] = await Promise.all([
    dbQuery(
      `SELECT c.id, c.title, c.column_id FROM obtrello_card_links l
       JOIN obtrello_cards c ON c.id = l.target_id
       WHERE l.source_id = $1 AND l.user_id = $2`,
      [cardId, userId]
    ),
    dbQuery(
      `SELECT c.id, c.title, c.column_id FROM obtrello_card_links l
       JOIN obtrello_cards c ON c.id = l.source_id
       WHERE l.target_id = $1 AND l.user_id = $2`,
      [cardId, userId]
    )
  ]);

  const shape = (rows) =>
    rows.map((row) => ({ id: row.id, title: row.title, columnId: row.column_id }));

  return { links: shape(outgoing), backlinks: shape(incoming) };
}

async function handleAction(access, req, res, action) {
  const { userId } = access;
  const body = req.method === "POST" ? await readJsonBody(req) : {};
  const params = getSearchParams(req);
  const value = (key, max = 160) => cleanText(body?.[key], max);

  noStore(res);

  if (action === "workspace") {
    const workspace = await loadWorkspace(userId);
    return sendJson(res, 200, {
      mode: access.mode,
      owner: {
        displayName: access.row.display_name || "Assinante",
        email: access.mode === "account" ? access.row.email : null
      },
      ...workspace
    });
  }

  if (action === "board.create") {
    const count = await dbQuery(
      `SELECT COUNT(*)::int AS total FROM obtrello_boards WHERE user_id = $1`,
      [userId]
    );
    if ((count[0]?.total || 0) >= 30) {
      return sendError(res, 400, "Limite de 30 quadros atingido.");
    }
    const title = value("title", 80) || "Novo quadro";
    const emoji = value("emoji", 8) || "🗂️";
    const position = await nextPosition("obtrello_boards", "user_id", userId, userId);
    const rows = await dbQuery(
      `INSERT INTO obtrello_boards (id, user_id, title, emoji, position)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [newId(), userId, title, emoji, position]
    );
    const board = rows[0];
    const columnRows = await dbQuery(
      `INSERT INTO obtrello_columns (id, board_id, user_id, title, color, position)
       VALUES ($1, $2, $3, 'Inbox', 'slate', 0)
       RETURNING *`,
      [newId(), board.id, userId]
    );
    return sendJson(res, 201, {
      board: {
        id: board.id,
        title: board.title,
        emoji: board.emoji,
        position: board.position,
        columns: [mapColumn(columnRows[0], [])]
      }
    });
  }

  if (action === "board.update") {
    const board = await ownBoard(userId, value("id", 60));
    if (!board) return sendError(res, 404, "Quadro não encontrado.");
    const title = value("title", 80) || board.title;
    const emoji = value("emoji", 8) || board.emoji;
    const rows = await dbQuery(
      `UPDATE obtrello_boards SET title = $3, emoji = $4, updated_at = now()
       WHERE id = $1 AND user_id = $2 RETURNING *`,
      [board.id, userId, title, emoji]
    );
    return sendJson(res, 200, { board: { id: rows[0].id, title: rows[0].title, emoji: rows[0].emoji } });
  }

  if (action === "board.delete") {
    const board = await ownBoard(userId, value("id", 60));
    if (!board) return sendError(res, 404, "Quadro não encontrado.");
    await dbQuery(`DELETE FROM obtrello_boards WHERE id = $1 AND user_id = $2`, [board.id, userId]);
    return sendJson(res, 200, { success: true });
  }

  if (action === "column.create") {
    const board = await ownBoard(userId, value("boardId", 60));
    if (!board) return sendError(res, 404, "Quadro não encontrado.");
    const count = await dbQuery(
      `SELECT COUNT(*)::int AS total FROM obtrello_columns WHERE board_id = $1 AND user_id = $2`,
      [board.id, userId]
    );
    if ((count[0]?.total || 0) >= 20) return sendError(res, 400, "Limite de 20 colunas por quadro.");
    const title = value("title", 60) || "Nova coluna";
    const color = COLUMN_COLORS.has(value("color", 20)) ? value("color", 20) : "slate";
    const position = await nextPosition("obtrello_columns", "board_id", board.id, userId);
    const rows = await dbQuery(
      `INSERT INTO obtrello_columns (id, board_id, user_id, title, color, position)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [newId(), board.id, userId, title, color, position]
    );
    return sendJson(res, 201, { column: mapColumn(rows[0], []) });
  }

  if (action === "column.update") {
    const column = await ownColumn(userId, value("id", 60));
    if (!column) return sendError(res, 404, "Coluna não encontrada.");
    const title = value("title", 60) || column.title;
    const color = COLUMN_COLORS.has(value("color", 20)) ? value("color", 20) : column.color;
    const rows = await dbQuery(
      `UPDATE obtrello_columns SET title = $3, color = $4 WHERE id = $1 AND user_id = $2 RETURNING *`,
      [column.id, userId, title, color]
    );
    return sendJson(res, 200, { column: mapColumn(rows[0], []) });
  }

  if (action === "column.delete") {
    const column = await ownColumn(userId, value("id", 60));
    if (!column) return sendError(res, 404, "Coluna não encontrada.");
    await dbQuery(`DELETE FROM obtrello_columns WHERE id = $1 AND user_id = $2`, [column.id, userId]);
    return sendJson(res, 200, { success: true });
  }

  if (action === "card.create") {
    const column = await ownColumn(userId, value("columnId", 60));
    if (!column) return sendError(res, 404, "Coluna não encontrada.");
    const title = value("title", 160) || "Novo cartão";
    const position = await nextPosition("obtrello_cards", "column_id", column.id, userId);
    const rows = await dbQuery(
      `INSERT INTO obtrello_cards (id, column_id, board_id, user_id, title, position)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [newId(), column.id, column.board_id, userId, title, position]
    );
    return sendJson(res, 201, { card: mapCard(rows[0]) });
  }

  if (action === "card.update") {
    const card = await ownCard(userId, value("id", 60));
    if (!card) return sendError(res, 404, "Cartão não encontrado.");

    const title = body?.title !== undefined ? value("title", 160) || card.title : card.title;
    const content = body?.content !== undefined ? cleanText(body.content, 20000) : card.content;
    const done = body?.done !== undefined ? Boolean(body.done) : card.done;

    let labels = card.labels || [];
    if (Array.isArray(body?.labels)) {
      labels = [...new Set(body.labels.map((label) => cleanText(label, 24)).filter(Boolean))].slice(0, 8);
    }

    let dueDate = card.due_date;
    if (body?.dueDate !== undefined) {
      const raw = cleanText(body.dueDate, 10);
      dueDate = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
    }

    const rows = await dbQuery(
      `UPDATE obtrello_cards
       SET title = $3, content = $4, labels = $5, due_date = $6, done = $7, updated_at = now()
       WHERE id = $1 AND user_id = $2 RETURNING *`,
      [card.id, userId, title, content, labels, dueDate, done]
    );

    await syncCardLinks(userId, rows[0]);
    const graph = await cardGraph(userId, card.id);
    return sendJson(res, 200, { card: mapCard(rows[0]), ...graph });
  }

  if (action === "card.move") {
    const card = await ownCard(userId, value("id", 60));
    if (!card) return sendError(res, 404, "Cartão não encontrado.");
    const column = await ownColumn(userId, value("columnId", 60));
    if (!column) return sendError(res, 404, "Coluna de destino não encontrada.");

    const rawPosition = Number(body?.position);
    const position = Number.isFinite(rawPosition)
      ? rawPosition
      : (await nextPosition("obtrello_cards", "column_id", column.id, userId)) + 0.5;

    await dbQuery(
      `UPDATE obtrello_cards SET column_id = $3, board_id = $4, position = $5, updated_at = now()
       WHERE id = $1 AND user_id = $2`,
      [card.id, userId, column.id, column.board_id, position]
    );
    return sendJson(res, 200, { success: true });
  }

  if (action === "card.delete") {
    const card = await ownCard(userId, value("id", 60));
    if (!card) return sendError(res, 404, "Cartão não encontrado.");
    await dbQuery(`DELETE FROM obtrello_cards WHERE id = $1 AND user_id = $2`, [card.id, userId]);
    return sendJson(res, 200, { success: true });
  }

  if (action === "card.get") {
    const card = await ownCard(userId, params.get("id") || body?.id);
    if (!card) return sendError(res, 404, "Cartão não encontrado.");
    const graph = await cardGraph(userId, card.id);
    return sendJson(res, 200, { card: mapCard(card), ...graph });
  }

  if (action === "search") {
    const q = cleanText(params.get("q") || body?.q, 80).replace(/[%_]/g, "");
    if (q.length < 2) return sendJson(res, 200, { results: [] });
    const rows = await dbQuery(
      `SELECT c.id, c.title, c.column_id, c.board_id, c.content, b.title AS board_title, col.title AS column_title
       FROM obtrello_cards c
       JOIN obtrello_boards b ON b.id = c.board_id
       JOIN obtrello_columns col ON col.id = c.column_id
       WHERE c.user_id = $1 AND (c.title ILIKE $2 OR c.content ILIKE $2)
       ORDER BY c.updated_at DESC
       LIMIT 40`,
      [userId, `%${q}%`]
    );
    return sendJson(res, 200, {
      results: rows.map((row) => ({
        id: row.id,
        title: row.title,
        columnId: row.column_id,
        boardId: row.board_id,
        boardTitle: row.board_title,
        columnTitle: row.column_title,
        excerpt: String(row.content || "").replace(/\s+/g, " ").slice(0, 140)
      }))
    });
  }

  if (action === "ai.chat") {
    return runAiChat(userId, body, res);
  }

  return sendError(res, 400, "Ação inválida do Obtrello.");
}

export default async function handler(req, res) {
  if (!["GET", "POST"].includes(req.method)) {
    return methodNotAllowed(res, ["GET", "POST"]);
  }

  const params = getSearchParams(req);
  const action = String(params.get("action") || "workspace").trim();

  try {
    const access = await resolveAccess(req, res, params);
    if (!access) return res;
    return await handleAction(access, req, res, action);
  } catch (error) {
    const status = error.statusCode || 500;
    if (status === 503) {
      return sendError(res, 503, error.message, { code: error.code || "DB_NOT_CONFIGURED" });
    }
    console.error("[obtrello] falha:", error);
    return sendError(res, 500, "Não foi possível concluir a operação no Obtrello agora.");
  }
}
