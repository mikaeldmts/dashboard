// Integração de registro com o hub myagent (https://www.myecosystem.space/api/v1).
// Somente operações de escrita seguras: criar atividade (POST /activities) e
// criar anotação (POST /notes). Nunca apaga nem altera registros existentes.

const DEFAULT_BASE_URL = "https://www.myecosystem.space/api/v1";
const SOURCE = "dashboard/datazeromi";
const ALLOWED_PATHS = new Set(["/activities", "/notes"]);

// Fuso do Mikael: todo horário sem offset é lido como Fortaleza (UTC-3).
const FORTALEZA_OFFSET = "-03:00";

function getMyagentBaseUrl() {
  const configured = String(process.env.MYAGENT_API_URL || "").trim();
  return (configured || DEFAULT_BASE_URL).replace(/\/+$/, "");
}

export function getMyagentApiKey() {
  return String(process.env.MYAGENT_API_KEY || "").trim();
}

export function isMyagentConfigured() {
  return Boolean(getMyagentApiKey());
}

function clampText(value, maxLength) {
  return String(value ?? "")
    .replace(/\u0000/g, "")
    .trim()
    .slice(0, maxLength);
}

/**
 * Lê um ISO 8601 como horário de Fortaleza (UTC-3) quando não há offset.
 * Valores com Z ou +hh:mm/-hh:mm mantêm o offset informado.
 */
export function parseLeakDate(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  let parsed = raw.replace(" ", "T");
  const hasOffset = /(?:z|[+-]\d{2}:?\d{2})$/i.test(parsed);
  if (!hasOffset) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(parsed)) parsed = `${parsed}T00:00:00${FORTALEZA_OFFSET}`;
    else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(parsed)) {
      parsed = `${parsed}${FORTALEZA_OFFSET}`;
    }
  }
  const date = new Date(parsed);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

async function postToMyagent(path, payload, { timeoutMs = 8000 } = {}) {
  const apiKey = getMyagentApiKey();
  if (!apiKey) {
    return { ok: false, error: "MYAGENT_API_KEY não configurada no servidor." };
  }
  if (!ALLOWED_PATHS.has(path)) {
    return { ok: false, error: "Operação não permitida na API do myagent." };
  }

  try {
    const response = await fetch(`${getMyagentBaseUrl()}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs)
    });

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error:
          data?.error?.message ||
          data?.error ||
          data?.message ||
          `Falha na API do myagent (HTTP ${response.status}).`
      };
    }

    const id =
      data?.id ||
      data?.activity?.id ||
      data?.note?.id ||
      data?.data?.id ||
      null;
    return { ok: true, id, status: response.status };
  } catch (error) {
    return {
      ok: false,
      error:
        error?.name === "TimeoutError"
          ? "Tempo esgotado ao registrar no myagent."
          : "Não foi possível conectar à API do myagent."
    };
  }
}

export async function createMyagentActivity({
  title,
  description,
  priority = "media",
  dueAt = null,
  source = SOURCE,
  timeoutMs
}) {
  const cleanTitle = clampText(title, 200);
  if (!cleanTitle) return { ok: false, error: "Título da atividade vazio." };
  const cleanPriority = ["alta", "media", "baixa"].includes(priority) ? priority : "media";
  const payload = {
    title: cleanTitle,
    description: clampText(description, 2000),
    priority: cleanPriority,
    source: clampText(source, 80) || SOURCE
  };
  const isoDue = dueAt ? parseLeakDate(dueAt) : null;
  if (isoDue) payload.due_at = isoDue;

  const result = await postToMyagent("/activities", payload, { timeoutMs });
  return result.ok ? { ...result, kind: "atividade" } : result;
}

export async function createMyagentNote({ title, body, source = SOURCE, timeoutMs }) {
  const cleanTitle = clampText(title, 200);
  if (!cleanTitle) return { ok: false, error: "Título da anotação vazio." };
  const payload = {
    title: cleanTitle,
    body: clampText(body, 8000),
    source: clampText(source, 80) || SOURCE
  };
  const result = await postToMyagent("/notes", payload, { timeoutMs });
  return result.ok ? { ...result, kind: "anotacao" } : result;
}

const ORIGIN_LABELS = {
  world: "Leak — Realtime World Analysis (dashboard/datazeromi)",
  github: "Leak — GitHub Dashboard (dashboard/datazeromi)",
  chat: "Chat de recados do site (dashboard/datazeromi)"
};

export function describeOrigin(mode) {
  return ORIGIN_LABELS[mode] || "Leak — portfólio datazeromi (dashboard/datazeromi)";
}

// Formata o prazo em pt-BR no horário de Fortaleza (America/Fortaleza, UTC-3),
// como nas anotações e atividades do hub myagent.
const FMT_FORTALEZA = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Fortaleza",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false
});

export function labelFortaleza(isoValue) {
  if (!isoValue) return "não informado";
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) return "não informado";
  return FMT_FORTALEZA.format(date).replace(",", "");
}

const CONVERSATION_TYPES = ["agendamento", "entrevista", "mensagem", "outro"];

function buildConversationNoteBody({
  origin,
  who,
  contact,
  tipo,
  assunto,
  whenIso,
  resumo,
  transcript
}) {
  const whenLabel = whenIso ? `${labelFortaleza(whenIso)} (horário de Fortaleza)` : "não informado";
  return [
    `Origem: ${origin}`,
    `Nome: ${who}`,
    `Contato: ${contact || "não informado"}`,
    `Tipo: ${tipo}`,
    `Assunto: ${assunto}`,
    `Quando: ${whenLabel}`,
    "",
    "Resumo:",
    resumo,
    "",
    "Conversa:",
    transcript || "(sem histórico)",
    "",
    "Registrado automaticamente pelo Leak, meu agente para assuntos simples (meu portfólio datazeromi, origem dashboard/datazeromi)."
  ]
    .join("\n")
    .slice(0, 8000);
}

// Registra a conversa do visitante como o Leak faz no myagent: grava a
// conversa nas anotações do hub (origem "leak") e, quando for agendamento ou
// entrevista, marca também o horário pedido na agenda do Mikael. Sem resumo,
// nada é registrado. Nome e contato são opcionais, como no myagent.
export async function registerLeakConversation({
  mode = "github",
  kind = "outro",
  name,
  contact,
  subject,
  summary,
  when,
  priority,
  transcript,
  timeoutMs
}) {
  const resumo = clampText(summary, 3000);
  if (resumo.length < 5) {
    return {
      ok: false,
      code: "missing_summary",
      error: "Informe o resumo da conversa."
    };
  }

  const cleanName = clampText(name, 120);
  const cleanContact = clampText(contact, 200);
  const cleanSubject = clampText(subject, 160) || "Contato de visitante";
  const tipo = CONVERSATION_TYPES.includes(kind) ? kind : "outro";
  const whenIso = when ? parseLeakDate(when) : null;
  const who = cleanName || "Visitante";
  const origin = describeOrigin(mode);

  const noteTitle = clampText(`Conversa com ${who} — ${cleanSubject}`, 200);
  const noteBody = buildConversationNoteBody({
    origin,
    who,
    contact: cleanContact,
    tipo,
    assunto: cleanSubject,
    whenIso,
    resumo,
    transcript
  });

  const note = await createMyagentNote({ title: noteTitle, body: noteBody, timeoutMs });
  if (!note.ok) return note;

  let activity = null;
  if (tipo === "agendamento" || tipo === "entrevista") {
    const label = tipo === "entrevista" ? "Entrevista" : "Agendamento";
    const activityTitle = clampText(`${label} com ${who} — ${cleanSubject}`, 200);
    const cleanPriority = ["alta", "media", "baixa"].includes(priority)
      ? priority
      : tipo === "entrevista"
        ? "alta"
        : "media";
    const whenLabel = whenIso ? `${labelFortaleza(whenIso)} (horário de Fortaleza)` : "não informado";
    const description = clampText(
      [
        `Origem: ${origin}`,
        "Pedido feito pelo Leak a um visitante.",
        `Contato: ${cleanContact || "não informado"}`,
        `Quando: ${whenLabel}`,
        "",
        resumo
      ].join("\n"),
      2000
    );
    const createdActivity = await createMyagentActivity({
      title: activityTitle,
      description,
      priority: cleanPriority,
      dueAt: whenIso,
      timeoutMs
    });
    if (createdActivity.ok) {
      activity = { id: createdActivity.id, title: activityTitle };
    }
  }

  return {
    ok: true,
    kind: "registro",
    id: note.id,
    title: noteTitle,
    activity
  };
}

// Registra no hub uma mensagem enviada pelo chat de recados do canto da tela.
export async function registerVisitorMessage({ name, message }) {
  const cleanName = clampText(name, 80) || "Visitante";
  const cleanMessage = clampText(message, 500);
  if (!cleanMessage) return { ok: false, error: "Mensagem vazia." };

  const body = [
    `Origem: ${describeOrigin("chat")}`,
    `Nome: ${cleanName}`,
    `Mensagem: ${cleanMessage}`,
    "Responder pelo próprio chat do site ou pelo Leak (myagent)."
  ].join("\n");

  return createMyagentNote({
    title: `Mensagem do site — ${cleanName}`,
    body,
    timeoutMs: 5000
  });
}

// Registra no hub quando a Muza chama o Mikael (@mikael) numa thread do Leak.
export async function registerMuzaEscalation({
  threadId,
  visitorName,
  mode = "github",
  language = "pt",
  contact,
  summary,
  transcript,
  timeoutMs
}) {
  const who = clampText(visitorName, 120) || "Visitante";
  const cleanContact = clampText(contact, 200);
  const cleanSummary = clampText(summary, 2000);
  const body = [
    "Origem: Muza — dashboard/datazeromi (via Leak)",
    `Thread: ${cleanTextSafe(threadId, 80) || "não informado"}`,
    `Nome: ${who}`,
    `Contato: ${cleanContact || "não informado"}`,
    `Modo do chat: ${mode === "world" ? "world" : "github"}`,
    `Idioma: ${language === "en" ? "en" : "pt"}`,
    cleanSummary ? `Resumo: ${cleanSummary}` : null,
    "",
    "Conversa:",
    transcript || "(sem histórico)",
    "",
    "Registrado automaticamente pela Muza, minha agente para assuntos complexos, ao me chamar (@mikael) no chat do meu portfólio (dashboard/datazeromi)."
  ]
    .filter((line) => line !== null)
    .join("\n")
    .slice(0, 8000);

  return createMyagentNote({
    title: `A Muza me chamou — ${who}`,
    body,
    source: SOURCE,
    timeoutMs
  });
}

function cleanTextSafe(value, maxLength) {
  return String(value ?? "")
    .replace(/\u0000/g, "")
    .trim()
    .slice(0, maxLength);
}
