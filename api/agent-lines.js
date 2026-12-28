import {
  getSearchParams,
  methodNotAllowed,
  noStore,
  rateLimit,
  sendError,
  sendJson
} from "./_lib/http.js";
import { CACHE_TTL_MS, getAgentLinesBatch } from "./_lib/agentLines.js";

export const AGENT_LINES_IP_LIMIT = 8;
export const AGENT_LINES_IP_WINDOW_MS = 10 * 60 * 1000;

// IP visto pela Vercel. x-real-ip não é prefixável pelo cliente; o primeiro
// x-forwarded-for fica como fallback dos testes e do dev local.
function clientIp(req) {
  const real = req.headers?.["x-real-ip"];
  const raw = Array.isArray(real) ? real[0] : real;
  const ip = String(raw || "").split(",")[0].trim();
  if (ip) return ip;
  const forwarded = req.headers?.["x-forwarded-for"];
  const forwardedRaw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return String(forwardedRaw || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
}

// GET /api/agent-lines?lang=pt|en
// Devolve um lote de falas curtas para os balões do agente. O lote é gerado
// uma vez na Groq, fica em cache por 6 horas na função e no CDN da Vercel.
// Cada IP tem uma janela curta; a instância também limita gerações novas,
// deduplica chamadas simultâneas e segura falha da Groq por um minuto.
// Em falha, limite ou demora responde 429/503 sem cache; o front cai
// silenciosamente para os textos fixos. A chave da Groq não sai da função.
export default async function handler(req, res) {
  if (req.method !== "GET") return methodNotAllowed(res, ["GET"]);

  const params = getSearchParams(req);
  const rawLang = params.get("lang");
  const lang = rawLang ? (String(rawLang).toLowerCase().startsWith("pt") ? "pt" : "en") : "pt";

  if (!rateLimit(`agent-lines:${clientIp(req)}`, AGENT_LINES_IP_LIMIT, AGENT_LINES_IP_WINDOW_MS)) {
    noStore(res);
    return sendError(res, 429, "Muitas requisições. Tente de novo em instantes.");
  }

  const batch = await getAgentLinesBatch(lang);
  if (!batch) {
    noStore(res);
    return sendError(res, 503, "Gerador de falas indisponível no momento.");
  }

  const seconds = Math.floor(CACHE_TTL_MS / 1000);
  res.setHeader(
    "Cache-Control",
    `public, s-maxage=${seconds}, stale-while-revalidate=${seconds * 2}`
  );

  return sendJson(res, 200, {
    lang: batch.lang,
    lines: batch.lines,
    count: batch.lines.length,
    cached: Boolean(batch.cached),
    expiresAt: new Date(batch.expiresAt).toISOString()
  });
}