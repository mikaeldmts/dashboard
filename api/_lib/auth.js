import crypto from "node:crypto";
import { dbQuery } from "./db.js";
import { sendError } from "./http.js";

const PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.VITE_FIREBASE_PROJECT_ID ||
  "mikaelfmts";

const CERT_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

const CERT_TTL_MS = 60 * 60 * 1000;
let certCache = { at: 0, certs: null };

function decodeSegment(segment) {
  return JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
}

async function getCertificates(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && certCache.certs && now - certCache.at < CERT_TTL_MS) {
    return certCache.certs;
  }

  const response = await fetch(CERT_URL);
  if (!response.ok) {
    throw Object.assign(new Error("Não foi possível validar a sessão do administrador."), {
      statusCode: 503
    });
  }
  const certs = await response.json();
  certCache = { at: now, certs };
  return certs;
}

/**
 * Valida um Firebase ID token (RS256) usando as chaves públicas do Google.
 * Não requer service account: apenas o project id público do Firebase.
 */
export async function verifyFirebaseToken(token) {
  const clean = String(token || "").trim();
  const parts = clean.split(".");
  if (parts.length !== 3) {
    throw Object.assign(new Error("Token de autenticação inválido."), { statusCode: 401 });
  }

  let header;
  let payload;
  try {
    header = decodeSegment(parts[0]);
    payload = decodeSegment(parts[1]);
  } catch {
    throw Object.assign(new Error("Token de autenticação inválido."), { statusCode: 401 });
  }

  if (header.alg !== "RS256" || !header.kid) {
    throw Object.assign(new Error("Token de autenticação inválido."), { statusCode: 401 });
  }

  const certs = await getCertificates();
  let certificate = certs[header.kid];
  if (!certificate) {
    const refreshed = await getCertificates(true);
    certificate = refreshed[header.kid];
  }
  if (!certificate) {
    throw Object.assign(new Error("Token de autenticação inválido."), { statusCode: 401 });
  }

  const publicKey = crypto.createPublicKey(certificate);
  const signatureValid = crypto.verify(
    "RSA-SHA256",
    Buffer.from(`${parts[0]}.${parts[1]}`),
    publicKey,
    Buffer.from(parts[2], "base64url")
  );
  if (!signatureValid) {
    throw Object.assign(new Error("Token de autenticação inválido."), { statusCode: 401 });
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${PROJECT_ID}`;
  if (payload.aud !== PROJECT_ID || payload.iss !== expectedIssuer) {
    throw Object.assign(new Error("Token de autenticação de outro projeto."), { statusCode: 401 });
  }
  if (!payload.sub || typeof payload.sub !== "string") {
    throw Object.assign(new Error("Token de autenticação inválido."), { statusCode: 401 });
  }
  if (typeof payload.exp !== "number" || payload.exp <= nowSeconds) {
    throw Object.assign(new Error("Sessão expirada. Entre novamente no painel."), {
      statusCode: 401
    });
  }
  if (typeof payload.iat === "number" && payload.iat > nowSeconds + 60) {
    throw Object.assign(new Error("Token de autenticação inválido."), { statusCode: 401 });
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === "string" ? payload.email.toLowerCase() : null,
    name: typeof payload.name === "string" ? payload.name.slice(0, 80) : null,
    emailVerified: payload.email_verified === true,
    authTime: payload.auth_time || null
  };
}

export function getAdminAllowlist() {
  return new Set(
    String(process.env.ADMIN_EMAILS || "")
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean)
  );
}

function readBearer(req) {
  const header = req.headers?.authorization || req.headers?.Authorization || "";
  const match = /^Bearer\s+(.+)$/i.exec(String(header).trim());
  return match ? match[1] : null;
}

/**
 * Resolve se o usuário Firebase é administrador. A allowlist (ADMIN_EMAILS) tem
 * prioridade; depois vale o papel salvo em app_users. O primeiro login sem
 * allowlist e sem nenhum admin cadastrado promove a própria conta, o que evita
 * perder o acesso ao painel ao migrar para contas de clientes.
 */
export async function isAllowedAdmin(user) {
  const allowlist = getAdminAllowlist();
  if (user?.email && allowlist.has(user.email)) return true;

  const rows = await dbQuery(`SELECT role FROM app_users WHERE id = $1 LIMIT 1`, [user.uid]);
  const role = rows[0]?.role;
  if (role === "admin") return true;
  if (role === "user") return false;

  if (allowlist.size === 0 && rows.length === 0) {
    const adminRows = await dbQuery(
      `SELECT COUNT(*)::int AS total FROM app_users WHERE role = 'admin'`
    );
    if ((adminRows[0]?.total || 0) === 0) {
      await dbQuery(
        `INSERT INTO app_users (id, email, role, display_name)
         VALUES ($1, $2, 'admin', $3)
         ON CONFLICT (id) DO UPDATE SET role = 'admin', email = EXCLUDED.email`,
        [user.uid, user.email || `${user.uid}@admin.local`, "Administrador"]
      );
      return true;
    }
  }

  return false;
}

/**
 * Garante que a requisição é de um administrador autenticado.
 * Retorna as claims do usuário ou null (já respondendo 401/403).
 */
export async function requireAdmin(req, res) {
  const token = readBearer(req);
  if (!token) {
    sendError(res, 401, "Faça login no painel administrativo para continuar.");
    return null;
  }

  try {
    const user = await verifyFirebaseToken(token);
    if (!(await isAllowedAdmin(user))) {
      sendError(res, 403, "Esta conta não tem permissão para gerenciar conteúdos.");
      return null;
    }
    return user;
  } catch (error) {
    sendError(res, error.statusCode || 401, error.message || "Sessão inválida.");
    return null;
  }
}

/**
 * Autentica um cliente (assinante) pelo Firebase ID token e carrega o cadastro.
 * Contas suspensas recebem 403. Retorna null quando já respondeu o erro.
 */
export async function requireUser(req, res) {
  const token = readBearer(req);
  if (!token) {
    sendError(res, 401, "Entre na sua conta para continuar.");
    return null;
  }

  try {
    const claims = await verifyFirebaseToken(token);
    const rows = await dbQuery(
      `SELECT id, email, display_name, role, suspended, trial_ends_at, created_at,
              last_seen_at, obtrello_token_hash, obtrello_token_at
       FROM app_users WHERE id = $1 LIMIT 1`,
      [claims.uid]
    );
    const row = rows[0] || null;

    if (row?.suspended) {
      sendError(res, 403, "Sua conta está suspensa. Fale com o suporte.", {
        code: "ACCOUNT_SUSPENDED"
      });
      return null;
    }

    const allowlisted = Boolean(claims.email && getAdminAllowlist().has(claims.email));
    return {
      ...claims,
      row,
      isAdmin: allowlisted || row?.role === "admin"
    };
  } catch (error) {
    sendError(res, error.statusCode || 401, error.message || "Sessão inválida.");
    return null;
  }
}
