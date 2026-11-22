/**
 * Proxy OpenSky — Cloudflare Worker.
 *
 * A OpenSky bloqueia IPs de nuvem/hyperscaler (AWS, onde a Vercel roda), então
 * a função /api/flights da Vercel não alcança opensky-network.org nem com API
 * client. Este Worker consulta a OpenSky de fora da AWS, guarda as credenciais
 * OAuth2 como secrets e devolve exatamente o JSON de /api/states/all.
 *
 * Uso:
 *   npx wrangler deploy
 *   npx wrangler secret put OPENSKY_CLIENT_ID
 *   npx wrangler secret put OPENSKY_CLIENT_SECRET
 *   npx wrangler secret put PROXY_TOKEN      (opcional, recomendado)
 *
 * Depois, na Vercel: OPENSKY_PROXY_URL=https://<worker>.workers.dev
 * e, se PROXY_TOKEN existir, OPENSKY_PROXY_TOKEN com o mesmo valor.
 */

const OPENSKY_STATES_URL = "https://opensky-network.org/api/states/all";
const OPENSKY_TOKEN_URL =
  "https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token";
const CACHE_SECONDS = 55;

let tokenCache = { value: null, expiresAt: 0 };

async function getToken(env) {
  if (!env.OPENSKY_CLIENT_ID || !env.OPENSKY_CLIENT_SECRET) return null;
  if (tokenCache.value && Date.now() < tokenCache.expiresAt - 60_000) return tokenCache.value;

  const res = await fetch(OPENSKY_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: env.OPENSKY_CLIENT_ID,
      client_secret: env.OPENSKY_CLIENT_SECRET
    })
  });
  if (!res.ok) throw new Error(`OpenSky auth HTTP ${res.status}`);

  const payload = await res.json();
  tokenCache = {
    value: payload.access_token || null,
    expiresAt: Date.now() + Math.max(60, Number(payload.expires_in) || 1800) * 1000
  };
  return tokenCache.value;
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" }
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/states/all") return json({ error: "not found" }, 404);
    if (request.method !== "GET") return json({ error: "method not allowed" }, 405);

    if (env.PROXY_TOKEN && request.headers.get("x-proxy-token") !== env.PROXY_TOKEN) {
      return json({ error: "unauthorized" }, 401);
    }

    const cache = caches.default;
    const cacheKey = new Request("https://opensky-proxy.internal/api/states/all");
    const cached = await cache.match(cacheKey);
    if (cached) return cached;

    const token = await getToken(env).catch(() => null);

    let upstream;
    try {
      upstream = await fetch(OPENSKY_STATES_URL, {
        headers: {
          Accept: "application/json",
          "User-Agent": "Mikael-Observatory/1.0",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
    } catch (error) {
      return json({ error: "opensky unreachable", detail: error?.message || "fetch failed" }, 502);
    }

    const body = await upstream.text();
    const response = new Response(body, {
      status: upstream.status,
      headers: {
        "content-type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
        "cache-control": upstream.ok ? `public, max-age=${CACHE_SECONDS}` : "no-store",
        "x-opensky-proxy": token ? "authenticated" : "anonymous"
      }
    });

    if (upstream.ok) ctx.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  }
};
