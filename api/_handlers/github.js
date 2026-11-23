const GITHUB_API_ORIGIN = "https://api.github.com";
const FORWARDED_HEADERS = [
  "etag",
  "content-type",
  "x-ratelimit-limit",
  "x-ratelimit-remaining",
  "x-ratelimit-reset",
  "x-ratelimit-used"
];

function getGithubToken() {
  return (
    process.env.GITHUB_API_KEY || process.env.GH_PROFILE_PAT || process.env.GITHUB_TOKEN || ""
  );
}

const PUBLIC_USER_REPOS_PATH = /^\/users\/[^/]+\/repos\/?$/;

// O endpoint publico /users/{login}/repos nunca lista repositorios privados, nem com token.
// Para o dono do token usamos /user/repos, que inclui os privados.
function buildAuthenticatedReposUrl(publicUrl) {
  const target = new URL(`${GITHUB_API_ORIGIN}/user/repos`);
  const perPage = publicUrl.searchParams.get("per_page") || "100";
  const sort = publicUrl.searchParams.get("sort") || "updated";

  target.searchParams.set("affiliation", "owner");
  target.searchParams.set("visibility", "all");
  target.searchParams.set("sort", sort);
  target.searchParams.set("direction", "desc");
  target.searchParams.set("per_page", perPage);

  return target;
}

function resolveUpstreamUrl(path) {
  if (!path || !path.startsWith("/") || path.startsWith("//")) {
    return null;
  }

  try {
    const target = new URL(`${GITHUB_API_ORIGIN}${path}`);
    return target.origin === GITHUB_API_ORIGIN ? target : null;
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "GET") {
    res.statusCode = 405;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ error: "Método não permitido. Use GET." }));
  }

  const requestUrl = new URL(req.url || "/api/github", "http://localhost");
  const upstreamUrl = resolveUpstreamUrl(requestUrl.searchParams.get("path"));

  if (!upstreamUrl) {
    res.statusCode = 400;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ error: "Parâmetro 'path' inválido." }));
  }

  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "mikaeldmts-dashboard-github-proxy"
  };

  const token = getGithubToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const ifNoneMatch = req.headers?.["if-none-match"];
  if (ifNoneMatch) {
    headers["If-None-Match"] = ifNoneMatch;
  }

  const prefersPrivateRepos = Boolean(token) && PUBLIC_USER_REPOS_PATH.test(upstreamUrl.pathname);
  const upstreamTarget = prefersPrivateRepos ? buildAuthenticatedReposUrl(upstreamUrl) : upstreamUrl;

  try {
    let upstream = await fetch(upstreamTarget, { headers });

    // Token sem acesso aos repositorios privados: volta para a listagem publica.
    if (prefersPrivateRepos && (upstream.status === 401 || upstream.status === 404)) {
      upstream = await fetch(upstreamUrl, { headers });
    }

    res.statusCode = upstream.status;

    for (const headerName of FORWARDED_HEADERS) {
      const value = upstream.headers.get(headerName);
      if (value) {
        res.setHeader(headerName, value);
      }
    }

    if (!res.getHeader("Content-Type")) {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
    }

    const body = await upstream.text();
    return res.end(body);
  } catch {
    res.statusCode = 502;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ error: "Falha ao consultar a API do GitHub." }));
  }
}
