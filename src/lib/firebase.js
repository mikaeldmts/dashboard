// Camada de dados do chat do visitante (recados e presença).
// O armazenamento é o Neon PostgreSQL (via /api/chat). O nome do arquivo é
// legado do Firebase; nenhum SDK do Firebase é usado aqui nem no painel admin
// (o login do painel usa cookie de sessão via /api/admin-console).

export const DEFAULT_SEND_TIMEOUT_MS = 10_000;
export const PRESENCE_INTERVAL_MS = 25_000;
export const THREAD_POLL_INTERVAL_MS = 9_000;

const PRESENCE_SESSION_KEY = "presence_session_id";

export function buildChatId(nome, nowMs = Date.now()) {
  const cleanName = String(nome || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
  return `${cleanName}_${nowMs}`;
}

function toTimestampMs(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") {
    const ms = value.toDate().getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value.toMillis === "function") {
    const ms = value.toMillis();
    return Number.isFinite(ms) ? ms : null;
  }
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

function extractChatIdTimestampMs(chatId) {
  if (typeof chatId !== "string") return null;
  const match = /_(\d{10,16})$/.exec(chatId.trim());
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function resolveDocTimestampMs(docItem) {
  const directMs = toTimestampMs(docItem?.hora);
  if (directMs !== null) return directMs;
  const chatIdMs = extractChatIdTimestampMs(docItem?.chat_id);
  if (chatIdMs !== null) return chatIdMs;
  return Number.MAX_SAFE_INTEGER;
}

async function postChatAction(action, payload) {
  const response = await fetch(`/api/chat?action=${encodeURIComponent(action)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || `Falha na operação (${response.status})`);
  }
  return data;
}

export async function sendVisitorMessage(nome, mensagem, options = {}) {
  const trimmedName = String(nome || "").trim();
  const trimmedMessage = String(mensagem || "").trim();
  const timeoutMs =
    Number.isFinite(options?.timeoutMs) && options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_SEND_TIMEOUT_MS;

  if (!trimmedName || !trimmedMessage) {
    return {
      success: false,
      error: "Preencha nome e mensagem."
    };
  }

  let timeoutId = null;
  try {
    const payload = { nome: trimmedName, mensagem: trimmedMessage };

    const writePromise =
      typeof options?.writeMessageFn === "function"
        ? options.writeMessageFn(payload)
        : postChatAction("message", payload);

    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error("Tempo esgotado ao enviar mensagem. Verifique sua conexão e tente novamente."));
      }, timeoutMs);
    });

    const result = await Promise.race([writePromise, timeoutPromise]);

    return {
      success: true,
      messageId: result?.messageId || result?.id || null,
      chatId: result?.chatId || buildChatId(trimmedName)
    };
  } catch (error) {
    return {
      success: false,
      error: error?.message || "Erro ao enviar mensagem."
    };
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
  }
}

export function normalizeVisitorThread(docs, visitorName) {
  const targetName = String(visitorName || "").trim().toLowerCase();
  if (!targetName || !Array.isArray(docs)) return [];

  const seenDocIds = new Set();
  const matchingDocs = [];

  for (const item of docs) {
    if (!item) continue;
    const docId = item.id ? String(item.id) : null;
    if (docId) {
      if (seenDocIds.has(docId)) continue;
      seenDocIds.add(docId);
    }
    if (String(item.nome || "").trim().toLowerCase() === targetName) {
      matchingDocs.push(item);
    }
  }

  matchingDocs.sort((a, b) => resolveDocTimestampMs(a) - resolveDocTimestampMs(b));

  const thread = [];

  for (const docItem of matchingDocs) {
    const sentAtMs = resolveDocTimestampMs(docItem);
    const trimmedMessage = typeof docItem.mensagem === "string" ? docItem.mensagem.trim() : "";
    if (trimmedMessage) {
      thread.push({
        id: `${docItem.id}:user`,
        docId: docItem.id,
        chatId: docItem.chat_id || null,
        type: "user",
        text: docItem.mensagem,
        timestampMs: sentAtMs
      });
    }

    const trimmedReply = typeof docItem.resposta === "string" ? docItem.resposta.trim() : "";
    if (docItem.respondido && trimmedReply) {
      const replyAtMs = toTimestampMs(docItem.horaResposta);
      thread.push({
        id: `${docItem.id}:admin`,
        docId: docItem.id,
        chatId: docItem.chat_id || null,
        type: "admin",
        text: docItem.resposta,
        timestampMs: replyAtMs !== null ? replyAtMs : sentAtMs + 1
      });
    }
  }

  return thread;
}

export function subscribeVisitorMessages(nome, onMessages, onError) {
  const targetName = String(nome || "").trim();
  if (!targetName || typeof window === "undefined") {
    return () => {};
  }

  let cancelled = false;
  let timerId = null;

  const load = async () => {
    try {
      const response = await fetch(
        `/api/chat?action=thread&name=${encodeURIComponent(targetName)}`,
        { headers: { Accept: "application/json" }, cache: "no-store" }
      );
      if (!response.ok) {
        throw new Error(`Falha ao carregar mensagens (${response.status})`);
      }
      const data = await response.json();
      if (cancelled) return;
      onMessages(normalizeVisitorThread(Array.isArray(data?.messages) ? data.messages : [], targetName));
    } catch (error) {
      if (!cancelled && typeof onError === "function") {
        onError(error);
      }
    } finally {
      if (!cancelled) {
        timerId = window.setTimeout(load, THREAD_POLL_INTERVAL_MS);
      }
    }
  };

  load();

  return () => {
    cancelled = true;
    if (timerId) window.clearTimeout(timerId);
  };
}

function readPresenceSessionId() {
  try {
    const stored = window.sessionStorage.getItem(PRESENCE_SESSION_KEY);
    if (stored) return stored;
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `s_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(PRESENCE_SESSION_KEY, generated);
    return generated;
  } catch {
    return `s_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

// Heartbeat de presença consumido pela métrica "online agora" do painel admin.
export function startPresenceTracking() {
  if (typeof window === "undefined") return () => {};

  const sessionId = readPresenceSessionId();

  const heartbeat = () => {
    postChatAction("presence", { sessionId, viewport: window.innerWidth }).catch(() => {});
  };

  heartbeat();
  const intervalId = window.setInterval(heartbeat, PRESENCE_INTERVAL_MS);

  const stop = () => {
    window.clearInterval(intervalId);
    window.removeEventListener("pagehide", stop);
    try {
      const blob = new Blob([JSON.stringify({ sessionId })], { type: "application/json" });
      if (navigator.sendBeacon && navigator.sendBeacon("/api/chat?action=leave", blob)) {
        return;
      }
    } catch {
      // fallback abaixo
    }
    postChatAction("leave", { sessionId }).catch(() => {});
  };

  window.addEventListener("pagehide", stop);
  return stop;
}

// Registra a pergunta feita ao Leak (alimenta o painel admin).
export async function logLeakQuestion({ mode = "github", question } = {}) {
  const pergunta = String(question || "").trim().slice(0, 800);
  if (!pergunta) return { success: false, error: "Pergunta vazia." };

  try {
    await postChatAction("question", {
      pergunta,
      modo: mode === "world" ? "world" : "github",
      sessao: readPresenceSessionId()
    });
    return { success: true };
  } catch {
    return { success: false };
  }
}
