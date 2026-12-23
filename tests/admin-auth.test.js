import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  SESSION_COOKIE,
  clearSessionCookie,
  createSessionToken,
  getSessionFromRequest,
  requireAdmin,
  requireAdminOrMuza,
  requireMuza,
  safeEqualText,
  setSessionCookie,
  verifyAdminCredentials,
  verifyMuzaBearer,
  verifySessionToken
} from "../api/_lib/auth.js";

function createRes() {
  return {
    statusCode: 200,
    headers: {},
    body: "",
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
    end(chunk) {
      if (chunk) this.body += chunk;
    }
  };
}

describe("admin login + signed session cookie (no Firebase)", () => {
  beforeEach(() => {
    process.env.EMAIL_LOGIN_ADMIN = "Admin@Example.com";
    process.env.PASSWORD_ADMIN = "senha-super-secreta";
    process.env.MUZA_API_KEY = "muza-chave-de-teste";
    delete process.env.SESSION_SECRET;
  });

  afterEach(() => {
    delete process.env.EMAIL_LOGIN_ADMIN;
    delete process.env.PASSWORD_ADMIN;
    delete process.env.MUZA_API_KEY;
    delete process.env.SESSION_SECRET;
  });

  it("compares email and password in constant time and rejects wrong values", () => {
    expect(verifyAdminCredentials("admin@example.com", "senha-super-secreta")).toBe(true);
    expect(verifyAdminCredentials("ADMIN@example.com ", "senha-super-secreta")).toBe(true);
    expect(verifyAdminCredentials("outro@example.com", "senha-super-secreta")).toBe(false);
    expect(verifyAdminCredentials("admin@example.com", "senha-errada")).toBe(false);
    expect(verifyAdminCredentials("", "")).toBe(false);
    expect(safeEqualText("abc", "abc")).toBe(true);
    expect(safeEqualText("abc", "abcd")).toBe(false);
  });

  it("signs a 7-day session token and rejects tampered or expired tokens", () => {
    const { token } = createSessionToken("admin@example.com");
    const now = Date.now();
    const session = verifySessionToken(token, now);
    expect(session?.email).toBe("admin@example.com");
    expect(session?.kind).toBe("admin");

    const parts = token.split(".");
    const tampered = `${parts[0]}.${parts[1].slice(0, -2)}xx`;
    expect(verifySessionToken(tampered, now)).toBeNull();
    expect(verifySessionToken(token, now + 8 * 24 * 60 * 60 * 1000)).toBeNull();
    expect(verifySessionToken("lixo", now)).toBeNull();
  });

  it("sets an httpOnly, Secure, SameSite=Lax cookie and clears it on logout", () => {
    const res = createRes();
    setSessionCookie(res, "admin@example.com");
    const cookie = res.headers["set-cookie"];
    expect(cookie).toContain(`${SESSION_COOKIE}=`);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Max-Age=604800");

    const token = cookie.split(";")[0].split("=")[1];
    expect(getSessionFromRequest({ headers: { cookie: `${SESSION_COOKIE}=${token}` } })?.email).toBe(
      "admin@example.com"
    );

    const cleared = createRes();
    clearSessionCookie(cleared);
    expect(cleared.headers["set-cookie"]).toContain("Max-Age=0");
  });

  it("requireAdmin accepts the session cookie and rejects missing/invalid sessions with 401", () => {
    const token = createSessionToken("admin@example.com").token;
    const req = { headers: { cookie: `${SESSION_COOKIE}=${token}` } };
    const res = createRes();
    expect(requireAdmin(req, res)?.email).toBe("admin@example.com");

    const resMissing = createRes();
    expect(requireAdmin({ headers: {} }, resMissing)).toBeNull();
    expect(resMissing.statusCode).toBe(401);

    const resBad = createRes();
    expect(requireAdmin({ headers: { authorization: `Bearer ${token}` } }, resBad)).toBeNull();
    expect(resBad.statusCode).toBe(401);
  });
});

describe("Muza Bearer key", () => {
  beforeEach(() => {
    process.env.MUZA_API_KEY = "muza-chave-de-teste";
    process.env.EMAIL_LOGIN_ADMIN = "admin@example.com";
    process.env.PASSWORD_ADMIN = "senha-super-secreta";
  });

  afterEach(() => {
    delete process.env.MUZA_API_KEY;
    delete process.env.EMAIL_LOGIN_ADMIN;
    delete process.env.PASSWORD_ADMIN;
  });

  it("accepts only the exact Bearer key", () => {
    expect(verifyMuzaBearer({ headers: { authorization: "Bearer muza-chave-de-teste" } })).toBe(true);
    expect(verifyMuzaBearer({ headers: { authorization: "Bearer errada" } })).toBe(false);
    expect(verifyMuzaBearer({ headers: {} })).toBe(false);

    const res = createRes();
    expect(requireMuza({ headers: { authorization: "Bearer errada" } }, res)).toBeNull();
    expect(res.statusCode).toBe(401);
  });

  it("allows admin cookie OR Muza key on message routes, but Muza alone never passes requireAdmin", () => {
    const muzaReq = { headers: { authorization: "Bearer muza-chave-de-teste" } };
    expect(requireAdminOrMuza(muzaReq, createRes())?.kind).toBe("muza");

    const res = createRes();
    expect(requireAdmin(muzaReq, res)).toBeNull();
    expect(res.statusCode).toBe(401);

    const token = createSessionToken("admin@example.com").token;
    const adminReq = { headers: { cookie: `${SESSION_COOKIE}=${token}` } };
    expect(requireAdminOrMuza(adminReq, createRes())?.kind).toBe("admin");

    const resNone = createRes();
    expect(requireAdminOrMuza({ headers: {} }, resNone)).toBeNull();
    expect(resNone.statusCode).toBe(401);
  });
});
