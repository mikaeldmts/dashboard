const JSON_TYPE = "application/json; charset=utf-8";

export function sendJson(res, statusCode, payload, extraHeaders = {}) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", JSON_TYPE);
  res.setHeader("X-Content-Type-Options", "nosniff");
  for (const [name, value] of Object.entries(extraHeaders)) {
    res.setHeader(name, value);
  }
  res.end(JSON.stringify(payload));
  return res;
}

export function sendError(res, statusCode, message, extra = {}) {
  return sendJson(res, statusCode, { error: message, ...extra });
}

export function methodNotAllowed(res, allowed) {
  res.setHeader("Allow", allowed.join(", "));
  return sendError(res, 405, `Método não permitido. Use ${allowed.join(", ")}.`);
}

export function noStore(res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
}

export function publicCache(res, seconds = 60) {
  res.setHeader(
    "Cache-Control",
    `public, s-maxage=${seconds}, stale-while-revalidate=${seconds * 5}`
  );
}

export function getSearchParams(req) {
  try {
    return new URL(req.url || "/", "http://localhost").searchParams;
  } catch {
    return new URLSearchParams();
  }
}

export async function readJsonBody(req) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req.body === "string" && req.body.trim()) {
    try {
      return JSON.parse(req.body);
    } catch {
      throw Object.assign(new Error("JSON inválido na requisição."), { statusCode: 400 });
    }
  }
  if (Buffer.isBuffer(req.body)) {
    try {
      return JSON.parse(req.body.toString("utf8"));
    } catch {
      throw Object.assign(new Error("JSON inválido na requisição."), { statusCode: 400 });
    }
  }

  return new Promise((resolve, reject) => {
    let raw = "";
    let settled = false;
    const fail = (message) => {
      if (settled) return;
      settled = true;
      reject(Object.assign(new Error(message), { statusCode: 400 }));
    };

    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 2_000_000) {
        fail("Payload muito grande.");
      }
    });
    req.on("error", () => fail("Falha ao ler a requisição."));
    req.on("end", () => {
      if (settled) return;
      settled = true;
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error("JSON inválido na requisição."), { statusCode: 400 }));
      }
    });
  });
}

export function getClientIp(req) {
  const forwarded = req.headers?.["x-forwarded-for"];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return String(raw || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
}

const RATE_BUCKETS = new Map();

/** Limite simples em memória por instância (proteção básica contra flood). */
export function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  const bucket = RATE_BUCKETS.get(key);
  if (!bucket || now - bucket.start > windowMs) {
    RATE_BUCKETS.set(key, { start: now, count: 1 });
    return true;
  }
  bucket.count += 1;
  if (RATE_BUCKETS.size > 5000) {
    for (const [bucketKey, value] of RATE_BUCKETS) {
      if (now - value.start > windowMs) RATE_BUCKETS.delete(bucketKey);
    }
  }
  return bucket.count <= limit;
}

export function resetRateLimits() {
  RATE_BUCKETS.clear();
}

export function cleanText(value, maxLength) {
  return String(value ?? "")
    .replace(/\u0000/g, "")
    .trim()
    .slice(0, maxLength);
}
