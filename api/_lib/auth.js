import crypto from "node:crypto";
import { sendError } from "./http.js";

// Autenticação do painel admin: email + senha vindos das variáveis de
// ambiente EMAIL_LOGIN_ADMIN e PASSWORD_ADMIN, com cookie de sessão assinado
// (HMAC-SHA256). Nada de Firebase aqui.
//
// A Muza usa a chave MUZA_API_KEY via Authorization: Bearer apenas nas rotas
// de mensagens/threads; ela não acessa login, métricas nem streaming.

export const SESSION_COOKIE = "admin_session";
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 dias

function sha256(value) {
  return crypto.createHash("sha256").update(String(value ?? ""), "utf8").digest();
}

/**
 * Compara dois textos em tempo constante: os dois lados passam por SHA-256
 * antes do timingSafeEqual, então o tamanho do segredo não vaza.
 */
export function safeEqualText(a, b) {
  return crypto.timingSafeEqual(sha256(a), sha256(b));
}

function expectedAdminEmail() {
  return String(process.env.EMAIL_LOGIN_ADMIN || "").trim().toLowerCase();
}

function expectedAdminPassword() {
  return String(process.env.PASSWORD_ADMIN || "");
}

export function isAdminLoginConfigured() {
  return Boolean(expectedAdminEmail() && expectedAdminPassword());
}

/** Confere email e senha contra as envs, sempre em tempo constante. */
export function verifyAdminCredentials(email, password) {
  const expectedEmail = expectedAdminEmail();
  const expectedPassword = expectedAdminPassword();
  if (!expectedEmail || !expectedPassword) return false;

  const cleanEmail = String(email ?? "").trim().toLowerCase();
  const cleanPassword = String(password ?? "");
  const emailOk = safeEqualText(cleanEmail, expectedEmail);
  const passwordOk = safeEqualText(cleanPassword, expectedPassword);
  return emailOk && passwordOk;
}

function sessionSecret() {
  const explicit = String(process.env.SESSION_SECRET || "").trim();
  if (explicit) return crypto.createHash("sha256").update(explicit).digest();
  // Sem SESSION_SECRET, deriva o segredo de PASSWORD_ADMIN (sem exigir env nova).
  return crypto
    .createHash("sha256")
    .update(`dashboard-admin-session:v1:${expectedAdminPassword()}`)
    .digest();
}

/** Cria o token de sessão assinado (payload base64url + HMAC-SHA256). */
export function createSessionToken(email, nowMs = Date.now()) {
  const iat = Math.floor(nowMs / 1000);
  const exp = iat + SESSION_TTL_SECONDS;
  const payload = Buffer.from(
    JSON.stringify({
      v: 1,
      email: String(email ?? "").trim().toLowerCase(),
      iat,
      exp
    })
  ).toString("base64url");
  const signature = crypto
    .createHmac("sha256", sessionSecret())
    .update(payload)
    .digest("base64url");
  return {
    token: `${payload}.${signature}`,
    expiresAt: new Date(exp * 1000).toISOString()
  };
}

/** Valida assinatura, expiração e email da sessão. Retorna null se inválida. */
export function verifySessionToken(token, nowMs = Date.now()) {
  const clean = String(token ?? "").trim();
  if (!clean) return null;
  const parts = clean.split(".");
  if (parts.length !== 2) return null;

  const expected = crypto.createHmac("sha256", sessionSecret()).update(parts[0]).digest();
  let given;
  try {
    given = Buffer.from(parts[1], "base64url");
  } catch {
    return null;
  }
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    return null;
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
  } catch {
    return null;
  }

  if (!payload || payload.v !== 1 || typeof payload.email !== "string") return null;
  const nowSeconds = Math.floor(nowMs / 1000);
  if (typeof payload.exp !== "number" || payload.exp <= nowSeconds) return null;
  if (typeof payload.iat !== "number" || payload.iat > nowSeconds + 60) return null;

  const currentEmail = expectedAdminEmail();
  if (currentEmail && safeEqualText(payload.email, currentEmail) === false) return null;

  return { kind: "admin", email: payload.email, expiresAt: new Date(payload.exp * 1000).toISOString() };
}

function parseCookies(req) {
  const header = req.headers?.cookie || req.headers?.Cookie || "";
  const map = {};
  for (const chunk of String(header).split(";")) {
    const index = chunk.indexOf("=");
    if (index === -1) continue;
    const name = chunk.slice(0, index).trim();
    const value = chunk.slice(index + 1).trim();
    if (!name) continue;
    try {
      map[name] = decodeURIComponent(value);
    } catch {
      map[name] = value;
    }
  }
  return map;
}

export function getSessionFromRequest(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return null;
  return verifySessionToken(token);
}

export function setSessionCookie(res, email) {
  const { token } = createSessionToken(email);
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}`
  );
}

export function clearSessionCookie(res) {
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`
  );
}

// ------------------------------------------------------------------ Muza

export function isMuzaConfigured() {
  return Boolean(String(process.env.MUZA_API_KEY || "").trim());
}

export function verifyMuzaBearer(req) {
  const header = req.headers?.authorization || req.headers?.Authorization || "";
  const match = /^Bearer\s+(.+)$/i.exec(String(header).trim());
  const expected = String(process.env.MUZA_API_KEY || "").trim();
  if (!match || !expected) return false;
  return safeEqualText(match[1].trim(), expected);
}

/** Só a chave da Muza (Bearer). */
export function requireMuza(req, res) {
  if (!verifyMuzaBearer(req)) {
    sendError(res, 401, "Chave da Muza ausente ou inválida.");
    return null;
  }
  return { kind: "muza" };
}

/** Cookie de sessão do admin (painel). */
export function requireAdmin(req, res) {
  const session = getSessionFromRequest(req);
  if (!session) {
    sendError(res, 401, "Faça login no painel administrativo para continuar.");
    return null;
  }
  return session;
}

/** Cookie do admin OU Bearer da Muza (rotas de mensagens/threads). */
export function requireAdminOrMuza(req, res) {
  if (verifyMuzaBearer(req)) return { kind: "muza" };
  const session = getSessionFromRequest(req);
  if (session) return session;
  sendError(res, 401, "Autenticação necessária para acessar mensagens.");
  return null;
}
