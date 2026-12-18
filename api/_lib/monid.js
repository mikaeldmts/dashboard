/**
 * Cliente da API Monid (https://api.monid.ai) para enriquecer o World Analysis.
 *
 * A chave fica somente no servidor (MONID_API_KEY). O fluxo usado é
 * discover -> inspect -> run, com cache em memória para reduzir latência e
 * custo por chamada. Falhas de um conector não derrubam os demais.
 */

const MONID_BASE_URL = "https://api.monid.ai";

const CACHE_TTL_MS = 8 * 60 * 1000;
const FAILURE_CACHE_TTL_MS = 90 * 1000;
const ENDPOINT_CACHE_TTL_MS = 30 * 60 * 1000;
const BUDGET_MS = 9000;
const RUN_MAX_WAIT_MS = 7000;
const POLL_INTERVAL_MS = 900;

const scopeCache = new Map();
const discoveryCache = new Map();
const inspectCache = new Map();

const TERMINAL_STATUSES = new Set(["COMPLETED", "FAILED", "BLOCKED", "STOPPED", "TIMED_OUT"]);

const SYNC_PREFERRED_PROVIDERS = new Set([
  "litescrape",
  "anyapi",
  "firecrawl",
  "exa",
  "tavily",
  "defillama",
  "dataforseo",
  "search1api",
  "tikhub",
  "ploid",
  "apollo",
  "weather-underground",
  "accuweather",
  "iqair",
  "serpapi",
  "surf",
  "yahoo-finance",
  "nasdaq",
  "stockanalysis"
]);

const SECTION_META = [
  { id: "social", title: "Redes Sociais & Vídeos" },
  { id: "openweb", title: "Web Aberta & Buscadores" },
  { id: "marketplace", title: "E-commerce & Marketplaces" },
  { id: "b2b", title: "Empresas & Prospecção B2B" },
  { id: "weather", title: "Meteorologia" },
  { id: "markets", title: "Mercados Financeiros" },
  { id: "blockchain", title: "Blockchain & DeFi" }
];

export function isMonidConfigured(apiKey = process.env.MONID_API_KEY) {
  return Boolean(String(apiKey || "").trim());
}

function emptyMonidPayload() {
  return {
    enabled: false,
    generatedAt: new Date().toISOString(),
    stats: { totalSignals: 0, articleSignals: 0, sections: 0, providers: [] },
    sections: [],
    signals: []
  };
}

/* ------------------------------------------------------------------ */
/* HTTP                                                                */
/* ------------------------------------------------------------------ */

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function remainingMs(deadline) {
  return Math.max(0, deadline - Date.now());
}

function withTimeout(promise, timeoutMs, fallback) {
  let timer;
  return Promise.race([
    promise,
    new Promise((resolve) => {
      timer = setTimeout(() => resolve(fallback), Math.max(50, timeoutMs));
    })
  ]).finally(() => clearTimeout(timer));
}

async function monidFetch(apiKey, path, { method = "POST", body, timeoutMs = 5000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(300, timeoutMs));
  try {
    const response = await fetch(`${MONID_BASE_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {})
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal
    });
    const data = await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, data };
  } catch (error) {
    return { ok: false, status: 0, data: null, error: error?.message || "network_error" };
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ */
/* Helpers de normalização                                             */
/* ------------------------------------------------------------------ */

function isObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

const NESTED_FIELD_SOURCES = [
  "node",
  "data",
  "attributes",
  "metrics",
  "public_metrics",
  "stats",
  "statistics",
  "engagement",
  "counts",
  "organization",
  "company",
  "channel"
];

function getField(target, keys) {
  if (!isObject(target)) return undefined;
  const buckets = [target];
  for (const nestedKey of NESTED_FIELD_SOURCES) {
    const nested = target[nestedKey];
    if (isObject(nested)) buckets.push(nested);
  }

  const wanted = keys.map((key) => String(key).toLowerCase());
  for (const bucket of buckets) {
    for (let i = 0; i < keys.length; i += 1) {
      const direct = bucket[keys[i]];
      if (direct !== undefined && direct !== null && direct !== "") return direct;
    }
    const keyMap = new Map(Object.keys(bucket).map((key) => [key.toLowerCase(), key]));
    for (const wantedKey of wanted) {
      const actual = keyMap.get(wantedKey);
      if (actual) {
        const value = bucket[actual];
        if (value !== undefined && value !== null && value !== "") return value;
      }
    }
  }
  return undefined;
}

function deepFindEntry(root, keys, maxDepth = 4) {
  if (!root || typeof root !== "object") return undefined;
  const wanted = new Set(keys.map((key) => String(key).toLowerCase()));
  const queue = [{ value: root, depth: 0 }];

  while (queue.length) {
    const { value, depth } = queue.shift();
    if (Array.isArray(value)) {
      if (depth < maxDepth) {
        value.slice(0, 4).forEach((entry) => queue.push({ value: entry, depth: depth + 1 }));
      }
      continue;
    }
    if (!isObject(value)) continue;

    for (const [key, entry] of Object.entries(value)) {
      if (wanted.has(key.toLowerCase()) && entry !== undefined && entry !== null && entry !== "") {
        return entry;
      }
      if (entry && typeof entry === "object" && depth < maxDepth) {
        queue.push({ value: entry, depth: depth + 1 });
      }
    }
  }
  return undefined;
}

function toNumber(value) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "object") {
    return toNumber(value.value ?? value.count ?? value.amount ?? value.raw ?? value.formatted);
  }

  let raw = String(value).trim();
  const suffixMatch = raw.match(/(-?\d+(?:[.,]\d+)?)\s*([kmb])(?![a-z])/i);
  if (suffixMatch) {
    const base = Number(suffixMatch[1].replace(",", "."));
    const multiplier = { k: 1e3, m: 1e6, b: 1e9 }[suffixMatch[2].toLowerCase()] || 1;
    return Number.isFinite(base) ? base * multiplier : null;
  }

  raw = raw.replace(/[^\d.,-]/g, "");
  if (!raw) return null;
  if (raw.includes(",") && raw.includes(".")) {
    raw =
      raw.lastIndexOf(",") > raw.lastIndexOf(".")
        ? raw.replace(/\./g, "").replace(",", ".")
        : raw.replace(/,/g, "");
  } else if (raw.includes(",")) {
    const parts = raw.split(",");
    raw = parts.length === 2 && parts[1].length <= 2 ? raw.replace(",", ".") : raw.replace(/,/g, "");
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function toPercent(value) {
  const parsed = toNumber(value);
  if (parsed === null) return null;
  return Number(parsed.toFixed(2));
}

function toDisplayText(value) {
  if (value === undefined || value === null) return "";
  if (typeof value === "string" || typeof value === "number") return String(value).trim();
  if (Array.isArray(value)) return toDisplayText(value[0]);
  if (isObject(value)) {
    const inner = getField(value, [
      "name",
      "title",
      "text",
      "description",
      "displayName",
      "display_name",
      "screenName",
      "screen_name",
      "userName",
      "user_name",
      "fullName",
      "full_name",
      "login",
      "handle",
      "username",
      "condition",
      "summary"
    ]);
    return toDisplayText(inner);
  }
  return "";
}

function normalizeDate(value) {
  if (value === undefined || value === null || value === "") return new Date().toISOString();

  if (typeof value === "number" && Number.isFinite(value)) {
    const ms = value < 1e12 ? value * 1000 : value;
    const date = new Date(ms);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }

  const raw = String(value).trim();
  const numeric = Number(raw);
  if (raw.length >= 9 && Number.isFinite(numeric)) {
    const ms = numeric < 1e12 ? numeric * 1000 : numeric;
    const date = new Date(ms);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }

  const relative = raw
    .toLowerCase()
    .match(/^(\d+)\s*(second|minute|hour|day|week|month|year|s|m|h|d|w|y)s?\s+ago$/);
  if (relative) {
    const amount = Number(relative[1]);
    const unit = relative[2];
    const unitMs = {
      s: 1000,
      second: 1000,
      m: 60 * 1000,
      minute: 60 * 1000,
      h: 60 * 60 * 1000,
      hour: 60 * 60 * 1000,
      d: 24 * 60 * 60 * 1000,
      day: 24 * 60 * 60 * 1000,
      w: 7 * 24 * 60 * 60 * 1000,
      week: 7 * 24 * 60 * 60 * 1000,
      mo: 30 * 24 * 60 * 60 * 1000,
      month: 30 * 24 * 60 * 60 * 1000,
      y: 365 * 24 * 60 * 60 * 1000,
      year: 365 * 24 * 60 * 60 * 1000
    }[unit];
    if (unitMs) return new Date(Date.now() - amount * unitMs).toISOString();
  }

  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  return new Date().toISOString();
}

function normalizeUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith("//")) return `https:${raw}`;
  if (/^[\w.-]+\.[a-z]{2,}/i.test(raw)) return `https://${raw}`;
  return "";
}

function hostnameOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

function uniqueStrings(list) {
  return [...new Set(list.filter(Boolean))];
}

/* ------------------------------------------------------------------ */
/* Extração genérica de itens                                          */
/* ------------------------------------------------------------------ */

const ARRAY_PRIORITY = [
  "items",
  "results",
  "posts",
  "tweets",
  "videos",
  "products",
  "organic_results",
  "organic",
  "records",
  "companies",
  "organizations",
  "people",
  "articles",
  "news",
  "stories",
  "entries",
  "pages",
  "hits",
  "value",
  "searchresults",
  "tweets_results",
  "data",
  "output"
];

function collectObjectArrays(value, depth = 0, key = "", out = []) {
  if (depth > 4 || value === undefined || value === null) return out;
  if (Array.isArray(value)) {
    const objects = value.filter(isObject);
    if (objects.length) out.push({ key: key.toLowerCase(), items: objects });
    return out;
  }
  if (!isObject(value)) return out;
  for (const [childKey, childValue] of Object.entries(value)) {
    collectObjectArrays(childValue, depth + 1, childKey, out);
  }
  return out;
}

export function extractMonidItems(output) {
  if (output === undefined || output === null) return [];
  if (Array.isArray(output)) return output.filter(isObject);
  if (!isObject(output)) return [];

  const arrays = collectObjectArrays(output);
  if (arrays.length) {
    arrays.sort((a, b) => {
      const aPriority = ARRAY_PRIORITY.indexOf(a.key);
      const bPriority = ARRAY_PRIORITY.indexOf(b.key);
      const aScore = aPriority === -1 ? 999 : aPriority;
      const bScore = bPriority === -1 ? 999 : bPriority;
      if (aScore !== bScore) return aScore - bScore;
      return b.items.length - a.items.length;
    });
    return arrays[0].items;
  }

  const wrapperKeys = new Set([
    "location",
    "current",
    "main",
    "weather",
    "wind",
    "clouds",
    "sys",
    "coord",
    "units",
    "condition",
    "conditions",
    "observation",
    "station",
    "forecast",
    "result",
    "response",
    "payload"
  ]);
  const mapEntries = Object.entries(output).filter(([, value]) => isObject(value));
  const hasWrapperKey = mapEntries.some(([key]) => wrapperKeys.has(key.toLowerCase()));
  if (mapEntries.length >= 2 && !hasWrapperKey) {
    return mapEntries.map(([key, value]) => ({ symbol: key, ...value }));
  }

  return [output];
}

/* ------------------------------------------------------------------ */
/* Input builder guiado pelo schema do /v1/inspect                     */
/* ------------------------------------------------------------------ */

const QUERY_PROP_KEYS = new Set([
  "query",
  "q",
  "search",
  "searchterm",
  "searchterms",
  "searchquery",
  "keyword",
  "keywords",
  "term",
  "terms",
  "text",
  "prompt",
  "searchkeyword",
  "searchkeywords",
  "querytext",
  "searchtext",
  "qkeywords",
  "organizationkeywords",
  "organizationnames",
  "companyname",
  "companynames",
  "organizationname",
  "company",
  "companies",
  "organization",
  "organizations",
  "name",
  "names"
]);
const LIMIT_PROP_KEYS = new Set([
  "limit",
  "maxitems",
  "maxresults",
  "numresults",
  "count",
  "countresults",
  "size",
  "pagesize",
  "top",
  "topk",
  "first",
  "perpage",
  "resultsperpage",
  "maxitemsperquery"
]);
const MAXPAGES_KEYS = new Set(["maxpages", "pages", "maxpage"]);
const LOCATION_PROP_KEYS = new Set([
  "location",
  "city",
  "place",
  "country",
  "countrycode",
  "region",
  "loc",
  "locationname",
  "gl",
  "geo",
  "near",
  "address",
  "town",
  "state"
]);
const LAT_KEYS = new Set(["lat", "latitude"]);
const LON_KEYS = new Set(["lon", "lng", "long", "longitude"]);
const LANG_KEYS = new Set(["language", "lang", "hl", "locale", "languagecode"]);
const TIMEFRAME_KEYS = new Set(["timeframe", "timerange", "daterange", "freshness", "since", "period", "age", "recent"]);
const SORT_KEYS = new Set(["sort", "sortby", "sortorder", "order", "sorttype"]);
const URL_KEYS = new Set(["url", "urls", "starturls", "link", "links", "website", "websiteurl", "pageurl", "targeturl"]);

function normKey(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function chooseFromEnum(propSchema, candidates) {
  const options = Array.isArray(propSchema?.enum) ? propSchema.enum : [];
  if (!options.length) return undefined;
  for (const candidate of candidates) {
    if (candidate === undefined || candidate === null || candidate === "") continue;
    const target = String(candidate).toLowerCase();
    const exact = options.find((option) => String(option).toLowerCase() === target);
    if (exact !== undefined) return exact;
    const partial = options.find((option) => {
      const opt = String(option).toLowerCase();
      return opt.includes(target) || target.includes(opt);
    });
    if (partial !== undefined) return partial;
  }
  return undefined;
}

export function buildMonidInput(inputSchema, intent = {}) {
  const schema = inputSchema && typeof inputSchema === "object" ? inputSchema : {};
  const blocks = [];
  if (isObject(schema.properties)) blocks.push(schema);
  for (const key of ["body", "queryParams", "pathParams"]) {
    if (isObject(schema[key])) blocks.push(schema[key]);
  }

  const input = {};
  for (const block of blocks) {
    const props = block.properties;
    if (!isObject(props)) continue;
    const required = new Set(Array.isArray(block.required) ? block.required : []);

    for (const [propName, rawPropSchema] of Object.entries(props)) {
      const propSchema = isObject(rawPropSchema) ? rawPropSchema : {};
      const norm = normKey(propName);
      const type = String(
        propSchema.type || (propSchema.items ? "array" : propSchema.enum ? "string" : "")
      ).toLowerCase();
      const description = String(propSchema.description || "").toLowerCase();
      let value;
      let mapped = false;

      if (LAT_KEYS.has(norm)) {
        if (
          intent.lat !== null &&
          intent.lat !== undefined &&
          String(intent.lat).trim() !== "" &&
          Number.isFinite(Number(intent.lat))
        ) {
          value = Number(intent.lat);
          mapped = true;
        }
      } else if (LON_KEYS.has(norm)) {
        if (
          intent.lon !== null &&
          intent.lon !== undefined &&
          String(intent.lon).trim() !== "" &&
          Number.isFinite(Number(intent.lon))
        ) {
          value = Number(intent.lon);
          mapped = true;
        }
      } else if (MAXPAGES_KEYS.has(norm)) {
        value = 1;
        mapped = true;
      } else if (LIMIT_PROP_KEYS.has(norm)) {
        const requested = Math.max(1, Math.min(Number(intent.limit) || 5, 20));
        value = requested;
        mapped = true;
      } else if (
        QUERY_PROP_KEYS.has(norm) ||
        norm.includes("query") ||
        (description.includes("search") && description.includes("term"))
      ) {
        const candidate = intent.query ?? intent.company ?? intent.location ?? "";
        if (String(candidate).trim() !== "") {
          value = type.includes("array") ? [String(candidate)] : String(candidate);
          mapped = true;
        }
      } else if (
        LOCATION_PROP_KEYS.has(norm) ||
        description.includes("city name") ||
        description.includes("location name") ||
        (description.includes("city") && !description.includes("country"))
      ) {
        if (intent.location) {
          value = String(intent.location);
          mapped = true;
        }
      } else if (LANG_KEYS.has(norm)) {
        const language = intent.language || "en";
        const enumValue = chooseFromEnum(propSchema, [language, "en", "english", "en-US", "en_US"]);
        value = enumValue !== undefined ? enumValue : language;
        mapped = true;
      } else if (TIMEFRAME_KEYS.has(norm)) {
        const timeframe = intent.timeframe || "week";
        const enumValue = chooseFromEnum(propSchema, [
          timeframe,
          "week",
          "7d",
          "7 days",
          "month",
          "day",
          "recent",
          "latest"
        ]);
        if (enumValue !== undefined) {
          value = enumValue;
          mapped = true;
        } else if (propSchema.type === "string" || !propSchema.type) {
          value = timeframe;
          mapped = true;
        }
      } else if (SORT_KEYS.has(norm)) {
        if (intent.sort) {
          const enumValue = chooseFromEnum(propSchema, [
            intent.sort,
            "relevance",
            "hot",
            "top",
            "new",
            "recent",
            "desc"
          ]);
          if (enumValue !== undefined) {
            value = enumValue;
            mapped = true;
          } else if (propSchema.type === "string" || !propSchema.type) {
            value = intent.sort;
            mapped = true;
          }
        }
      } else if (URL_KEYS.has(norm)) {
        const urls = intent.urls ? (Array.isArray(intent.urls) ? intent.urls : [intent.urls]) : [];
        if (urls.length) {
          if (type.includes("array") || norm.endsWith("s")) value = urls;
          else value = urls[0];
          mapped = true;
        }
      }

      if (!mapped && propSchema.default !== undefined) {
        value = propSchema.default;
        mapped = true;
      }

      if (!mapped && required.has(propName)) {
        if (Array.isArray(propSchema.enum) && propSchema.enum.length) {
          value = propSchema.enum[0];
          mapped = true;
        } else if (type.includes("boolean")) {
          value = false;
          mapped = true;
        } else if (type.includes("number") || type.includes("integer")) {
          value = Math.max(1, Math.min(Number(intent.limit) || 5, 20));
          mapped = true;
        } else if (type.includes("array")) {
          const candidate = intent.query || intent.location || "";
          if (String(candidate).trim() !== "") {
            value = [String(candidate)];
            mapped = true;
          }
        } else if (type.includes("string") || !type) {
          const candidate = intent.query || intent.location || "";
          if (String(candidate).trim() !== "") {
            value = String(candidate);
            mapped = true;
          }
        }
      }

      if (mapped && value !== undefined && value !== null && value !== "") {
        input[propName] = value;
      }
    }
  }
  return input;
}

/* ------------------------------------------------------------------ */
/* Normalizadores por tipo de dado                                     */
/* ------------------------------------------------------------------ */

function deriveSocialUrl(item, platform) {
  const direct = normalizeUrl(
    getField(item, [
      "url",
      "link",
      "postUrl",
      "post_url",
      "webUrl",
      "web_url",
      "permalink",
      "linkUrl",
      "link_url",
      "videoUrl",
      "video_url",
      "shareUrl",
      "share_url",
      "postLink",
      "post_link"
    ])
  );
  if (direct) return direct;
  if (/reddit/i.test(platform) && getField(item, ["permalink"])) {
    return `https://www.reddit.com${getField(item, ["permalink"])}`;
  }
  const id = getField(item, ["id", "tweetId", "tweet_id", "rest_id", "videoId", "video_id", "postId", "post_id", "shortCode", "short_code"]);
  const handle = toDisplayText(
    getField(item, ["author", "authorName", "author_name", "username", "userName", "user_name", "uniqueId", "unique_id", "screenName", "screen_name", "handle"])
  ).replace(/^@/, "");
  if (/twitter|x\s*\//i.test(platform)) {
    if (id && handle) return `https://x.com/${handle}/status/${id}`;
    if (handle) return `https://x.com/${handle}`;
  }
  if (/youtube/i.test(platform) && id) return `https://www.youtube.com/watch?v=${id}`;
  if (/tiktok/i.test(platform) && id) {
    return handle ? `https://www.tiktok.com/@${handle}/video/${id}` : `https://www.tiktok.com/video/${id}`;
  }
  if (/linkedin/i.test(platform)) return "https://www.linkedin.com/feed/";
  if (/facebook/i.test(platform)) return "https://www.facebook.com/";
  if (/reddit/i.test(platform) && id) {
    const subreddit = toDisplayText(getField(item, ["subreddit", "subredditName", "community"])).replace(/^r\//, "");
    if (subreddit) return `https://www.reddit.com/r/${subreddit}/comments/${id}`;
  }
  return "";
}

export function normalizeSocialItems(output, platform = "Social") {
  return extractMonidItems(output)
    .map((item) => {
      const text = String(
        getField(item, [
          "text",
          "fullText",
          "full_text",
          "caption",
          "description",
          "content",
          "body",
          "selftext",
          "message",
          "tweet",
          "postText",
          "post_text",
          "videoDescription",
          "video_description"
        ]) || ""
      )
        .replace(/\s+/g, " ")
        .trim();
      const rawTitle = String(
        getField(item, ["title", "headline", "name", "caption", "description"]) || text || ""
      )
        .replace(/\s+/g, " ")
        .trim();
      if (!text && !rawTitle) return null;

      const author =
        toDisplayText(
          getField(item, [
            "author",
            "authorName",
            "author_name",
            "user",
            "username",
            "handle",
            "screenName",
            "screen_name",
            "ownerUsername",
            "channelName",
            "channel_name",
            "fullName",
            "full_name",
            "uniqueId",
            "account"
          ])
        ) || platform;
      const publishedAt = normalizeDate(
        getField(item, [
          "publishedAt",
          "published_at",
          "createdAt",
          "created_at",
          "timestamp",
          "date",
          "time",
          "postDate",
          "post_date",
          "uploadDate",
          "upload_date",
          "takenAt",
          "taken_at",
          "scrapedAt"
        ])
      );

      const likes = toNumber(
        getField(item, [
          "likes",
          "likeCount",
          "like_count",
          "diggCount",
          "digg_count",
          "favoriteCount",
          "favorite_count",
          "reactions",
          "upvotes",
          "ups",
          "score",
          "points"
        ])
      );
      const comments = toNumber(
        getField(item, [
          "comments",
          "commentCount",
          "comment_count",
          "replies",
          "replyCount",
          "reply_count",
          "commentsCount"
        ])
      );
      const shares = toNumber(
        getField(item, [
          "shares",
          "shareCount",
          "share_count",
          "retweets",
          "retweetCount",
          "retweet_count",
          "repostCount",
          "repost_count",
          "reposts"
        ])
      );
      const views = toNumber(
        getField(item, [
          "views",
          "viewCount",
          "view_count",
          "playCount",
          "play_count",
          "plays",
          "impressions",
          "videoViewCount"
        ])
      );

      const engagement = Math.round(
        (likes || 0) + (comments || 0) * 2 + (shares || 0) * 3 + (views || 0) * 0.01
      );
      const title = (rawTitle || text).slice(0, 160);

      return {
        kind: "social",
        platform,
        author,
        title,
        text: text.slice(0, 300),
        url: deriveSocialUrl(item, platform),
        publishedAt,
        engagement,
        metrics: {
          likes: likes ?? null,
          comments: comments ?? null,
          shares: shares ?? null,
          views: views ?? null
        }
      };
    })
    .filter(Boolean)
    .slice(0, 8);
}

export function normalizeWebResults(output) {
  return extractMonidItems(output)
    .map((item) => {
      const url = normalizeUrl(getField(item, ["url", "link", "sourceUrl", "source_url", "href"]));
      const title = String(getField(item, ["title", "name", "headline"]) || "").trim();
      const rawSnippet = getField(item, [
        "snippet",
        "description",
        "markdown",
        "content",
        "text",
        "summary",
        "body",
        "excerpt"
      ]);
      const snippet = String(rawSnippet || "")
        .replace(/[#*_`>]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 260);
      if (!title && !snippet) return null;
      const publishedAt = normalizeDate(
        getField(item, ["publishedAt", "published_at", "publishedDate", "published_date", "date", "updatedAt", "updated_at"])
      );
      return {
        kind: "web",
        title: (title || snippet).slice(0, 170),
        url,
        snippet,
        source: toDisplayText(getField(item, ["source", "siteName", "site_name", "publisher"])) || hostnameOf(url) || "Web",
        publishedAt
      };
    })
    .filter(Boolean)
    .slice(0, 10);
}

function formatPrice(rawPrice, currencyFallback = "") {
  if (rawPrice === undefined || rawPrice === null || rawPrice === "") return "";
  if (typeof rawPrice === "object") {
    const raw = rawPrice.raw ?? rawPrice.formatted ?? rawPrice.display ?? rawPrice.price ?? rawPrice.value;
    return formatPrice(raw, rawPrice.currency || rawPrice.currencyCode || currencyFallback);
  }
  if (typeof rawPrice === "number") {
    const currency = String(currencyFallback || "USD");
    const symbol = currency === "USD" ? "$" : currency === "BRL" ? "R$" : currency === "EUR" ? "€" : `${currency} `;
    return `${symbol}${rawPrice.toFixed(2)}`;
  }
  return String(rawPrice).trim().slice(0, 32);
}

export function normalizeProductItems(output, source = "Amazon") {
  return extractMonidItems(output)
    .map((item) => {
      const title = String(
        getField(item, ["title", "name", "productTitle", "product_title", "productName", "product_name"]) || ""
      )
        .replace(/\s+/g, " ")
        .trim();
      if (!title) return null;

      const currencyFallback = String(
        getField(item, ["currency", "priceCurrency", "currencyCode", "currency_code"]) || ""
      );
      const rawPrice = getField(item, [
        "price",
        "priceValue",
        "price_value",
        "currentPrice",
        "current_price",
        "extractedPrice",
        "extracted_price",
        "priceCurrent",
        "salePrice",
        "sale_price",
        "buyboxPrice",
        "minPrice"
      ]);
      const price = formatPrice(rawPrice, currencyFallback);
      const priceValue = toNumber(rawPrice);
      const rating = toNumber(
        getField(item, ["rating", "stars", "averageRating", "average_rating", "starRating", "ratingValue"])
      );
      const reviews = toNumber(
        getField(item, [
          "reviews",
          "reviewCount",
          "review_count",
          "reviewsCount",
          "ratings",
          "numReviews",
          "totalReviews",
          "ratingsTotal"
        ])
      );
      const url = normalizeUrl(
        getField(item, ["url", "link", "productUrl", "product_url", "productLink", "product_link", "detailUrl"])
      );
      return {
        kind: "product",
        title: title.slice(0, 150),
        price,
        priceValue,
        rating: rating !== null ? Number(rating.toFixed(1)) : null,
        reviews: reviews ?? null,
        url,
        source
      };
    })
    .filter(Boolean)
    .slice(0, 6);
}

export function normalizeCompanyItems(output) {
  return extractMonidItems(output)
    .map((item) => {
      const name = String(
        getField(item, [
          "name",
          "organization_name",
          "organizationName",
          "company_name",
          "companyName",
          "account_name",
          "accountName"
        ]) || ""
      ).trim();
      if (!name) return null;

      const industry = toDisplayText(
        getField(item, ["industry", "industries", "sector", "primary_industry", "category"])
      );
      const employees = toNumber(
        getField(item, [
          "employee_count",
          "employeeCount",
          "estimated_num_employees",
          "num_employees",
          "employees",
          "company_size",
          "staffCount"
        ])
      );
      const city = toDisplayText(
        getField(item, ["city", "headquarters_city", "location", "headquarters", "hq_location"])
      );
      const country = toDisplayText(
        getField(item, ["country", "headquarters_country", "country_name"])
      );
      const location = uniqueStrings(
        [city, country].map((part) => part.replace(/\s+/g, " ").trim())
      ).join(", ");
      const website = normalizeUrl(
        getField(item, ["website_url", "websiteUrl", "website", "primary_domain", "domain", "organization_website"])
      );
      const linkedin = normalizeUrl(
        getField(item, ["linkedin_url", "linkedinUrl", "linkedin", "organization_linkedin_url"])
      );
      const description = String(
        getField(item, ["short_description", "shortDescription", "description", "tagline", "seo_description"]) || ""
      )
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 200);

      return {
        kind: "company",
        name: name.slice(0, 110),
        industry,
        employees: employees ? Math.round(employees) : null,
        location,
        website,
        linkedin,
        description
      };
    })
    .filter(Boolean)
    .slice(0, 6);
}

function extractNumeric(value) {
  const direct = toNumber(value);
  if (direct !== null) return direct;
  if (isObject(value)) {
    return toNumber(
      getField(value, ["speed", "value", "amount", "kmh", "kph", "mph", "mps", "degrees", "percent", "percentage"])
    );
  }
  return null;
}

export function normalizeWeatherItems(output, fallbackLocation = "Global") {
  const root = extractMonidItems(output)[0] || (isObject(output) ? output : null);
  if (!root) return [];

  const tempKeyEntry = (() => {
    for (const key of ["temperature", "temperatureC", "temperature_c", "temp", "tempC", "temp_c"]) {
      const found = deepFindEntry(root, [key]);
      if (found !== undefined) return { key, found };
    }
    return null;
  })();
  const fahrenheitEntry = tempKeyEntry
    ? null
    : (() => {
        for (const key of ["temperatureF", "temperature_f", "tempF", "temp_f"]) {
          const found = deepFindEntry(root, [key]);
          if (found !== undefined) return { key, found };
        }
        return null;
      })();

  const temperature = extractNumeric(tempKeyEntry?.found ?? fahrenheitEntry?.found);
  const condition = toDisplayText(
    deepFindEntry(root, [
      "condition",
      "conditions",
      "weather",
      "weatherDescription",
      "weather_description",
      "textDescription",
      "iconPhrase",
      "summary",
      "description",
      "main"
    ])
  );
  const feelsLike = extractNumeric(
    deepFindEntry(root, ["feelsLike", "feels_like", "apparentTemperature", "apparent_temperature", "heatIndex", "windChill"])
  );
  const humidity = extractNumeric(deepFindEntry(root, ["humidity", "relativeHumidity", "relative_humidity", "rh"]));
  const wind = extractNumeric(
    deepFindEntry(root, ["windSpeed", "wind_speed", "windspeed", "wind_kph", "wind_mph", "windGust", "wind", "wind_speed_kmh"])
  );
  const location =
    toDisplayText(
      getField(root, [
        "location",
        "city",
        "name",
        "stationName",
        "station_name",
        "resolvedAddress",
        "resolved_address",
        "address",
        "place"
      ])
    ) || fallbackLocation;

  if (temperature === null && !condition) return [];

  const unitRaw = toDisplayText(deepFindEntry(root, ["temperatureUnit", "temperature_unit", "unit", "units"]));
  const tempKeyLower = String(tempKeyEntry?.key || "").toLowerCase();
  const inferredUnit =
    fahrenheitEntry || tempKeyLower.endsWith("_f") || tempKeyLower.endsWith("f")
      ? "°F"
      : tempKeyLower.endsWith("_c") || tempKeyLower.endsWith("c")
        ? "°C"
        : "°";
  const unit = unitRaw
    ? `°${String(unitRaw).trim().replace(/^°/, "").toUpperCase().replace(/^CELSIUS$/, "C").slice(0, 1)}`
    : inferredUnit;

  return [
    {
      kind: "weather",
      location: location.slice(0, 60),
      temperature: temperature !== null ? Math.round(temperature) : null,
      unit,
      condition: condition.slice(0, 70),
      feelsLike: feelsLike !== null ? Math.round(feelsLike) : null,
      humidity: humidity !== null ? Math.round(humidity) : null,
      wind: wind !== null ? Math.round(wind) : null,
      updatedAt: new Date().toISOString()
    }
  ];
}

export function normalizeMarketItems(output, typeHint = "market") {
  const items = extractMonidItems(output);
  const normalized = items
    .map((item) => {
      const name = String(
        getField(item, [
          "name",
          "shortName",
          "short_name",
          "longName",
          "long_name",
          "title",
          "companyName",
          "company_name",
          "displayName",
          "display_name",
          "chain",
          "protocol",
          "symbol",
          "ticker"
        ]) || ""
      ).trim();
      const symbol = String(
        getField(item, ["symbol", "ticker", "code", "pair", "base", "tokenSymbol", "token_symbol", "gecko_id", "id"]) || ""
      ).trim();
      const tvl = extractNumeric(deepFindEntry(item, ["tvl", "totalLiquidityUSD", "total_value_locked", "totalValueLocked"]));
      const price = extractNumeric(
        deepFindEntry(item, ["price", "priceUSD", "price_usd", "regularMarketPrice", "current_price", "close", "last", "lastPrice", "quote", "rate"])
      );
      const changePercent = toPercent(
        deepFindEntry(item, [
          "changePercent",
          "regularMarketChangePercent",
          "percentChange",
          "priceChangePercent",
          "changesPercentage",
          "change_percent",
          "percent_change_24h",
          "price_change_percentage_24h",
          "pct_change",
          "change24h",
          "change_24h",
          "percent_change"
        ])
      );
      const change = extractNumeric(
        deepFindEntry(item, ["change", "regularMarketChange", "priceChange", "price_change", "change24h", "change_24h"])
      );
      const currency = String(getField(item, ["currency", "priceCurrency", "currency_code"]) || "").trim();
      const marketCap = extractNumeric(deepFindEntry(item, ["marketCap", "market_cap", "mcap"]));
      const volume = extractNumeric(deepFindEntry(item, ["volume", "totalVolume", "volume24h", "volume_24h"]));

      const isChain = typeHint === "blockchain" && tvl !== null && price === null;
      const value = isChain ? tvl : price ?? tvl;
      if (!name && !symbol) return null;
      if (value === null && changePercent === null) return null;

      return {
        kind: isChain ? "chain" : "quote",
        name: (name || symbol).slice(0, 70),
        symbol: symbol && symbol !== name ? symbol.slice(0, 16) : "",
        price: isChain ? null : price,
        tvl: isChain ? tvl : null,
        value,
        change,
        changePercent,
        currency,
        marketCap,
        volume
      };
    })
    .filter(Boolean);

  const seen = new Set();
  const unique = [];
  for (const item of normalized) {
    const key = `${item.name}|${item.symbol}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }
  return unique.slice(0, 10);
}

/* ------------------------------------------------------------------ */
/* Descoberta, inspeção e execução                                     */
/* ------------------------------------------------------------------ */

export function estimateResultCost(result, limit = 5) {
  const value = Number(result?.price?.amount?.value);
  if (!Number.isFinite(value)) return null;
  const type = String(result?.price?.type || "PER_CALL").toUpperCase();
  if (type.includes("RESULT")) return value * Math.max(1, limit);
  return value;
}

export function pickDiscoveryResult(results = [], options = {}) {
  const {
    preferredProviders = [],
    maxCostUsd = null,
    limit = 5,
    keywords = [],
    excludeKeys = []
  } = options;
  const preferred = new Set(preferredProviders);
  const excluded = new Set(excludeKeys);
  const keywordList = keywords.map((keyword) => String(keyword).toLowerCase()).filter(Boolean);

  let best = null;
  let bestScore = -Infinity;

  for (const result of Array.isArray(results) ? results : []) {
    if (!result?.provider || !result?.endpoint) continue;
    if (String(result.endpoint).includes("{") || String(result.endpoint).includes(":")) continue;
    const key = `${result.provider}|${result.endpoint}`;
    if (excluded.has(key)) continue;

    const cost = estimateResultCost(result, limit);
    if (maxCostUsd !== null && cost !== null && cost > maxCostUsd) continue;

    const haystack = `${result.provider} ${result.endpoint} ${result.description || ""} ${(result.tags || []).join(" ")}`.toLowerCase();
    let score = Number(result.score || 0) * 10;
    if (preferred.has(result.provider)) score += 4;
    if (SYNC_PREFERRED_PROVIDERS.has(result.provider)) score += 1;
    if (result.provider === "apify") score -= 2;
    if (cost !== null) score -= Math.min(4, cost * 60);
    score += keywordList.filter((keyword) => haystack.includes(keyword)).length * 1.5;

    if (score > bestScore) {
      bestScore = score;
      best = result;
    }
  }
  return best;
}

async function discoverEndpoints(apiKey, query) {
  const cached = discoveryCache.get(query);
  if (cached && Date.now() - cached.timestamp < ENDPOINT_CACHE_TTL_MS) {
    return cached.results;
  }
  const response = await monidFetch(apiKey, "/v1/discover", {
    body: { query, limit: 14 },
    timeoutMs: 4500
  });
  const results =
    response.ok && Array.isArray(response.data?.results) ? response.data.results : [];
  if (results.length) {
    discoveryCache.set(query, { timestamp: Date.now(), results });
  }
  return results;
}

async function inspectEndpoint(apiKey, provider, endpoint, timeoutMs = 4500) {
  const key = `${provider}|${endpoint}`;
  const cached = inspectCache.get(key);
  if (cached && Date.now() - cached.timestamp < ENDPOINT_CACHE_TTL_MS) {
    return cached.schema;
  }
  const response = await monidFetch(apiKey, "/v1/inspect", {
    body: { provider, endpoint },
    timeoutMs
  });
  if (!response.ok || !response.data) return null;
  const payload = response.data?.data || response.data;
  const schema = payload.input || payload.inputSchema || payload || {};
  inspectCache.set(key, { timestamp: Date.now(), schema });
  return schema;
}

async function runEndpoint(apiKey, candidate, input, deadline) {
  const timeoutMs = Math.max(600, Math.min(6000, remainingMs(deadline)));
  const response = await monidFetch(apiKey, "/v1/run", {
    body: { provider: candidate.provider, endpoint: candidate.endpoint, input },
    timeoutMs
  });
  const data = response.data;
  if (!data && !response.ok) return { ok: false };

  if (response.status === 202 && data?.runId) {
    let current = data;
    const waitUntil = Math.min(Date.now() + RUN_MAX_WAIT_MS, deadline);
    while (
      !TERMINAL_STATUSES.has(String(current.status || "").toUpperCase()) &&
      Date.now() < waitUntil
    ) {
      await sleep(POLL_INTERVAL_MS);
      if (Date.now() >= waitUntil) break;
      const poll = await monidFetch(apiKey, `/v1/runs/${encodeURIComponent(data.runId)}`, {
        method: "GET",
        timeoutMs: Math.min(4000, Math.max(600, waitUntil - Date.now()))
      });
      if (!poll.data) break;
      current = poll.data;
    }
    if (String(current.status || "").toUpperCase() === "COMPLETED") {
      return { ok: true, output: current.output };
    }
    return { ok: false };
  }

  if (isObject(data) && data.status !== undefined) {
    const statusOk = String(data.status).toUpperCase() === "COMPLETED";
    const providerHttp = Number(data.providerResponse?.httpStatus || 200);
    if (statusOk && providerHttp < 400 && data.output !== undefined) {
      return { ok: true, output: data.output };
    }
    return { ok: false };
  }

  if (response.ok && data !== null && data !== undefined) {
    return { ok: true, output: data };
  }
  return { ok: false };
}

function resolveSourceCandidate(results, source) {
  return pickDiscoveryResult(results, {
    preferredProviders: source.preferredProviders,
    maxCostUsd: source.maxCostUsd ?? null,
    limit: source.intent?.limit ?? 5,
    keywords: source.keywords
  });
}

async function executeSource(apiKey, source, ctx, deadline) {
  const intent =
    typeof source.intent === "function" ? source.intent(ctx) : { ...source.intent };
  const baseIntent = {
    language: "en",
    timeframe: "week",
    ...intent
  };

  let candidate = source.pin || null;
  let discovered = null;
  const tried = new Set();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (remainingMs(deadline) < 500) break;

    if (!candidate) {
      if (!discovered) {
        discovered = await discoverEndpoints(apiKey, source.discoveryQuery);
      }
      candidate = resolveSourceCandidate(discovered, {
        ...source,
        intent: { ...source.intent, ...baseIntent }
      });
    }
    if (!candidate) break;

    const key = `${candidate.provider}|${candidate.endpoint}`;
    if (tried.has(key)) break;
    tried.add(key);

    const schema = await inspectEndpoint(apiKey, candidate.provider, candidate.endpoint);
    if (schema) {
      const input = buildMonidInput(schema, baseIntent);
      const run = await runEndpoint(apiKey, candidate, input, deadline);
      if (run.ok && run.output !== undefined && run.output !== null) {
        const items = source.normalize(run.output);
        if (items.length) {
          return {
            sourceId: source.id,
            section: source.section,
            platform: source.platform || null,
            items,
            provider: candidate.provider,
            endpoint: candidate.endpoint
          };
        }
      }
    }

    // Falhou (input, preço, tempo etc.): tenta o próximo candidato descoberto.
    if (!discovered && !source.pin) {
      candidate = null;
      continue;
    }
    if (!discovered) {
      discovered = await discoverEndpoints(apiKey, source.discoveryQuery);
    }
    candidate = pickDiscoveryResult(discovered, {
      preferredProviders: source.preferredProviders,
      maxCostUsd: source.maxCostUsd ?? null,
      limit: source.intent?.limit ?? 5,
      keywords: source.keywords,
      excludeKeys: [...tried]
    });
  }

  return {
    sourceId: source.id,
    section: source.section,
    platform: source.platform || null,
    items: [],
    error: true
  };
}

/* ------------------------------------------------------------------ */
/* Plano de fontes por escopo                                          */
/* ------------------------------------------------------------------ */

function buildSourcePlan(ctx) {
  const isCountry = ctx.scope === "country";
  const place = isCountry ? ctx.nameEn || ctx.namePt || "" : "";
  const socialNews = isCountry ? `${place} news` : "world geopolitics";
  const socialBusiness = isCountry ? `${place} business` : "global economy business";
  const socialTech = isCountry ? `${place} technology` : "artificial intelligence technology";
  const webQuery = isCountry
    ? `${place} politics economy technology news`
    : "world geopolitics economy markets technology news";
  const marketplaceQuery = isCountry ? `${place} product` : "gold bar";
  const b2bQuery = isCountry ? place : "artificial intelligence";
  const weatherLocation = isCountry ? place : "New York";

  return [
    {
      id: "x",
      section: "social",
      platform: "X / Twitter",
      discoveryQuery: "search recent X twitter posts by keyword",
      preferredProviders: ["litescrape", "anyapi", "search1api", "tikhub", "apify", "twitterdata-io"],
      keywords: ["twitter", "tweet", "x.com"],
      maxCostUsd: 0.03,
      intent: { query: socialNews, limit: 5, timeframe: "week", sort: "relevance" },
      normalize: (output) => normalizeSocialItems(output, "X / Twitter")
    },
    {
      id: "reddit",
      section: "social",
      platform: "Reddit",
      pin: { provider: "litescrape", endpoint: "/reddit/search" },
      discoveryQuery: "search reddit posts by keyword",
      preferredProviders: ["litescrape", "anyapi", "apify"],
      keywords: ["reddit"],
      maxCostUsd: 0.02,
      intent: { query: socialNews, limit: 5, timeframe: "week", sort: "relevance" },
      normalize: (output) => normalizeSocialItems(output, "Reddit")
    },
    {
      id: "linkedin",
      section: "social",
      platform: "LinkedIn",
      discoveryQuery: "search linkedin posts by keyword",
      preferredProviders: ["litescrape", "anyapi", "ploid", "apify", "tikhub"],
      keywords: ["linkedin"],
      maxCostUsd: 0.03,
      intent: { query: socialBusiness, limit: 5, timeframe: "week", sort: "relevance" },
      normalize: (output) => normalizeSocialItems(output, "LinkedIn")
    },
    {
      id: "youtube",
      section: "social",
      platform: "YouTube",
      discoveryQuery: "search youtube videos by keyword",
      preferredProviders: ["litescrape", "anyapi", "tikhub", "search1api"],
      keywords: ["youtube", "video"],
      maxCostUsd: 0.02,
      intent: { query: isCountry ? `${place} news` : "world news geopolitics", limit: 5, timeframe: "week" },
      normalize: (output) => normalizeSocialItems(output, "YouTube")
    },
    {
      id: "tiktok",
      section: "social",
      platform: "TikTok",
      discoveryQuery: "search tiktok videos by keyword",
      preferredProviders: ["litescrape", "tikhub", "anyapi"],
      keywords: ["tiktok"],
      maxCostUsd: 0.02,
      intent: { query: isCountry ? place : "geopolitics", limit: 5, timeframe: "week" },
      normalize: (output) => normalizeSocialItems(output, "TikTok")
    },
    {
      id: "facebook",
      section: "social",
      platform: "Facebook",
      discoveryQuery: "search facebook posts by keyword",
      preferredProviders: ["litescrape", "anyapi", "apify"],
      keywords: ["facebook"],
      maxCostUsd: 0.02,
      intent: { query: isCountry ? `${place} news` : "world news", limit: 5, timeframe: "week" },
      normalize: (output) => normalizeSocialItems(output, "Facebook")
    },
    {
      id: "openweb",
      section: "openweb",
      platform: "Web",
      pin: { provider: "firecrawl", endpoint: "/search" },
      discoveryQuery: "web search query with results and snippets",
      preferredProviders: ["firecrawl", "exa", "tavily", "litescrape", "search1api", "context.dev"],
      keywords: ["search", "web"],
      maxCostUsd: 0.03,
      intent: { query: webQuery, limit: 8, timeframe: "week" },
      normalize: normalizeWebResults
    },
    {
      id: "marketplace",
      section: "marketplace",
      platform: "Amazon",
      pin: { provider: "litescrape", endpoint: "/amazon/search" },
      discoveryQuery: "search amazon products with prices and ratings",
      preferredProviders: ["litescrape", "anyapi", "serpapi", "apify"],
      keywords: ["amazon", "product"],
      maxCostUsd: 0.03,
      intent: { query: marketplaceQuery, limit: 5 },
      normalize: (output) => normalizeProductItems(output, "Amazon")
    },
    {
      id: "b2b",
      section: "b2b",
      platform: "B2B",
      discoveryQuery: "search companies by keyword with employee count and industry B2B",
      preferredProviders: ["apollo", "the-companies-api", "pdl", "fuseai", "outbound.dev", "strale"],
      keywords: ["compan", "organization", "b2b"],
      maxCostUsd: 0.06,
      intent: { query: b2bQuery, limit: 5, location: isCountry ? place : "" },
      normalize: normalizeCompanyItems
    },
    {
      id: "weather",
      section: "weather",
      platform: "Weather",
      discoveryQuery: "current weather conditions for city with temperature humidity wind",
      preferredProviders: ["weather-underground", "accuweather", "iqair"],
      keywords: ["weather", "temperature", "forecast"],
      maxCostUsd: 0.08,
      intent: {
        query: weatherLocation,
        location: weatherLocation,
        lat: ctx.lat,
        lon: ctx.lon,
        limit: 1
      },
      normalize: (output) => normalizeWeatherItems(output, weatherLocation)
    },
    {
      id: "markets",
      section: "markets",
      platform: "Markets",
      pin: { provider: "dataforseo", endpoint: "/serp/google-finance-markets" },
      discoveryQuery: "world stock market indexes quotes with price change percent",
      preferredProviders: ["dataforseo", "serpapi", "yahoo-finance", "nasdaq", "surf"],
      keywords: ["market", "index", "stock", "quote", "finance"],
      maxCostUsd: 0.03,
      intent: { language: "en", limit: 8, location: "United States" },
      normalize: (output) => normalizeMarketItems(output, "market")
    },
    {
      id: "blockchain",
      section: "blockchain",
      platform: "Blockchain",
      pin: { provider: "defillama", endpoint: "/api/v2/chains" },
      discoveryQuery: "top blockchains by TVL total value locked",
      preferredProviders: ["defillama", "surf"],
      keywords: ["blockchain", "chain", "tvl", "defi"],
      maxCostUsd: 0.02,
      intent: { limit: 8 },
      normalize: (output) => normalizeMarketItems(output, "blockchain")
    }
  ];
}

function buildSignals(socialItems = [], webItems = []) {
  const signals = [
    ...socialItems.map((item) => ({
      title: item.title,
      source: item.platform,
      platform: item.platform,
      url: item.url,
      publishedAt: item.publishedAt,
      summary: item.text,
      engagement: item.engagement,
      origin: "monid"
    })),
    ...webItems.map((item) => ({
      title: item.title,
      source: item.source || "Web",
      platform: "Web",
      url: item.url,
      publishedAt: item.publishedAt,
      summary: item.snippet,
      origin: "monid"
    }))
  ];

  const seen = new Set();
  const unique = [];
  for (const signal of signals) {
    if (!signal.title || !signal.url) continue;
    const key = signal.title.toLowerCase().replace(/[^a-z0-9à-ú\s]/gi, "").slice(0, 70);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(signal);
  }
  unique.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
  return unique.slice(0, 24);
}

/* ------------------------------------------------------------------ */
/* Entrada principal                                                   */
/* ------------------------------------------------------------------ */

export async function getMonidIntelligence({
  scope = "global",
  iso2 = "",
  iso3 = "",
  nameEn = "",
  namePt = "",
  region = "Global",
  lat = null,
  lon = null,
  apiKey = process.env.MONID_API_KEY
} = {}) {
  const key = String(apiKey || "").trim();
  if (!key) return emptyMonidPayload();

  const isCountry = scope === "country";
  const cacheKey = isCountry ? `country:${String(iso2 || nameEn || namePt).toUpperCase()}` : "global";
  const now = Date.now();
  const cached = scopeCache.get(cacheKey);
  if (cached && now - cached.timestamp < cached.ttlMs) {
    return cached.data;
  }

  const ctx = {
    scope: isCountry ? "country" : "global",
    iso2,
    iso3,
    nameEn,
    namePt,
    region,
    lat: lat !== null && lat !== "" && Number.isFinite(Number(lat)) ? Number(lat) : null,
    lon: lon !== null && lon !== "" && Number.isFinite(Number(lon)) ? Number(lon) : null
  };

  const deadline = now + BUDGET_MS;
  const plan = buildSourcePlan(ctx);

  const tasks = plan.map((source) =>
    withTimeout(executeSource(key, source, ctx, deadline), remainingMs(deadline) + 250, {
      sourceId: source.id,
      section: source.section,
      platform: source.platform || null,
      items: [],
      error: true
    })
  );

  const settled = await Promise.allSettled(tasks);
  const results = settled
    .map((entry) => (entry.status === "fulfilled" ? entry.value : null))
    .filter(Boolean);

  const socialItems = [];
  const bySection = new Map();
  const providers = new Set();
  const sources = [];

  for (const result of results) {
    if (!result || !Array.isArray(result.items) || !result.items.length) continue;
    if (result.provider) providers.add(result.provider);
    sources.push({
      section: result.section,
      platform: result.platform,
      provider: result.provider || "",
      endpoint: result.endpoint || "",
      count: result.items.length
    });
    if (result.section === "social") {
      result.items.forEach((item) => socialItems.push({ ...item, platform: item.platform || result.platform }));
    } else {
      const existing = bySection.get(result.section) || [];
      bySection.set(result.section, existing.concat(result.items));
    }
  }

  const sections = [];
  for (const meta of SECTION_META) {
    let items = meta.id === "social" ? socialItems : bySection.get(meta.id) || [];
    if (!items.length) continue;
    if (meta.id === "social") {
      const seen = new Set();
      items = items.filter((item) => {
        const dedupeKey = `${item.platform}|${item.url || item.title}`.toLowerCase();
        if (seen.has(dedupeKey)) return false;
        seen.add(dedupeKey);
        return true;
      });
      items = items
        .sort((a, b) => (b.engagement || 0) - (a.engagement || 0))
        .slice(0, 18);
    } else if (meta.id === "openweb") {
      items = items.slice(0, 8);
    } else if (meta.id === "marketplace") {
      items = items.slice(0, 6);
    } else if (meta.id === "b2b") {
      items = items.slice(0, 6);
    } else if (meta.id === "weather") {
      items = items.slice(0, 1);
    } else {
      items = items.slice(0, 8);
    }
    sections.push({ id: meta.id, title: meta.title, count: items.length, items });
  }

  const signals = buildSignals(
    sections.find((section) => section.id === "social")?.items || [],
    sections.find((section) => section.id === "openweb")?.items || []
  );

  const totalSignals = sections.reduce((sum, section) => sum + section.items.length, 0);
  const payload = {
    enabled: true,
    generatedAt: new Date().toISOString(),
    stats: {
      totalSignals,
      articleSignals: signals.length,
      sections: sections.length,
      providers: [...providers],
      sources
    },
    sections,
    signals
  };

  scopeCache.set(cacheKey, {
    timestamp: Date.now(),
    data: payload,
    ttlMs: totalSignals > 0 ? CACHE_TTL_MS : FAILURE_CACHE_TTL_MS
  });

  return payload;
}

/** Uso em testes: limpa os caches em memória. */
export function resetMonidCaches() {
  scopeCache.clear();
  discoveryCache.clear();
  inspectCache.clear();
}
