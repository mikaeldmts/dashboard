import {
  getClientIp,
  getSearchParams,
  methodNotAllowed,
  noStore,
  rateLimit,
  sendError,
  sendJson
} from "./_lib/http.js";
import { CACHE_TTL_MS, getAgentLinesBatch } from "./_lib/agentLines.js";

// GET /api/agent-lines?lang=pt|en
// Devolve um lote de falas curtas para os balões do agente. O lote é gerado
// uma vez na Groq, fica em cache por 6 horas na função e no CDN da Vercel.
// Em falha, limite ou demora da Groq responde 503 sem cache; o front cai
// silenciosamente para os textos fixos.
export default async function handler(req, res) {
  if (req.method !== "GET") return methodNotAllowed(res, ["GET"]);

  const params = getSearchParams(req);
  const rawLang = params.get("lang");
  const lang = rawLang ? (String(rawLang).toLowerCase().startsWith("pt") ? "pt" : "en") : "pt";

  if (!rateLimit(`agent-lines:${getClientIp(req)}`, 30, 60_000)) {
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
