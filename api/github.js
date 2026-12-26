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

const CONTRIBUTIONS_LOGIN = "mikaeldmts";

// Inclui contribuições privadas no total e em cada dia do calendário.
// O GitHub só as soma quando a query vai autenticada com o token do próprio
// usuário (escopo repo ou read:user). A resposta não leva nome de repositório:
// só data, contagem e nível. Para o calendário público, mude para false.
const INCLUDE_PRIVATE_CONTRIBUTIONS = true;

const LEVEL_COLOR = {
  NONE: "rgba(255,255,255,0.07)",
  FIRST_QUARTILE: "rgba(52,211,153,0.32)",
  SECOND_QUARTILE: "rgba(52,211,153,0.52)",
  THIRD_QUARTILE: "rgba(52,211,153,0.74)",
  FOURTH_QUARTILE: "#34d399"
};

const CONTRIBUTIONS_QUERY = `
  query($login: String!) {
    user(login: $login) {
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              weekday
              contributionCount
              contributionLevel
            }
          }
        }
      }
    }
  }
`;

// Janela do GitHub para "último ano": contributionsCollection sem from/to
// devolve o mesmo calendário do gráfico do perfil (semana alinhada a domingo).
function calendarRange(weeks) {
  let from = null;
  let to = null;
  for (const week of weeks) {
    for (const day of week) {
      if (!from || day.date < from) from = day.date;
      if (!to || day.date > to) to = day.date;
    }
  }
  return { from, to };
}

function sendJson(res, status, body, cacheControl) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", cacheControl);
  if (cacheControl.includes("s-maxage")) {
    res.setHeader("CDN-Cache-Control", cacheControl);
  }
  return res.end(JSON.stringify(body));
}

function shapeContributions(payload, includePrivate) {
  const calendar = payload?.data?.user?.contributionsCollection?.contributionCalendar;
  const total = calendar?.totalContributions;
  const weeksIn = calendar?.weeks;
  if (!Number.isFinite(total) || !Array.isArray(weeksIn)) return null;

  const weeks = [];
  for (const week of weeksIn.slice(0, 54)) {
    const days = [];
    for (const day of (week?.contributionDays || []).slice(0, 7)) {
      const date = typeof day?.date === "string" ? day.date.slice(0, 10) : "";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      const level = LEVEL_COLOR[day.contributionLevel] ? day.contributionLevel : "NONE";
      const count = Number(day.contributionCount);
      const weekday = Number(day.weekday);
      days.push({
        date,
        count: Number.isFinite(count) && count > 0 ? Math.round(count) : 0,
        level,
        color: LEVEL_COLOR[level],
        weekday: Number.isFinite(weekday) ? weekday : 0
      });
    }
    weeks.push(days);
  }

  const range = calendarRange(weeks);
  return {
    login: CONTRIBUTIONS_LOGIN,
    from: range.from,
    to: range.to,
    includePrivate,
    totalContributions: total,
    weeks
  };
}

async function handleContributions(res) {
  const token = getGithubToken();
  const includePrivate = INCLUDE_PRIVATE_CONTRIBUTIONS && Boolean(token);
  const headers = {
    Accept: "application/json",
    "Content-Type": "application/json",
    "User-Agent": "mikaeldmts-dashboard-github-proxy"
  };
  if (includePrivate) headers.Authorization = `Bearer ${token}`;

  try {
    const upstream = await fetch(`${GITHUB_API_ORIGIN}/graphql`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        query: CONTRIBUTIONS_QUERY,
        variables: { login: CONTRIBUTIONS_LOGIN }
      })
    });

    if (!upstream.ok) {
      return sendJson(res, 502, { error: "Falha ao consultar o calendário de contribuições." }, "no-store");
    }

    const payload = await upstream.json();
    const shaped = shapeContributions(payload, includePrivate);
    if (!shaped || payload?.errors?.length) {
      return sendJson(res, 502, { error: "Calendário de contribuições indisponível." }, "no-store");
    }

    return sendJson(
      res,
      200,
      shaped,
      "public, max-age=0, s-maxage=14400, stale-while-revalidate=86400"
    );
  } catch {
    return sendJson(res, 502, { error: "Falha ao consultar o calendário de contribuições." }, "no-store");
  }
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return sendJson(res, 405, { error: "Método não permitido. Use GET." }, "no-store");
  }

  const requestUrl = new URL(req.url || "/api/github", "http://localhost");
  if (requestUrl.searchParams.get("action") === "contributions") {
    return handleContributions(res);
  }

  res.setHeader("Cache-Control", "no-store");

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
