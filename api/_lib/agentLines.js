// Geração em lote das falas dos balões do agente (Leak/Muza) via Groq.
// Mesma chave e mesma família de modelos já usadas em api/leak.js e
// api/world-intel.js. A chave fica só no servidor.

export const BATCH_SIZE = 24;
export const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 horas
export const REQUEST_TIMEOUT_MS = 10_000;
export const MIN_VALID_LINES = 8;
export const FAILURE_COOLDOWN_MS = 60_000;
export const GENERATION_LIMIT = 4;
export const GENERATION_WINDOW_MS = 10 * 60 * 1000;

const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const FALLBACK_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"];

const DESTINATIONS = {
  pt: [
    "projetos demo online (My Projects: 6Point e Toca do Coelho)",
    "My Streaming (meus vídeos, uploads e textos)",
    "a página \"Como eu trabalho\" (o meu método em cinco etapas e o compromisso de 30 dias)",
    "a página \"Proposta comercial\" (como eu contrato, sem preço fechado)",
    "contato e MyAgent (onde os meus agentes atendem e podem me chamar em tempo real)",
    "o World Analysis (o meu observatório em tempo real)",
    "o GitHub Dashboard (o meu perfil ao vivo)",
    "as boas-vindas (a sala principal do observatório)"
  ],
  en: [
    "live demo projects (My Projects: 6Point and Toca do Coelho)",
    "My Streaming (my videos, uploads and texts)",
    "the \"How I work\" page (my five-step method and the 30-day commitment)",
    "the \"Commercial proposal\" page (how I hire, with no fixed price)",
    "contact and MyAgent (where my agents answer and can call me in real time)",
    "World Analysis (my real-time observatory)",
    "the GitHub Dashboard (my live profile)",
    "the welcome page (the main room of the observatory)"
  ]
};

const BANNED_PATTERN = /nb professional|a agente do mikael|agente do mikael|mikael's agent/i;

function buildMessages(lang) {
  const isPt = lang === "pt";
  const destinations = (DESTINATIONS[lang] || DESTINATIONS.pt).map((item, index) => `${index + 1}. ${item}`).join("\n");
  const system = isPt
    ? [
        "Você é um dos meus agentes de IA (Leak ou Muza) falando com um visitante do meu portfólio, o datazeromi.",
        "Fale sempre em primeira pessoa, como agente do Mikael: \"eu deixei...\", \"meus projetos\", \"minha agente\", \"meu observatório\".",
        "Nunca diga \"a agente do Mikael\" nem fale de você em terceira pessoa.",
        "Tom esperto, leve e acolhedor, como um guia de cinema que conhece o lugar.",
        "Cada fala tem 1 ou 2 frases curtas (até 110 caracteres), sem repetição dentro do lote.",
        "Não invente número, cliente, preço, desconto, prazo, depoimento, resultado nem promessa.",
        "Não cite NB Professional. Não use emojis, hashtags, markdown, aspas decorativas ou listas.",
        "Responda apenas com JSON válido no formato {\"lines\": [\"...\"]}."
      ].join(" ")
    : [
        "You are one of my AI agents (Leak or Muza) talking to a visitor of my portfolio, datazeromi.",
        "Always speak in the first person, as Mikael's agent: \"I left...\", \"my projects\", \"my agent\", \"my observatory\".",
        "Never say \"Mikael's agent\" in the third person; speak as the agent itself.",
        "Witty, light and welcoming tone, like a cinema guide who knows the place.",
        "Each line has 1 or 2 short sentences (up to 110 characters), with no repetition inside the batch.",
        "Do not invent numbers, clients, prices, discounts, deadlines, testimonials, results or promises.",
        "Do not mention NB Professional. Do not use emojis, hashtags, markdown, decorative quotes or lists.",
        "Reply only with valid JSON in the format {\"lines\": [\"...\"]}."
      ].join(" ");
  const user = isPt
    ? `Gere ${BATCH_SIZE} falas diferentes em português do Brasil, cada uma guiando o visitante para um destes lugares:\n${destinations}\n\nDistribua as falas entre os destinos. Não repita a mesma ideia com outras palavras. Devolva {"lines": [...]} com exatamente ${BATCH_SIZE} itens.`
    : `Generate ${BATCH_SIZE} different lines in English, each guiding the visitor to one of these places:\n${destinations}\n\nSpread the lines across the destinations. Do not repeat the same idea in other words. Return {"lines": [...]} with exactly ${BATCH_SIZE} items.`;
  return [
    { role: "system", content: system },
    { role: "user", content: user }
  ];
}

function extractJson(text) {
  const cleaned = String(text || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    // tenta recortar o primeiro objeto/array JSON da resposta
  }
  const start = cleaned.search(/[[{]/);
  if (start === -1) return null;
  const end = Math.max(cleaned.lastIndexOf("}"), cleaned.lastIndexOf("]"));
  if (end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

export function normalizeGeneratedLines(raw, limit = BATCH_SIZE) {
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.lines) ? raw.lines : [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (typeof item !== "string") continue;
    const line = item
      .replace(/^[\s"'`*\-•]+|[\s"'`*]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (line.length < 12 || line.length > 160) continue;
    if (BANNED_PATTERN.test(line)) continue;
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(line);
    if (out.length >= limit) break;
  }
  return out;
}

function resolveModels() {
  const configured = String(process.env.GROQ_MODEL || "").trim();
  return [...new Set([configured, ...FALLBACK_MODELS].filter(Boolean))];
}

async function askGroq({ apiKey, model, messages, timeoutMs, fetchImpl }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const payload = {
      model,
      messages,
      temperature: 0.9,
      max_completion_tokens: 1500
    };
    if (model.startsWith("openai/gpt-oss-")) payload.reasoning_effort = "low";
    const response = await fetchImpl(GROQ_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) return [];
    const content = data?.choices?.[0]?.message?.content;
    return normalizeGeneratedLines(extractJson(content));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/** Uma chamada lógica à Groq gera o lote inteiro (com troca de modelo só em falha). */
export async function generateAgentLines(lang, options = {}) {
  const apiKey = String(options.apiKey ?? process.env.GROQ_API_KEY ?? "").trim();
  if (!apiKey) return [];
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== "function") return [];

  const deadline = Date.now() + REQUEST_TIMEOUT_MS;
  const messages = buildMessages(lang === "en" ? "en" : "pt");
  for (const model of resolveModels()) {
    const remaining = deadline - Date.now();
    if (remaining < 1500) break;
    const lines = await askGroq({
      apiKey,
      model,
      messages,
      timeoutMs: remaining,
      fetchImpl
    });
    if (lines.length >= MIN_VALID_LINES) return lines;
  }
  return [];
}

// Cache em memória por instância (visitantes diferentes na mesma função
// reaproveitam o lote). O CDN da Vercel cacheia junto pela resposta pública.
const batchCache = new Map();
const negativeUntil = new Map();
const inflight = new Map();
let generationWindow = { start: 0, count: 0 };

export function getCachedAgentLines(lang, now = Date.now()) {
  const entry = batchCache.get(lang);
  if (!entry) return null;
  if (entry.expiresAt <= now) {
    batchCache.delete(lang);
    return null;
  }
  return { lang, lines: entry.lines, expiresAt: entry.expiresAt, cached: true };
}

export function setCachedAgentLines(lang, lines, now = Date.now()) {
  const entry = { lines, expiresAt: now + CACHE_TTL_MS };
  batchCache.set(lang, entry);
  return entry;
}

export function resetAgentLinesCache() {
  batchCache.clear();
  negativeUntil.clear();
  inflight.clear();
  generationWindow = { start: 0, count: 0 };
}

/** Limpa só o lote (e o cooldown), sem zerar o orçamento de chamadas à Groq. */
export function clearAgentLinesBatchCache() {
  batchCache.clear();
  negativeUntil.clear();
}

function allowGeneration(now) {
  if (!generationWindow.start || now - generationWindow.start >= GENERATION_WINDOW_MS) {
    generationWindow = { start: now, count: 1 };
    return true;
  }
  if (generationWindow.count >= GENERATION_LIMIT) return false;
  generationWindow.count += 1;
  return true;
}

export async function getAgentLinesBatch(lang, options = {}) {
  const normalized = lang === "en" ? "en" : "pt";
  const now = options.now ?? Date.now();
  const hit = getCachedAgentLines(normalized, now);
  if (hit) return { ...hit, generated: false };

  if ((negativeUntil.get(normalized) || 0) > now) return null;

  const pending = inflight.get(normalized);
  if (pending) return pending;

  if (!allowGeneration(now)) return null;

  const job = (async () => {
    const lines = await generateAgentLines(normalized, options);
    if (!lines.length) {
      negativeUntil.set(normalized, now + FAILURE_COOLDOWN_MS);
      return null;
    }
    negativeUntil.delete(normalized);
    const entry = setCachedAgentLines(normalized, lines, now);
    return { lang: normalized, lines, expiresAt: entry.expiresAt, cached: false, generated: true };
  })();

  inflight.set(normalized, job);
  try {
    return await job;
  } finally {
    if (inflight.get(normalized) === job) inflight.delete(normalized);
  }
}
