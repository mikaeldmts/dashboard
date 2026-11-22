// Métricas do painel admin — presença e perguntas ao Overthinker no Neon PostgreSQL.
import { AdminApi } from "./chat.js";

export const ONLINE_WINDOW_MS = 90_000;
export const ONLINE_WINDOW_LABEL = "ativos nos últimos 90s";

/**
 * Busca métricas agregadas do painel.
 * @param {(path: string, options?: object) => Promise<object>} request cliente autenticado
 */
export async function fetchAdminMetrics(api) {
  const client = api instanceof AdminApi ? api : new AdminApi(api);
  return client.request("/api/admin-console?resource=metrics");
}
