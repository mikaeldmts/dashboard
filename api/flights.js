/**
 * Flight Radar Geopolítico — dados reais de voo e de restrições de espaço aéreo.
 *
 * Fontes (todas públicas e verificáveis, sem dados simulados):
 *  - OpenSky Network /states/all ......... posições ADS-B ao vivo das aeronaves.
 *  - Aviation Weather Center (NOAA) ...... SIGMETs internacionais e dos EUA,
 *    com polígonos oficiais das áreas afetadas.
 *  - FAA NAS Status ...................... fechamentos de aeroporto, ground
 *    stops e ground delays publicados pela FAA (derivados de NOTAM).
 *
 * Tudo é buscado aqui no servidor: nenhuma credencial chega ao navegador.
 * O cache em memória respeita o orçamento de créditos da OpenSky (o plano
 * anônimo permite ~400 créditos/dia e uma consulta global custa 4).
 */

import { getSearchParams, methodNotAllowed, sendError, sendJson } from "./_lib/http.js";

const OPENSKY_DEFAULT_BASE = "https://opensky-network.org";
// Opcional: proxy próprio (ex.: Cloudflare Worker) quando a hospedagem está
// bloqueada pela OpenSky — a Vercel roda em AWS e a OpenSky bloqueia IPs de
// nuvem/hyperscaler. O Worker também pode guardar as credenciais OAuth2.
const OPENSKY_PROXY_URL = (process.env.OPENSKY_PROXY_URL || "").replace(/\/+$/, "");
const OPENSKY_PROXY_TOKEN = process.env.OPENSKY_PROXY_TOKEN || "";

function openskyStatesUrl() {
  return `${OPENSKY_PROXY_URL || OPENSKY_DEFAULT_BASE}/api/states/all`;
}
const OPENSKY_TOKEN_URL =
  "https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token";
const SIGMET_URL = "https://aviationweather.gov/api/data/isigmet?format=json";
const AIRSIGMET_URL = "https://aviationweather.gov/api/data/airsigmet?format=json";
const FAA_NAS_URL = "https://nasstatus.faa.gov/api/airport-status-information";

const OPEN_SKY_PORTAL = "https://opensky-network.org/";
const AWC_PORTAL = "https://aviationweather.gov/gfa/";
const FAA_PORTAL = "https://nasstatus.faa.gov/";
const FAA_NOTAM_SEARCH = "https://notams.aim.faa.gov/notamSearch/";
const SAFE_AIRSPACE = "https://safeairspace.net/";

const DEFAULT_AIRCRAFT_LIMIT = 1500;
const MAX_AIRCRAFT_LIMIT = 2600;

function intFromEnv(name, fallback, min, max) {
  const value = Number.parseInt(process.env[name] || "", 10);
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

// 55s: mantém a sensação de tempo quase real mesmo com o cache do provedor.
const STATES_TTL_MS = intFromEnv("OPENSKY_CACHE_SECONDS", 55, 20, 600) * 1000;
const RESTRICTIONS_TTL_MS = 5 * 60 * 1000;

let statesCache = { fetchedAt: 0, aircraft: [], totalTracked: 0, source: null };
let statesInflight = null;
let restrictionsCache = { fetchedAt: 0, data: null };
let restrictionsInflight = null;
let tokenCache = { token: null, expiresAt: 0 };

function clampText(value, maxLength) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

async function fetchJson(url, { headers = {}, timeoutMs = 15000 } = {}) {
  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "Mikael-Observatory/1.0", ...headers },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) {
    const error = new Error(`HTTP ${res.status} em ${new URL(url).host}`);
    error.statusCode = res.status;
    throw error;
  }
  return { data: await res.json(), headers: res.headers };
}

/**
 * Traduz a falha da OpenSky em um diagnóstico verificável: limite de créditos,
 * credencial recusada ou rede bloqueada (caso das hospedagens em AWS).
 */
function describeOpenSkyFailure(error) {
  const cause = error?.cause;
  // O undici agrupa tentativas IPv4/IPv6: o código real pode estar no primeiro erro.
  const nested = Array.isArray(cause?.errors) ? cause.errors[0] : null;
  const code = cause?.code || cause?.errno || nested?.code || nested?.errno || error?.code || null;
  const causeMessage = cause?.message || nested?.message || null;
  const statusCode = Number.isFinite(error?.statusCode) ? error.statusCode : null;
  const base = {
    statusCode,
    code,
    message: error?.message || "erro desconhecido",
    cause: causeMessage
  };

  if (statusCode === 429) {
    return {
      ...base,
      kind: "quota",
      warning:
        "A OpenSky recusou a consulta por limite de créditos (HTTP 429). Configure OPENSKY_CLIENT_ID/OPENSKY_CLIENT_SECRET para ampliar a cota; o último retrato confirmado continua na tela."
    };
  }
  if (statusCode === 401 || statusCode === 403) {
    return {
      ...base,
      kind: "auth",
      warning: `A OpenSky recusou as credenciais (HTTP ${statusCode}). Revise OPENSKY_CLIENT_ID/OPENSKY_CLIENT_SECRET — o ID do API client termina em -api-client e não é o login do site.`
    };
  }
  if (statusCode) {
    return { ...base, kind: "http", warning: `A OpenSky respondeu HTTP ${statusCode}.` };
  }
  return {
    ...base,
    kind: "network",
    warning:
      "Sem conexão com a OpenSky: o provedor bloqueia IPs de nuvem/hyperscaler (AWS, onde a Vercel roda). Nem a conta nem o API client contornam esse bloqueio por si só — é preciso consultar a OpenSky por um proxy fora da AWS (OPENSKY_PROXY_URL). A ausência de aeronaves aqui não indica fechamento do espaço aéreo."
  };
}

/* ------------------------------------------------------------------ OpenSky */

async function getOpenSkyToken() {
  const clientId = process.env.OPENSKY_CLIENT_ID;
  const clientSecret = process.env.OPENSKY_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  if (tokenCache.token && Date.now() < tokenCache.expiresAt - 60_000) return tokenCache.token;

  const res = await fetch(OPENSKY_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: clientId,
      client_secret: clientSecret
    }),
    signal: AbortSignal.timeout(12000)
  });
  if (!res.ok) throw new Error(`OpenSky auth HTTP ${res.status}`);
  const payload = await res.json();
  tokenCache = {
    token: payload.access_token || null,
    expiresAt: Date.now() + Math.max(60, Number(payload.expires_in) || 1800) * 1000
  };
  return tokenCache.token;
}

function normalizeState(row) {
  if (!Array.isArray(row)) return null;
  const [
    icao24,
    callsign,
    originCountry,
    timePosition,
    lastContact,
    lon,
    lat,
    baroAltitude,
    onGround,
    velocity,
    trueTrack,
    verticalRate,
    ,
    geoAltitude,
    squawk
  ] = row;

  if (!icao24 || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;

  const altitude = Number.isFinite(baroAltitude)
    ? baroAltitude
    : Number.isFinite(geoAltitude)
      ? geoAltitude
      : null;

  return {
    icao24: String(icao24),
    callsign: clampText(callsign, 12).toUpperCase(),
    country: clampText(originCountry, 42),
    lat: Number(lat.toFixed(4)),
    lon: Number(lon.toFixed(4)),
    altitude: altitude == null ? null : Math.round(altitude),
    onGround: Boolean(onGround),
    velocity: Number.isFinite(velocity) ? Math.round(velocity) : null,
    heading: Number.isFinite(trueTrack) ? Math.round(trueTrack) : null,
    verticalRate: Number.isFinite(verticalRate) ? Math.round(verticalRate) : null,
    squawk: squawk ? String(squawk) : null,
    lastContact: Number.isFinite(lastContact) ? Math.round(lastContact * 1000) : null,
    lastPosition: Number.isFinite(timePosition) ? Math.round(timePosition * 1000) : null
  };
}

/**
 * Mantém a distribuição geográfica quando o provedor devolve mais aeronaves
 * do que caberia em um payload razoável: amostragem determinística por passo.
 */
function thinAircraft(aircraft, limit) {
  if (aircraft.length <= limit) return { list: aircraft, truncated: false };
  const stride = aircraft.length / limit;
  const list = [];
  for (let i = 0; i < limit; i += 1) {
    list.push(aircraft[Math.floor(i * stride)]);
  }
  return { list, truncated: true };
}

async function refreshStates() {
  const url = openskyStatesUrl();
  const headersFor = (token) => ({
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(OPENSKY_PROXY_TOKEN ? { "x-proxy-token": OPENSKY_PROXY_TOKEN } : {})
  });

  let token = await getOpenSkyToken();
  let result;
  try {
    result = await fetchJson(url, { headers: headersFor(token), timeoutMs: 20000 });
  } catch (error) {
    // Token expirado (30 min): descarta o cache e tenta uma única vez de novo.
    if (token && error?.statusCode === 401) {
      tokenCache = { token: null, expiresAt: 0 };
      token = await getOpenSkyToken();
      result = await fetchJson(url, { headers: headersFor(token), timeoutMs: 20000 });
    } else {
      throw error;
    }
  }
  const { data, headers: responseHeaders } = result;

  const aircraft = (Array.isArray(data?.states) ? data.states : [])
    .map(normalizeState)
    .filter(Boolean);

  statesCache = {
    fetchedAt: Date.now(),
    aircraft,
    totalTracked: aircraft.length,
    source: {
      id: "opensky",
      name: "OpenSky Network",
      url: OPEN_SKY_PORTAL,
      authenticated: Boolean(token),
      providerTime: Number.isFinite(data?.time) ? data.time * 1000 : null,
      creditsRemaining: responseHeaders.get("x-rate-limit-remaining")
        ? Number(responseHeaders.get("x-rate-limit-remaining"))
        : null
    }
  };
  return statesCache;
}

async function getStates() {
  const age = Date.now() - statesCache.fetchedAt;
  if (statesCache.aircraft.length && age < STATES_TTL_MS) {
    return {
      ...statesCache,
      stale: false,
      cacheAgeSeconds: Math.round(age / 1000),
      warning: null,
      sourceError: null
    };
  }
  if (statesInflight) return statesInflight;

  statesInflight = (async () => {
    try {
      const fresh = await refreshStates();
      return { ...fresh, stale: false, cacheAgeSeconds: 0, warning: null, sourceError: null };
    } catch (error) {
      const failure = describeOpenSkyFailure(error);
      error.openskyFailure = failure;
      // Falha na fonte: preserva o último retrato real e avisa que ele envelheceu.
      if (statesCache.aircraft.length) {
        const ageMs = Date.now() - statesCache.fetchedAt;
        return {
          ...statesCache,
          stale: true,
          cacheAgeSeconds: Math.round(ageMs / 1000),
          sourceError: failure,
          warning: `${failure.warning} Exibindo o último retrato confirmado (${Math.round(ageMs / 1000)}s atrás).`
        };
      }
      throw error;
    } finally {
      statesInflight = null;
    }
  })();

  return statesInflight;
}

/* ------------------------------------------------- restrições de espaço aéreo */

const HAZARD_LABELS = {
  VA: "Cinzas vulcânicas",
  TS: "Tempestade severa",
  TSGR: "Tempestade com granizo",
  TC: "Ciclone tropical",
  TURB: "Turbulência severa",
  ICE: "Gelo em voo",
  IFR: "Baixa visibilidade",
  MTW: "Onda de montanha",
  DS: "Tempestade de poeira",
  SS: "Tempestade de areia",
  GR: "Granizo",
  WS: "Cisalhamento de vento",
  CONVECTIVE: "Convecção severa",
  TURBULENCE: "Turbulência",
  ICING: "Gelo em voo",
  AIRMET: "AIRMET"
};

const HAZARD_SEVERITY = {
  VA: "high",
  TC: "high",
  TS: "high",
  TSGR: "high",
  TURB: "medium",
  ICE: "medium",
  IFR: "medium",
  MTW: "medium",
  DS: "medium",
  SS: "medium",
  GR: "medium",
  WS: "medium",
  CONVECTIVE: "high"
};

// Coordenadas publicadas dos principais aeroportos citados pela FAA NAS Status.
const US_AIRPORTS = {
  ATL: [33.6407, -84.4277],
  LAX: [33.9416, -118.4085],
  ORD: [41.9742, -87.9073],
  DFW: [32.8998, -97.0403],
  DEN: [39.8561, -104.6737],
  JFK: [40.6413, -73.7781],
  SFO: [37.6213, -122.379],
  SEA: [47.4502, -122.3088],
  LAS: [36.084, -115.1537],
  MCO: [28.4312, -81.3081],
  MIA: [25.7959, -80.287],
  PHX: [33.4342, -112.0116],
  IAH: [29.9902, -95.3368],
  BOS: [42.3656, -71.0096],
  MSP: [44.8848, -93.2223],
  FLL: [26.0742, -80.1506],
  EWR: [40.6895, -74.1745],
  DTW: [42.2162, -83.3554],
  PHL: [39.8744, -75.2424],
  LGA: [40.7769, -73.874],
  BWI: [39.1774, -76.6684],
  SLC: [40.7899, -111.9791],
  SAN: [32.7338, -117.1933],
  IAD: [38.9531, -77.4565],
  DCA: [38.8512, -77.0402],
  TPA: [27.9755, -82.5332],
  PDX: [45.5898, -122.5951],
  HNL: [21.3187, -157.9225],
  AUS: [30.1975, -97.6664],
  BNA: [36.1263, -86.6774],
  MDW: [41.7868, -87.7522],
  STL: [38.7487, -90.37],
  RDU: [35.8801, -78.788],
  SMF: [38.6954, -121.5908],
  SJC: [37.3639, -121.9289],
  OAK: [37.7126, -122.2197],
  CLE: [41.41, -81.8498],
  MCI: [39.2976, -94.7139],
  SAT: [29.5337, -98.4698],
  IND: [39.7173, -86.2944],
  PIT: [40.4915, -80.2329],
  CMH: [39.998, -82.8919],
  CVG: [39.0488, -84.6678],
  TEB: [40.8501, -74.0608],
  HPN: [41.067, -73.7076],
  DAL: [32.8471, -96.8518],
  HOU: [29.6454, -95.2789],
  MSY: [29.9934, -90.258],
  JAX: [30.4941, -81.6879],
  RSW: [26.5362, -81.7552],
  PBI: [26.6832, -80.0956],
  BUF: [42.9405, -78.7322],
  ABQ: [35.0402, -106.6092],
  ANC: [61.1743, -149.9982]
};

function cleanPolygon(coords) {
  if (!Array.isArray(coords)) return null;
  const points = coords
    .map((point) => {
      const lon = Number(point?.lon ?? point?.[0]);
      const lat = Number(point?.lat ?? point?.[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
      return [Number(lon.toFixed(3)), Number(lat.toFixed(3))];
    })
    .filter(Boolean);
  return points.length >= 3 ? points : null;
}

function centroid(points) {
  if (!points?.length) return null;
  const sum = points.reduce((acc, [lon, lat]) => [acc[0] + lon, acc[1] + lat], [0, 0]);
  return [Number((sum[0] / points.length).toFixed(3)), Number((sum[1] / points.length).toFixed(3))];
}

function normalizeSigmet(raw, { international }) {
  const icaoId = clampText(raw?.icaoId, 8);
  const fir = clampText(raw?.firName || raw?.firId || raw?.icaoId, 64);
  if (!icaoId && !fir) return null;

  const hazard = clampText(raw?.hazard, 16).toUpperCase() || "SIGMET";
  const hazardLabel = HAZARD_LABELS[hazard] || (international ? "SIGMET internacional" : hazard);
  const qualifier = clampText(raw?.qualifier, 160);
  const validFrom = Number.isFinite(raw?.validTimeFrom) ? raw.validTimeFrom * 1000 : null;
  const validTo = Number.isFinite(raw?.validTimeTo) ? raw.validTimeTo * 1000 : null;
  const coords = cleanPolygon(raw?.coords);
  const seriesId = clampText(raw?.seriesId, 12);
  const isAirSigmet = !international;

  const top = Number.isFinite(raw?.top) ? raw.top : null;
  const base = Number.isFinite(raw?.base) ? raw.base : null;
  const levels =
    base != null && top != null
      ? `Níveis FL${Math.round(base / 100)}–FL${Math.round(top / 100)}`
      : top != null
        ? `Até FL${Math.round(top / 100)}`
        : null;

  return {
    id: `${isAirSigmet ? "airsigmet" : "isigmet"}-${icaoId}-${seriesId || "x"}-${validFrom || 0}`,
    kind: "airspace",
    category: isAirSigmet ? "sigmet-us" : "sigmet-intl",
    severity: HAZARD_SEVERITY[hazard] || "medium",
    hazard: hazardLabel,
    title: `${isAirSigmet ? "SIGMET" : "SIGMET internacional"} · ${hazardLabel}`,
    region: fir || icaoId,
    country: null,
    description: qualifier || clampText(raw?.rawSigmet, 240) || "Área publicada pelo provedor oficial.",
    levels,
    publishedAt: raw?.receiptTime || raw?.creationTime || null,
    validFrom,
    validTo,
    geometry: coords,
    center: centroid(coords),
    source: {
      name: isAirSigmet ? "Aviation Weather Center (SIGMET EUA)" : "Aviation Weather Center (SIGMET internacional)",
      url: AWC_PORTAL
    }
  };
}

function parseNasStatus(xml) {
  const items = [];
  const updateTime = /<Update_Time>([^<]+)<\/Update_Time>/.exec(xml)?.[1] || null;
  const updates = {};
  const block = (name) => {
    const match = new RegExp(`<Delay_type>\\s*<Name>${name}</Name>([\\s\\S]*?)</Delay_type>`).exec(xml);
    return match ? match[1] : "";
  };

  const groundStops = block("Ground Stop Programs");
  for (const match of groundStops.matchAll(/<Program>([\s\S]*?)<\/Program>/g)) {
    const body = match[1];
    const airport = clampText(/<ARPT>([^<]*)<\/ARPT>/.exec(body)?.[1], 5).toUpperCase();
    if (!airport) continue;
    const reason = clampText(/<Reason>([^<]*)<\/Reason>/.exec(body)?.[1], 200);
    const end = clampText(/<End_Time>([^<]*)<\/End_Time>/.exec(body)?.[1], 40);
    const coords = US_AIRPORTS[airport] || null;
    items.push({
      id: `faa-ground-stop-${airport}-${end}`,
      kind: "airport",
      category: "ground-stop",
      severity: "high",
      hazard: "Ground stop",
      title: `Ground stop · ${airport}`,
      region: airport,
      country: "Estados Unidos",
      description: [reason && `Motivo informado: ${reason}.`, end && `Previsão de término: ${end}.`]
        .filter(Boolean)
        .join(" "),
      publishedAt: updateTime,
      validFrom: null,
      validTo: null,
      geometry: null,
      center: coords ? [coords[1], coords[0]] : null,
      source: { name: "FAA NAS Status", url: FAA_PORTAL }
    });
  }

  const groundDelays = block("Ground Delay Programs");
  for (const match of groundDelays.matchAll(/<Ground_Delay>([\s\S]*?)<\/Ground_Delay>/g)) {
    const body = match[1];
    const airport = clampText(/<ARPT>([^<]*)<\/ARPT>/.exec(body)?.[1], 5).toUpperCase();
    if (!airport) continue;
    const reason = clampText(/<Reason>([^<]*)<\/Reason>/.exec(body)?.[1], 200);
    const avg = clampText(/<Avg>([^<]*)<\/Avg>/.exec(body)?.[1], 60);
    const max = clampText(/<Max>([^<]*)<\/Max>/.exec(body)?.[1], 60);
    const coords = US_AIRPORTS[airport] || null;
    items.push({
      id: `faa-ground-delay-${airport}-${avg}`,
      kind: "airport",
      category: "ground-delay",
      severity: "medium",
      hazard: "Ground delay",
      title: `Ground delay · ${airport}`,
      region: airport,
      country: "Estados Unidos",
      description: [
        reason && `Motivo informado: ${reason}.`,
        avg && `Atraso médio: ${avg}.`,
        max && `Atraso máximo: ${max}.`
      ]
        .filter(Boolean)
        .join(" "),
      publishedAt: updateTime,
      validFrom: null,
      validTo: null,
      geometry: null,
      center: coords ? [coords[1], coords[0]] : null,
      source: { name: "FAA NAS Status", url: FAA_PORTAL }
    });
  }

  const closures = block("Airport Closures");
  for (const match of closures.matchAll(/<Airport>([\s\S]*?)<\/Airport>/g)) {
    const body = match[1];
    const airport = clampText(/<ARPT>([^<]*)<\/ARPT>/.exec(body)?.[1], 5).toUpperCase();
    if (!airport) continue;
    const reason = clampText(/<Reason>([^<]*)<\/Reason>/.exec(body)?.[1], 320);
    const start = clampText(/<Start>([^<]*)<\/Start>/.exec(body)?.[1], 60);
    const reopen = clampText(/<Reopen>([^<]*)<\/Reopen>/.exec(body)?.[1], 60);
    const coords = US_AIRPORTS[airport] || null;
    items.push({
      id: `faa-closure-${airport}-${start}`,
      kind: "airport",
      category: "airport-closure",
      severity: "high",
      hazard: "Restrição de aeroporto",
      title: `Restrição publicada · ${airport}`,
      region: airport,
      country: "Estados Unidos",
      description: [reason, start && `Início: ${start}.`, reopen && `Reabertura: ${reopen}.`]
        .filter(Boolean)
        .join(" "),
      publishedAt: updateTime,
      validFrom: null,
      validTo: null,
      geometry: null,
      center: coords ? [coords[1], coords[0]] : null,
      source: { name: "FAA NAS Status (NOTAM aeroportuário)", url: FAA_PORTAL }
    });
  }

  return { items, updateTime, updates };
}

async function refreshRestrictions() {
  const sources = [];

  const [intl, us, nas] = await Promise.all([
    fetchJson(SIGMET_URL, { timeoutMs: 15000 })
      .then((result) => {
        sources.push({ id: "awc-isigmet", name: "SIGMET internacional · Aviation Weather Center", url: AWC_PORTAL, status: "live" });
        return Array.isArray(result.data) ? result.data : [];
      })
      .catch(() => {
        sources.push({ id: "awc-isigmet", name: "SIGMET internacional · Aviation Weather Center", url: AWC_PORTAL, status: "unavailable" });
        return [];
      }),
    fetchJson(AIRSIGMET_URL, { timeoutMs: 15000 })
      .then((result) => {
        sources.push({ id: "awc-airsigmet", name: "SIGMET EUA · Aviation Weather Center", url: AWC_PORTAL, status: "live" });
        return Array.isArray(result.data) ? result.data : [];
      })
      .catch(() => {
        sources.push({ id: "awc-airsigmet", name: "SIGMET EUA · Aviation Weather Center", url: AWC_PORTAL, status: "unavailable" });
        return [];
      }),
    fetch(FAA_NAS_URL, {
      headers: { Accept: "application/xml, text/xml", "User-Agent": "Mikael-Observatory/1.0" },
      signal: AbortSignal.timeout(15000)
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const xml = await res.text();
        sources.push({ id: "faa-nas", name: "FAA NAS Status", url: FAA_PORTAL, status: "live" });
        return parseNasStatus(xml);
      })
      .catch(() => {
        sources.push({ id: "faa-nas", name: "FAA NAS Status", url: FAA_PORTAL, status: "unavailable" });
        return { items: [], updateTime: null };
      })
  ]);

  const items = [
    ...intl.map((raw) => normalizeSigmet(raw, { international: true })),
    ...us.map((raw) => normalizeSigmet(raw, { international: false })),
    ...nas.items
  ].filter(Boolean);

  const severityRank = { high: 0, medium: 1, low: 2 };
  items.sort((a, b) => {
    const bySeverity = (severityRank[a.severity] ?? 3) - (severityRank[b.severity] ?? 3);
    if (bySeverity !== 0) return bySeverity;
    return (b.validTo || 0) - (a.validTo || 0);
  });

  const data = {
    fetchedAt: Date.now(),
    items: items.slice(0, 150),
    total: items.length,
    sources,
    references: [
      { name: "FAA NOTAM Search (EUA)", url: FAA_NOTAM_SEARCH },
      { name: "OPSGROUP Safe Airspace (zonas de risco)", url: SAFE_AIRSPACE },
      { name: "FAA NAS Status", url: FAA_PORTAL },
      { name: "Aviation Weather Center · GFA/SIGMET", url: AWC_PORTAL }
    ]
  };

  restrictionsCache = { fetchedAt: Date.now(), data };
  return data;
}

async function getRestrictions() {
  const age = Date.now() - restrictionsCache.fetchedAt;
  if (restrictionsCache.data && age < RESTRICTIONS_TTL_MS) {
    return { ...restrictionsCache.data, cacheAgeSeconds: Math.round(age / 1000) };
  }
  if (restrictionsInflight) return restrictionsInflight;

  restrictionsInflight = (async () => {
    try {
      const fresh = await refreshRestrictions();
      return { ...fresh, cacheAgeSeconds: 0 };
    } catch (error) {
      if (restrictionsCache.data) {
        return {
          ...restrictionsCache.data,
          cacheAgeSeconds: Math.round((Date.now() - restrictionsCache.fetchedAt) / 1000),
          warning: "Fontes de restrição indisponíveis agora. Exibindo o último retrato confirmado."
        };
      }
      throw error;
    } finally {
      restrictionsInflight = null;
    }
  })();

  return restrictionsInflight;
}

/* --------------------------------------------------------------- handler */

export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== "GET") return methodNotAllowed(res, ["GET", "OPTIONS"]);

  const params = getSearchParams(req);
  const mode = params.get("mode") || "all";
  const limit = Math.min(
    MAX_AIRCRAFT_LIMIT,
    Math.max(50, Number.parseInt(params.get("limit") || "", 10) || DEFAULT_AIRCRAFT_LIMIT)
  );

  try {
    if (mode === "restrictions") {
      const restrictions = await getRestrictions();
      res.setHeader("Cache-Control", "public, s-maxage=120, stale-while-revalidate=300");
      return sendJson(res, 200, { mode, ...restrictions, serverTime: Date.now() });
    }

    if (mode === "states") {
      const snapshot = await getStates();
      const { list, truncated } = thinAircraft(snapshot.aircraft, limit);
      res.setHeader(
        "Cache-Control",
        `public, s-maxage=${Math.max(10, Math.round(STATES_TTL_MS / 1000) - 10)}, stale-while-revalidate=120`
      );
      return sendJson(res, 200, {
        mode,
        status: snapshot.stale ? "stale" : "live",
        fetchedAt: snapshot.fetchedAt,
        cacheAgeSeconds: snapshot.cacheAgeSeconds,
        warning: snapshot.warning,
        sourceError: snapshot.sourceError || null,
        source: snapshot.source,
        totalTracked: snapshot.totalTracked,
        returned: list.length,
        truncated,
        aircraft: list,
        serverTime: Date.now()
      });
    }

    if (mode === "all") {
      const [snapshot, restrictions] = await Promise.all([
        getStates().catch((error) => ({ error })),
        getRestrictions().catch((error) => ({ error }))
      ]);

      const statesOk = !snapshot.error;
      const restrictionsOk = !restrictions.error;
      const aircraft = statesOk ? thinAircraft(snapshot.aircraft, limit) : { list: [], truncated: false };

      res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=120");
      return sendJson(res, statesOk || restrictionsOk ? 200 : 502, {
        mode,
        status: !statesOk
          ? "unavailable"
          : snapshot.stale || !restrictionsOk
            ? "partial"
            : "live",
        fetchedAt: statesOk ? snapshot.fetchedAt : null,
        cacheAgeSeconds: statesOk ? snapshot.cacheAgeSeconds : null,
        warning: statesOk
          ? snapshot.warning
          : snapshot.error?.openskyFailure?.warning || "Não foi possível consultar a OpenSky agora.",
        sourceError: statesOk ? null : snapshot.error?.openskyFailure || null,
        source: statesOk ? snapshot.source : null,
        totalTracked: statesOk ? snapshot.totalTracked : 0,
        returned: aircraft.list.length,
        truncated: aircraft.truncated,
        aircraft: aircraft.list,
        restrictions: restrictionsOk
          ? {
              fetchedAt: restrictions.fetchedAt,
              items: restrictions.items,
              total: restrictions.total,
              sources: restrictions.sources,
              references: restrictions.references,
              cacheAgeSeconds: restrictions.cacheAgeSeconds,
              warning: restrictions.warning || null
            }
          : { fetchedAt: null, items: [], total: 0, sources: [], references: [], warning: "Restrições indisponíveis agora." },
        serverTime: Date.now()
      });
    }

    return sendError(res, 400, "Modo inválido. Use all, states ou restrictions.");
  } catch (error) {
    const failure = error?.openskyFailure;
    return sendError(res, 502, "Não foi possível sincronizar os dados de voo agora.", {
      detail: [
        error?.message || "Erro interno",
        failure?.code,
        failure?.cause,
        failure?.statusCode ? `HTTP ${failure.statusCode}` : null
      ]
        .filter(Boolean)
        .join(" · ")
    });
  }
}
