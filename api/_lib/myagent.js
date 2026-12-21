// Integração de registro com o hub myagent (https://www.mikaeldmts.space/api/v1).
// Somente operações de escrita seguras: criar atividade (POST /activities) e
// criar anotação (POST /notes). Nunca apaga nem altera registros existentes.

const DEFAULT_BASE_URL = "https://www.mikaeldmts.space/api/v1";
const SOURCE = "datazeromi-portfolio";
const ALLOWED_PATHS = new Set(["/activities", "/notes"]);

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

function normalizeIsoDate(value) {
  if (!value) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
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
  const isoDue = normalizeIsoDate(dueAt);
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
  world: "Realtime World Analysis (Overthinker)",
  github: "GitHub Dashboard (Overthinker)",
  chat: "Chat de recados do site (canto da tela)"
};

export function describeOrigin(mode) {
  return ORIGIN_LABELS[mode] || "Portfólio datazeromi";
}

// Registra uma solicitação de contato/agendamento feita pelo visitante no
// ecossistema Overthinker do portfólio. Agendamentos viram atividade no hub;
// contatos simples viram anotação. A origem do portfólio vai no registro.
export async function registerPortfolioContact({
  mode = "github",
  kind = "contato",
  name,
  contact,
  subject,
  message,
  preferredDate,
  timeoutMs
}) {
  const cleanName = clampText(name, 80) || "Visitante";
  const cleanContact = clampText(contact, 160) || "não informado";
  const cleanSubject = clampText(subject, 160) || "Contato pelo portfólio";
  const cleanMessage = clampText(message, 700) || "Sem resumo informado.";
  const origin = describeOrigin(mode);
  const isScheduling = kind === "agendamento";
  const isoDate = normalizeIsoDate(preferredDate);

  const details = [
    `Origem: ${origin}`,
    `Nome: ${cleanName}`,
    `Contato: ${cleanContact}`,
    `Assunto: ${cleanSubject}`,
    isoDate ? `Data preferida: ${isoDate}` : null,
    `Resumo: ${cleanMessage}`,
    "Registrado automaticamente pelo Overthinker do portfólio datazeromi."
  ]
    .filter(Boolean)
    .join("\n");

  if (isScheduling) {
    return createMyagentActivity({
      title: `Agendamento — ${cleanName} (via portfólio)`,
      description: details,
      priority: isoDate ? "alta" : "media",
      dueAt: isoDate,
      timeoutMs
    });
  }

  return createMyagentNote({
    title: `Contato via portfólio — ${cleanName}`,
    body: details,
    timeoutMs
  });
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
    "Responder pelo próprio chat do site ou pelo Overthinker completo (myagent)."
  ].join("\n");

  return createMyagentNote({
    title: `Mensagem do site — ${cleanName}`,
    body,
    timeoutMs: 5000
  });
}
