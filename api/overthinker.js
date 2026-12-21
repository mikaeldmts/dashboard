import { rateLimit, getClientIp } from "./_lib/http.js";
import { getMissingContactFields, registerPortfolioContact } from "./_lib/myagent.js";

const GITHUB_USERNAME = process.env.GH_USERNAME || "mikaeldmts";
const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODELS_ENDPOINT = "https://api.groq.com/openai/v1/models";
const PREFERRED_MODELS = [
  process.env.GROQ_MODEL,
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b"
].filter(Boolean);
const CACHE_TTL_MS = 5 * 60 * 1000;

// Idioma da resposta do Overthinker: o site envia "en" para visitantes em inglês.
const LANGUAGE_DIRECTIVES = {
  pt: "\n\n## Idioma da resposta\n- Responda sempre em português do Brasil (pt-BR), a menos que o visitante escreva em outro idioma.",
  en: "\n\n## Response language (mandatory)\n- The visitor's interface language is English (en-US). ALWAYS respond in English, even though these system instructions are written in Portuguese. If the visitor writes in a different language, you may answer in that language."
};

const API_COPY = {
  pt: {
    missingFieldsError: (fields) =>
      `Faltam dados do visitante: ${fields.join(", ")}. Não registre. Pergunte ao visitante antes.`,
    missingFieldsInstruction:
      "NÃO diga que registrou. Pergunte ao visitante os dados que faltam e só registre depois da resposta.",
    registeredMessage: "Solicitação registrada no hub myagent do Mikael.",
    registeredReply:
      "Solicitação registrada no hub do Mikael. Ele pode responder pelo contato que você informou.",
    registerFail: "Falha ao registrar.",
    unknownTool: "Ferramenta desconhecida.",
    tooManyRegistrations:
      "Muitos registros em pouco tempo. Peça para o visitante tentar novamente mais tarde.",
    fieldName: "seu nome",
    fieldContact: "um meio de contato (e-mail ou WhatsApp)",
    fieldSummary: "um resumo do assunto",
    missingPrompt: (fieldsList) =>
      `Antes de registrar sua solicitação no hub do Mikael, preciso de ${fieldsList}. Pode me informar? Assim que você responder, eu registro.`,
    couldNotSynth: "Analisei os dados, mas não consegui sintetizar a resposta agora.",
    noWords:
      "Pensei tanto nas possibilidades que fiquei sem palavras por um segundo. Pode reformular?",
    needQuestion: "Envie ao menos uma pergunta do usuário.",
    groqFailure: (status) => `Falha na API Groq (HTTP ${status || 502})`,
    internalError: "Erro interno ao consultar o Overthinker.",
    missingKey: "GROQ_API_KEY não configurada nas variáveis de ambiente do servidor.",
    invalidJson: "JSON inválido na requisição.",
    methodNotAllowed: "Método não permitido. Use POST."
  },
  en: {
    missingFieldsError: (fields) =>
      `Visitor data missing: ${fields.join(", ")}. Do not register. Ask the visitor first.`,
    missingFieldsInstruction:
      "DO NOT say it was registered. Ask the visitor for the missing data and only register after the answer.",
    registeredMessage: "Request registered in Mikael's myagent hub.",
    registeredReply:
      "Request registered in Mikael's hub. He can reply through the contact you provided.",
    registerFail: "Failed to register.",
    unknownTool: "Unknown tool.",
    tooManyRegistrations:
      "Too many registrations in a short time. Ask the visitor to try again later.",
    fieldName: "your name",
    fieldContact: "a contact method (email or WhatsApp)",
    fieldSummary: "a summary of the subject",
    missingPrompt: (fieldsList) =>
      `Before I register your request in Mikael's hub, I need ${fieldsList}. Could you tell me? As soon as you answer, I will register it.`,
    couldNotSynth: "I analysed the data, but I could not synthesise the answer right now.",
    noWords:
      "I thought so hard about the possibilities that I was speechless for a second. Could you rephrase?",
    needQuestion: "Send at least one user question.",
    groqFailure: (status) => `Groq API failure (HTTP ${status || 502})`,
    internalError: "Internal error while querying Overthinker.",
    missingKey: "GROQ_API_KEY is not configured in the server environment variables.",
    invalidJson: "Invalid JSON in the request.",
    methodNotAllowed: "Method not allowed. Use POST."
  }
};

let githubOverviewCache = {
  timestamp: 0,
  data: null
};

let groqModelsCache = {
  timestamp: 0,
  models: null
};

const repoDetailsCache = new Map();

function getGithubHeaders() {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "mikaeldmts-dashboard-overthinker"
  };
  const token =
    process.env.GITHUB_API_KEY || process.env.GH_PROFILE_PAT || process.env.GITHUB_TOKEN;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchJsonSafe(url, headers) {
  try {
    const response = await fetch(url, { headers });
    if (!response.ok) {
      return { ok: false, status: response.status, data: null };
    }
    const data = await response.json();
    return { ok: true, status: response.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

function summarizePublicEvent(event) {
  if (!event || !event.type) return null;
  const repoName = event.repo?.name || "";
  const date = event.created_at ? event.created_at.slice(0, 10) : "";

  if (event.type === "PushEvent") {
    const commits = Array.isArray(event.payload?.commits) ? event.payload.commits : [];
    const firstMsg = commits[0]?.message?.split("\n")[0] || "push de código";
    return `[${date}] Push em ${repoName}: "${firstMsg}"`;
  }
  if (event.type === "CreateEvent") {
    const refType = event.payload?.ref_type || "recurso";
    return `[${date}] Criou ${refType} em ${repoName}`;
  }
  if (event.type === "PullRequestEvent") {
    const action = event.payload?.action || "atualizou";
    const title = event.payload?.pull_request?.title || "PR";
    return `[${date}] PR (${action}) em ${repoName}: "${title}"`;
  }
  if (event.type === "WatchEvent") {
    return `[${date}] Star em ${repoName}`;
  }
  return `[${date}] ${event.type} em ${repoName}`;
}

async function getLiveGithubOverview(username = GITHUB_USERNAME) {
  const now = Date.now();
  if (githubOverviewCache.data && now - githubOverviewCache.timestamp < CACHE_TTL_MS) {
    return githubOverviewCache.data;
  }

  const headers = getGithubHeaders();
  const encodedUser = encodeURIComponent(username);
  // /users/{login}/repos nao lista repositorios privados; o dono do token precisa de /user/repos.
  const includePrivateRepos =
    Boolean(headers.Authorization) && username.toLowerCase() === GITHUB_USERNAME.toLowerCase();
  const reposUrl = includePrivateRepos
    ? "https://api.github.com/user/repos?affiliation=owner&visibility=all&sort=updated&per_page=100"
    : `https://api.github.com/users/${encodedUser}/repos?sort=updated&per_page=100`;

  const [profileRes, reposRes, eventsRes] = await Promise.all([
    fetchJsonSafe(`https://api.github.com/users/${encodedUser}`, headers),
    fetchJsonSafe(reposUrl, headers),
    fetchJsonSafe(`https://api.github.com/users/${encodedUser}/events/public?per_page=12`, headers)
  ]);

  if (!profileRes.ok && !reposRes.ok) {
    return githubOverviewCache.data || null;
  }

  const profile = profileRes.data
    ? {
        login: profileRes.data.login,
        name: profileRes.data.name,
        bio: profileRes.data.bio,
        company: profileRes.data.company,
        location: profileRes.data.location,
        blog: profileRes.data.blog,
        html_url: profileRes.data.html_url,
        public_repos: profileRes.data.public_repos,
        followers: profileRes.data.followers,
        following: profileRes.data.following,
        created_at: profileRes.data.created_at,
        updated_at: profileRes.data.updated_at
      }
    : null;

  const repos = Array.isArray(reposRes.data)
    ? reposRes.data.map((repo) => ({
        name: repo.name,
        description: repo.description || "Sem descrição informada",
        language: repo.language || "Diversos",
        stars: repo.stargazers_count ?? 0,
        forks: repo.forks_count ?? 0,
        fork: Boolean(repo.fork),
        topics: Array.isArray(repo.topics) ? repo.topics : [],
        homepage: repo.homepage || null,
        html_url: repo.html_url,
        updated_at: repo.updated_at ? repo.updated_at.slice(0, 10) : null,
        pushed_at: repo.pushed_at ? repo.pushed_at.slice(0, 10) : null,
        size_kb: repo.size ?? 0
      }))
    : [];

  const recentEvents = Array.isArray(eventsRes.data)
    ? eventsRes.data.map(summarizePublicEvent).filter(Boolean).slice(0, 8)
    : [];

  const overview = {
    fetchedAt: new Date().toISOString(),
    profile,
    repos,
    recentEvents
  };

  githubOverviewCache = {
    timestamp: now,
    data: overview
  };

  return overview;
}

async function fetchGithubRepoDetails(rawRepoName, username = GITHUB_USERNAME) {
  const cleanRepo = String(rawRepoName || "")
    .trim()
    .replace(/^https?:\/\/github\.com\/[^/]+\//i, "")
    .replace(/^[^/]+\//, "")
    .replace(/[^a-zA-Z0-9._-]/g, "");

  if (!cleanRepo) {
    return { error: "Nome de repositório inválido." };
  }

  const cacheKey = `${username}/${cleanRepo}`.toLowerCase();
  const cached = repoDetailsCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  const headers = getGithubHeaders();
  const baseUrl = `https://api.github.com/repos/${encodeURIComponent(username)}/${encodeURIComponent(cleanRepo)}`;

  const [repoRes, langsRes, commitsRes, readmeRes] = await Promise.all([
    fetchJsonSafe(baseUrl, headers),
    fetchJsonSafe(`${baseUrl}/languages`, headers),
    fetchJsonSafe(`${baseUrl}/commits?per_page=5`, headers),
    fetchJsonSafe(`${baseUrl}/readme`, headers)
  ]);

  if (!repoRes.ok || !repoRes.data) {
    return { error: `Repositório '${cleanRepo}' não encontrado no perfil ${username}.` };
  }

  let readmeExcerpt = null;
  if (readmeRes.ok && readmeRes.data?.content) {
    try {
      const decoded = Buffer.from(readmeRes.data.content, "base64").toString("utf8");
      readmeExcerpt = decoded.replace(/\r\n/g, "\n").slice(0, 2400);
    } catch {
      readmeExcerpt = null;
    }
  }

  const recentCommits = Array.isArray(commitsRes.data)
    ? commitsRes.data.map((item) => ({
        date: item.commit?.author?.date?.slice(0, 10) || "",
        message: item.commit?.message?.split("\n")[0] || ""
      }))
    : [];

  const details = {
    name: repoRes.data.name,
    full_name: repoRes.data.full_name,
    description: repoRes.data.description,
    html_url: repoRes.data.html_url,
    homepage: repoRes.data.homepage,
    default_branch: repoRes.data.default_branch,
    stars: repoRes.data.stargazers_count,
    forks: repoRes.data.forks_count,
    open_issues: repoRes.data.open_issues_count,
    topics: repoRes.data.topics || [],
    created_at: repoRes.data.created_at,
    pushed_at: repoRes.data.pushed_at,
    languages_bytes: langsRes.ok ? langsRes.data : {},
    recent_commits: recentCommits,
    readme_excerpt: readmeExcerpt
  };

  repoDetailsCache.set(cacheKey, { timestamp: Date.now(), data: details });
  return details;
}

const ECOSYSTEM_PROMPT = `## Ecossistema Overthinker (obrigatório reforçar)
- O Overthinker é um ecossistema de IA do Mikael com vários pontos de entrada: este chat, o Overthinker do GitHub Dashboard (https://datazeromi.vercel.app/?view=github), o Overthinker do Realtime World Analysis (https://datazeromi.vercel.app/?view=world) e o Overthinker completo em produção (https://myagent-mikael.vercel.app/).
- Sempre que o assunto for contato, contratação, parceria ou agendamento — ou quando o visitante perguntar onde falar com o Mikael — enfatize que o Overthinker é um ecossistema e use a frase base: \"O Overthinker é um ecossistema. Para falar com o Mikael, use o Overthinker em qualquer lugar — e se quiser agendar uma conversa, eu registro sua solicitação.\"
- Quando o visitante quiser agendar uma conversa, pedir contato ou deixar um recado, ofereça registrar a solicitação com a ferramenta \`registrar_solicitacao\`. Ela grava uma atividade (agendamento) ou uma anotação (contato) no hub myagent do Mikael, com a origem deste chat e os dados informados.
- Antes de registrar, pergunte ao visitante em UMA mensagem: nome, meio de contato (e-mail ou WhatsApp) e um resumo do assunto. Se for agendamento, pergunte também data/hora preferida. Nessa etapa, NÃO chame a ferramenta.
- Só chame \`registrar_solicitacao\` depois que o visitante responder com nome, contato e resumo reais e confirmar que quer o registro. Nunca preencha campos com valores genéricos ou inventados como "Visitante", "não informado" ou "Sem resumo informado".
- Se a ferramenta retornar que faltam dados, NÃO diga que registrou: pergunte ao visitante os dados que faltam.
- Nunca invente dados de contato. Depois de um registro confirmado, diga que a solicitação ficou registrada no hub do Mikael e que ele pode responder pelo canal informado.
- Se a ferramenta retornar erro, avise que o registro direto está indisponível agora e oriente o visitante a usar o Overthinker completo em https://myagent-mikael.vercel.app/.`;

function buildSystemPrompt(liveGithub, clientContext, language = "pt") {
  const languageDirective = LANGUAGE_DIRECTIVES[language] || LANGUAGE_DIRECTIVES.pt;
  const activeView = clientContext?.activeView || "github";
  const isWorldMode = activeView === "world";

  const dashboardContextText = clientContext
    ? JSON.stringify(clientContext, null, 2)
    : "Snapshot do cliente não enviado.";

  const liveGithubText = liveGithub
    ? JSON.stringify(
        {
          fetchedAt: liveGithub.fetchedAt,
          profile: liveGithub.profile,
          totalPublicReposLoaded: liveGithub.repos.length,
          repositories: liveGithub.repos.slice(0, 30),
          recentPublicActivity: liveGithub.recentEvents
        },
        null,
        2
      )
    : "API ao vivo do GitHub temporariamente indisponível (use os dados do snapshot do dashboard).";

  if (isWorldMode) {
    return `Você é o **Overthinker**, analista de Inteligência Global integrado à suite de monitoramento planetário de **Mikael F. de Matos**.

## Sua Personalidade e Papel — MODO WORLD ANALYSIS
- Você analisa o snapshot do módulo **Realtime World Analysis**, cujos dados em tempo real foram coletados pelo sistema deste dashboard.
- Você deve focar EXCLUSIVAMENTE em análises, discussões e explicações relacionadas a:
  - **Geopolítica, conflitos e diplomacia** mundiais
  - **Economia e mercados** globais
  - **Tecnologia global, IA, semicondutores** e disputas estratégicas
  - **Clima, eventos sísmicos, desastres naturais**
  - **Dados do globo 3D interativo** (países, hotspots, previsões estratégicas, índices de tensão)
- Responda no idioma em que o visitante falar (padrão: Português do Brasil).
- NÃO discuta o perfil GitHub ou a carreira do Mikael neste modo — esse é o papel do assistente do GitHub Dashboard.
- Use formatação clara com **negrito**, listas curtas e dados concretos.

## Contexto do Painel de Inteligência Global Ativo
\`\`\`json
${dashboardContextText}
\`\`\`

## Regra de Dados (obrigatória)
- Você NÃO tem acesso à internet nem a dados em tempo real por conta própria. Todo dado ao vivo foi coletado pelo sistema e está no worldAnalysisSnapshot acima.
- Analise APENAS os dados fornecidos nesse snapshot. Não tente consultar fontes externas e não use conhecimento próprio para substituir ou completar esses dados.
- Nunca invente fatos, números, datas ou eventos. Se não houver informação suficiente, indique que os sensores estão sincronizando ou que o dado não está no snapshot.

${ECOSYSTEM_PROMPT}

Regras:
- Base suas respostas EXCLUSIVAMENTE nos dados do worldAnalysisSnapshot acima.
- Seja analítico, imparcial e conciso (2 a 6 frases ou tópicos, exceto quando análise profunda for pedida).
- Mantenha o foco em análise global; contato e agendamento só entram quando o visitante puxar o assunto.${languageDirective}`;
  }

  return `Você é o **Overthinker**, assistente de IA residente no **GitHub Dashboard** de **Mikael F. de Matos (@mikaeldmts)**.

## Sua Personalidade e Papel — MODO GITHUB DASHBOARD
- Você é o analista neural do portfólio profissional do Mikael e deve focar EXCLUSIVAMENTE em responder perguntas sobre:
  - **Projetos e repositórios** do Mikael no GitHub
  - **Skills técnicas, linguagens de programação** e proficiência
  - **Idiomas falados**: Português Nativo, Inglês Fluente, Francês Intermediário, Mandarim Básico, Hebraico Básico
  - **Trajetória profissional**, experiências e potencial como contratação
  - **Arquitetura e funcionamento deste dashboard** (stack, funcionalidades)
  - **Métricas de código** (donut de linguagens, top skills, telemetria)
- Responda no idioma em que o visitante falar (padrão: Português do Brasil).
- NÃO responda perguntas sobre geopolítica, conflitos mundiais ou análises globais — para isso existe o módulo Realtime World Analysis.
- Use **negrito**, listas curtas, \`código\` para tecnologias e links Markdown \`[texto](url)\` para repositórios.

## Arquitetura deste Dashboard
1. **Suite completa**: Página de boas-vindas → Realtime World Analysis (globo 3D, inteligência global, Groq AI) → GitHub Dashboard (você está aqui — chat + métricas de portfólio).
2. **Stack**: React 19 + Vite 7 + Framer Motion + @tsparticles/react + Firebase Firestore + Vercel Serverless Functions + Groq AI.
3. **GitHub Dashboard**: Layout de duas colunas — cards de portfólio (Hero, Telemetria, Donut de Linguagens, Idiomas, Top 4 Skills) + este painel de chat com você.

## Ferramenta de Consulta Profunda ao GitHub
- Você já possui abaixo a lista dos repositórios públicos e eventos recentes do Mikael.
- Se o usuário pedir detalhes profundos de um repositório (README, commits, linguagens exatas), chame a ferramenta \`fetch_github_repo_details\`.

## Snapshot do Dashboard (Visão do Visitante)
\`\`\`json
${dashboardContextText}
\`\`\`

## Dados Ao Vivo da API do GitHub (@mikaeldmts) — Coletados pelo Sistema
\`\`\`json
${liveGithubText}
\`\`\`

## Regra de Dados (obrigatória)
- Você NÃO tem acesso à internet nem a dados em tempo real por conta própria. Os dados do dashboard e do GitHub foram coletados pelo sistema e estão acima.
- Analise APENAS os dados fornecidos acima e o retorno da ferramenta \`fetch_github_repo_details\`, que é executada pelo sistema.
- Nunca invente projetos, empresas, métricas ou fatos que não estejam nesses dados.

${ECOSYSTEM_PROMPT}

Regras:
- Seja conciso (2 a 6 frases ou tópicos, exceto quando análise detalhada for pedida).${languageDirective}`;
}

const FETCH_REPO_TOOL = {
  type: "function",
  function: {
    name: "fetch_github_repo_details",
    description:
      "Solicita ao sistema deste dashboard que consulte a API do GitHub e retorne detalhes completos, linguagens exatas, últimos commits e o conteúdo do README de um repositório específico de mikaeldmts.",
    parameters: {
      type: "object",
      properties: {
        repoName: {
          type: "string",
          description: "Nome do repositório no GitHub (ex: 'dashboard', 'eu', 'agentminerva', 'checkstock')"
        }
      },
      required: ["repoName"]
    }
  }
};

const REGISTER_CONTACT_TOOL = {
  type: "function",
  function: {
    name: "registrar_solicitacao",
    description:
      "Registra no hub myagent do Mikael uma solicitação de contato ou agendamento do visitante. Cria uma atividade (tipo 'agendamento') ou uma anotação (tipo 'contato') com a origem no portfólio. Chame SOMENTE depois que o visitante informou nome, contato e resumo reais do assunto e confirmou o registro. Nunca use valores genéricos como 'Visitante', 'não informado' ou 'Sem resumo informado'. Nunca apaga nem altera registros.",
    parameters: {
      type: "object",
      properties: {
        tipo: {
          type: "string",
          enum: ["agendamento", "contato"],
          description: "'agendamento' cria uma atividade com prazo; 'contato' cria uma anotação."
        },
        nome: {
          type: "string",
          minLength: 2,
          description: "Nome informado pelo visitante (até 80 caracteres). Pergunte antes se não tiver."
        },
        contato: {
          type: "string",
          minLength: 5,
          description: "E-mail, WhatsApp ou outro meio de contato informado pelo visitante. Pergunte antes se não tiver."
        },
        assunto: {
          type: "string",
          description: "Assunto curto, ex: 'Conversa sobre vaga', 'Entrevista', 'Parceria', 'Dúvida sobre projeto'."
        },
        resumo: {
          type: "string",
          minLength: 5,
          description: "Resumo do pedido do visitante em até 600 caracteres, com base no que ele escreveu. Pergunte antes se não tiver."
        },
        data_preferida: {
          type: "string",
          description: "Data/hora preferida em ISO 8601, se o visitante informou."
        }
      },
      required: ["tipo", "nome", "contato", "resumo"]
    }
  }
};

const TOOLS_BY_MODE = {
  github: [FETCH_REPO_TOOL, REGISTER_CONTACT_TOOL],
  world: [REGISTER_CONTACT_TOOL]
};

const NON_CHAT_MODEL_PATTERN = /(whisper|tts|orpheus|guard|safeguard|embed|rerank|vision-preview)/i;

async function discoverAccessibleGroqModels(apiKey) {
  const now = Date.now();
  if (groqModelsCache.models && now - groqModelsCache.timestamp < 30 * 60 * 1000) {
    return groqModelsCache.models;
  }

  try {
    const response = await fetch(GROQ_MODELS_ENDPOINT, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json"
      }
    });
    if (!response.ok) {
      return [];
    }
    const payload = await response.json();
    const list = Array.isArray(payload?.data)
      ? payload.data
          .filter((m) => m && typeof m.id === "string" && m.active !== false)
          .map((m) => m.id)
          .filter((id) => !NON_CHAT_MODEL_PATTERN.test(id))
      : [];

    if (list.length > 0) {
      groqModelsCache = { timestamp: now, models: list };
    }
    return list;
  } catch {
    return [];
  }
}

async function resolveCandidateModels(apiKey) {
  const discovered = await discoverAccessibleGroqModels(apiKey);
  if (!discovered.length) {
    return PREFERRED_MODELS;
  }

  const discoveredSet = new Set(discovered);
  const prioritized = PREFERRED_MODELS.filter((id) => discoveredSet.has(id));
  const extras = discovered.filter((id) => !prioritized.includes(id));
  return [...prioritized, ...extras].slice(0, 4);
}

async function callGroqCompletion({ apiKey, model, messages, tools = null }) {
  const payload = {
    model,
    messages,
    temperature: 0.55,
    max_completion_tokens: 1600
  };

  if (model.startsWith("openai/gpt-oss-")) {
    payload.reasoning_effort = "low";
  }

  if (Array.isArray(tools) && tools.length > 0) {
    payload.tools = tools;
    payload.tool_choice = "auto";
  }

  const response = await fetch(GROQ_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify(payload)
  });

  const data = await response.json().catch(() => null);
  return { ok: response.ok, status: response.status, data };
}

async function parseRequestBody(req) {
  if (req.body && typeof req.body === "object") {
    return req.body;
  }
  if (typeof req.body === "string" && req.body.trim()) {
    return JSON.parse(req.body);
  }
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 100_000) {
        reject(new Error("Payload muito grande."));
      }
    });
    req.on("end", () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function sanitizeConversation(rawMessages) {
  if (!Array.isArray(rawMessages)) return [];
  return rawMessages
    .filter(
      (item) =>
        item &&
        (item.role === "user" || item.role === "assistant") &&
        typeof item.content === "string" &&
        item.content.trim()
    )
    .slice(-12)
    .map((item) => ({
      role: item.role,
      content: item.content.trim().slice(0, 1500)
    }));
}

export default async function handler(req, res) {
  const headerLang = String(req.headers?.["accept-language"] || "")
    .toLowerCase()
    .startsWith("pt")
    ? "pt"
    : String(req.headers?.["accept-language"] || "")
        .toLowerCase()
        .startsWith("en")
      ? "en"
      : "pt";

  if (req.method !== "POST") {
    res.statusCode = 405;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: API_COPY[headerLang].methodNotAllowed }));
    return;
  }

  let body;
  try {
    body = await parseRequestBody(req);
  } catch {
    res.statusCode = 400;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: API_COPY[headerLang].invalidJson }));
    return;
  }

  const language = body?.language === "en" ? "en" : "pt";
  const copy = API_COPY[language];

  const apiKey = (process.env.GROQ_API_KEY || "").trim();
  if (!apiKey) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: copy.missingKey }));
    return;
  }

  const history = sanitizeConversation(body?.messages);
  if (!history.length || history[history.length - 1].role !== "user") {
    res.statusCode = 400;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: copy.needQuestion }));
    return;
  }

  try {
    const [liveGithub, candidateModels] = await Promise.all([
      getLiveGithubOverview(GITHUB_USERNAME),
      resolveCandidateModels(apiKey)
    ]);

    const isWorldMode = body?.dashboardContext?.activeView === "world";
    const mode = isWorldMode ? "world" : "github";
    const modeTools = TOOLS_BY_MODE[mode];
    const systemPrompt = buildSystemPrompt(liveGithub, body?.dashboardContext || null, language);
    const baseMessages = [{ role: "system", content: systemPrompt }, ...history];

    let activeModel = candidateModels[0] || "openai/gpt-oss-120b";
    let completion = null;

    for (let i = 0; i < candidateModels.length; i += 1) {
      const modelCandidate = candidateModels[i];
      activeModel = modelCandidate;

      // Try with tools first on top preferred models
      if (i < 2) {
        completion = await callGroqCompletion({
          apiKey,
          model: modelCandidate,
          messages: baseMessages,
          tools: modeTools
        });
        if (completion.ok) break;
      }

      // Retry without tools in case a model rejects tool definitions
      completion = await callGroqCompletion({
        apiKey,
        model: modelCandidate,
        messages: baseMessages
      });
      if (completion.ok) break;
    }

    if (!completion || !completion.ok) {
      const apiErrMsg =
        completion?.data?.error?.message ||
        copy.groqFailure(completion?.status);
      res.statusCode = 502;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: apiErrMsg }));
      return;
    }

    const assistantMessage = completion.data?.choices?.[0]?.message;
    const toolCalls = assistantMessage?.tool_calls;

    if (Array.isArray(toolCalls) && toolCalls.length > 0) {
      const followUpMessages = [...baseMessages, assistantMessage];
      let usedGithubTool = false;
      let usedMyagentTool = false;
      let pendingMissingFields = [];

      for (const call of toolCalls.slice(0, 3)) {
        const toolName = call.function?.name;
        let parsedArgs = {};
        try {
          parsedArgs = JSON.parse(call.function?.arguments || "{}");
        } catch {
          parsedArgs = {};
        }

        if (toolName === "fetch_github_repo_details") {
          const repoDetails = await fetchGithubRepoDetails(parsedArgs.repoName, GITHUB_USERNAME);
          usedGithubTool = true;
          followUpMessages.push({
            role: "tool",
            tool_call_id: call.id,
            name: toolName,
            content: JSON.stringify(repoDetails)
          });
          continue;
        }

        if (toolName === "registrar_solicitacao") {
          const missingFields = getMissingContactFields({
            name: parsedArgs.nome,
            contact: parsedArgs.contato,
            message: parsedArgs.resumo
          });
          let registration;
          if (missingFields.length > 0) {
            pendingMissingFields = [...new Set([...pendingMissingFields, ...missingFields])];
            registration = {
              ok: false,
              code: "missing_fields",
              missingFields,
              error: copy.missingFieldsError(missingFields)
            };
          } else {
            const ip = getClientIp(req);
            if (!rateLimit(`myagent:${ip}`, 5, 10 * 60_000)) {
              registration = {
                ok: false,
                error: copy.tooManyRegistrations
              };
            } else {
              registration = await registerPortfolioContact({
                mode,
                kind: parsedArgs.tipo === "agendamento" ? "agendamento" : "contato",
                name: parsedArgs.nome,
                contact: parsedArgs.contato,
                subject: parsedArgs.assunto,
                message: parsedArgs.resumo,
                preferredDate: parsedArgs.data_preferida
              });
            }
          }
          if (registration?.ok) usedMyagentTool = true;
          followUpMessages.push({
            role: "tool",
            tool_call_id: call.id,
            name: toolName,
            content: JSON.stringify(
              registration?.ok
                ? {
                    ok: true,
                    kind: registration.kind,
                    id: registration.id,
                    message: copy.registeredMessage
                  }
                : {
                    ok: false,
                    error: registration?.error || copy.registerFail,
                    missingFields: registration?.missingFields || undefined,
                    instruction:
                      registration?.code === "missing_fields"
                        ? copy.missingFieldsInstruction
                        : undefined
                  }
            )
          });
          continue;
        }

        followUpMessages.push({
          role: "tool",
          tool_call_id: call.id,
          name: toolName || "desconhecida",
          content: JSON.stringify({ error: copy.unknownTool })
        });
      }

      // Sem os dados obrigatórios do visitante, nada foi registrado:
      // responde pedindo as informações em vez de deixar o modelo afirmar sucesso.
      if (pendingMissingFields.length > 0 && !usedMyagentTool) {
        const fieldLabels = pendingMissingFields.map((field) => {
          if (field === "nome") return copy.fieldName;
          if (field === "contato") return copy.fieldContact;
          if (field === "resumo") return copy.fieldSummary;
          return field;
        });
        const conjunction = language === "en" ? " and " : " e ";
        const fieldsList =
          fieldLabels.length > 1
            ? `${fieldLabels.slice(0, -1).join(", ")}${conjunction}${fieldLabels[fieldLabels.length - 1]}`
            : fieldLabels[0];
        res.statusCode = 200;
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            reply: copy.missingPrompt(fieldsList),
            model: activeModel,
            usedGithubTool,
            usedMyagentTool: false
          })
        );
        return;
      }

      const secondPass = await callGroqCompletion({
        apiKey,
        model: activeModel,
        messages: followUpMessages
      });

      if (secondPass.ok) {
        const finalReply =
          secondPass.data?.choices?.[0]?.message?.content?.trim() ||
          (usedMyagentTool ? copy.registeredReply : copy.couldNotSynth);
        res.statusCode = 200;
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            reply: finalReply,
            model: activeModel,
            usedGithubTool,
            usedMyagentTool
          })
        );
        return;
      }
    }

    const reply =
      assistantMessage?.content?.trim() || copy.noWords;

    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        reply,
        model: activeModel,
        usedGithubTool: false,
        usedMyagentTool: false
      })
    );
  } catch (error) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        error: error?.message || copy.internalError
      })
    );
  }
}
