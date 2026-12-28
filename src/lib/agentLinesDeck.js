// Baralho local dos balões do agente: guarda um lote de falas geradas em
// lote (memória + localStorage com validade) e entrega uma fala por vez.
// Quando o lote acaba ou expira, busca outro. Falha nunca quebra o balão:
// take() devolve null e quem chama usa os textos fixos atuais.

export const AGENT_LINES_CLIENT_TTL_MS = 3 * 60 * 60 * 1000; // 3 horas
export const AGENT_LINES_RETRY_MS = 60_000; // espera após falha antes de tentar de novo
export const AGENT_LINES_STORAGE_PREFIX = "datazeromi.agentLines.v1.";
export const AGENT_LINES_MIN_LINES = 4;

function defaultStorage() {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function normalizeLines(raw, limit = 40) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const line = item.replace(/\s+/g, " ").trim();
    if (line.length < 8 || line.length > 220) continue;
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(line);
    if (out.length >= limit) break;
  }
  return out;
}

function readStored(storage, lang, now, ttlMs) {
  if (!storage || typeof storage.getItem !== "function") return null;
  try {
    const raw = storage.getItem(`${AGENT_LINES_STORAGE_PREFIX}${lang}`);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.lang !== lang || !Array.isArray(data.lines)) return null;
    const lines = normalizeLines(data.lines);
    const expiresAt = Number(data.expiresAt);
    const cursor = Number.isInteger(data.cursor) ? data.cursor : 0;
    if (!lines.length || !Number.isFinite(expiresAt) || expiresAt <= now) return null;
    if (expiresAt > now + ttlMs + 60_000) return null; // validade maior que o combinado
    return {
      lang,
      lines,
      cursor: Math.max(0, Math.min(cursor, lines.length)),
      expiresAt
    };
  } catch {
    return null;
  }
}

export function createAgentLinesDeck({
  lang = "pt",
  fetchImpl,
  storage = defaultStorage(),
  now = () => Date.now(),
  ttlMs = AGENT_LINES_CLIENT_TTL_MS,
  retryDelayMs = AGENT_LINES_RETRY_MS,
  endpoint = "/api/agent-lines"
} = {}) {
  const storageKey = `${AGENT_LINES_STORAGE_PREFIX}${lang}`;
  let batch = readStored(storage, lang, now(), ttlMs);
  let inFlight = null;
  let lastFailureAt = 0;

  const hasRemaining = (candidate) =>
    Boolean(
      candidate &&
        candidate.lines.length &&
        candidate.cursor < candidate.lines.length &&
        now() < candidate.expiresAt
    );

  function persist() {
    if (!storage || typeof storage.setItem !== "function" || !batch) return;
    try {
      storage.setItem(storageKey, JSON.stringify(batch));
    } catch {
      // storage cheio ou bloqueado: segue só com a memória
    }
  }

  function clearStored() {
    if (!storage || typeof storage.removeItem !== "function") return;
    try {
      storage.removeItem(storageKey);
    } catch {
      // ignora
    }
  }

  function prefetch() {
    if (inFlight) return inFlight;
    if (hasRemaining(batch)) return Promise.resolve(batch.lines);
    const nowMs = now();
    if (lastFailureAt && nowMs - lastFailureAt < retryDelayMs) return Promise.resolve(null);

    const fetcher =
      fetchImpl || (typeof globalThis.fetch === "function" ? globalThis.fetch.bind(globalThis) : null);
    if (!fetcher) {
      lastFailureAt = nowMs;
      return Promise.resolve(null);
    }

    inFlight = (async () => {
      try {
        const response = await fetcher(`${endpoint}?lang=${encodeURIComponent(lang)}`, {
          headers: { Accept: "application/json" }
        });
        if (!response?.ok) throw new Error(`agent-lines ${response?.status || "error"}`);
        const data = await response.json();
        const lines = normalizeLines(data?.lines);
        if (lines.length < AGENT_LINES_MIN_LINES) throw new Error("empty batch");
        batch = {
          lang,
          lines,
          cursor: 0,
          expiresAt: now() + ttlMs,
          savedAt: now()
        };
        persist();
        return lines;
      } catch {
        lastFailureAt = now();
        return null;
      } finally {
        inFlight = null;
      }
    })();
    return inFlight;
  }

  function take() {
    if (!hasRemaining(batch)) {
      if (batch && now() >= batch.expiresAt) clearStored();
      const stored = readStored(storage, lang, now(), ttlMs);
      batch = hasRemaining(stored) ? stored : null;
    }
    if (!hasRemaining(batch)) {
      if (!batch) prefetch();
      return null;
    }
    const line = batch.lines[batch.cursor];
    batch.cursor += 1;
    persist();
    if (batch.cursor >= batch.lines.length) prefetch(); // lote acabou: já busca o próximo
    return line;
  }

  function remaining() {
    if (!hasRemaining(batch)) return 0;
    return batch.lines.length - batch.cursor;
  }

  return {
    lang,
    take,
    prefetch,
    remaining,
    get batch() {
      return batch;
    }
  };
}
