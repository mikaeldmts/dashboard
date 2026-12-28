// @vitest-environment node
// Screenshot smoke mobile (390x844) e desktop (1440x900) das páginas
// principais, falhando se o corpo estiver vazio/preto ou sem contraste,
// e simulação de falha de chunk com a tela de erro e o retry.
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import { extname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium } from "playwright";
import { build } from "vite";

const ROOT = process.cwd();
const DIST = join(ROOT, "dist");
const SHOTS = join(ROOT, "test-results", "smoke");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8"
};

const PAGES = [
  { id: "gate", path: "/", ready: ".gate-stage" },
  { id: "welcome", path: "/?view=welcome", ready: ".welcome-stage" },
  { id: "how", path: "/?view=how", ready: ".imm-how" },
  { id: "proposal", path: "/?view=proposal", ready: ".imm-proposal" },
  { id: "contact", path: "/?view=contact", ready: ".doc-page" },
  { id: "projects", path: "/?view=projects", ready: ".projects-view" }
];

const VIEWPORTS = [
  { id: "mobile", width: 390, height: 844 },
  { id: "desktop", width: 1440, height: 900 }
];

let server = null;
let baseUrl = "";
let browser = null;
let unavailable = "";

function readRewrites() {
  try {
    const config = JSON.parse(readFileSync(join(ROOT, "vercel.json"), "utf8"));
    return Array.isArray(config.rewrites) ? config.rewrites : [];
  } catch {
    return [];
  }
}

function startStaticServer(rewrites) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const url = new URL(req.url, "http://127.0.0.1");

      if (url.pathname.startsWith("/api/")) {
        res.statusCode = 404;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ error: "not found in smoke server" }));
        return;
      }

      let target = null;
      // Aplica as rewrites de ?view= do vercel.json (como em produção).
      if (url.pathname === "/") {
        const view = url.searchParams.get("view");
        const rewrite = rewrites.find(
          (rule) =>
            rule.source === "/" &&
            Array.isArray(rule.has) &&
            rule.has.some((cond) => cond.type === "query" && cond.key === "view" && cond.value === view)
        );
        if (rewrite?.destination) target = join(DIST, rewrite.destination);
      }

      if (!target) {
        const candidate = join(DIST, decodeURIComponent(url.pathname));
        if (url.pathname !== "/" && existsSync(candidate) && statSync(candidate).isFile()) {
          target = candidate;
        } else {
          target = join(DIST, "index.html");
        }
      }

      if (!existsSync(target)) {
        res.statusCode = 404;
        res.end("not found");
        return;
      }

      res.statusCode = 200;
      res.setHeader("Content-Type", MIME[extname(target)] || "application/octet-stream");
      createReadStream(target).pipe(res);
    });

    srv.listen(0, "127.0.0.1", () => {
      const address = srv.address();
      resolve({ server: srv, url: `http://127.0.0.1:${address.port}` });
    });
  });
}

async function inspectPage(page) {
  return page.evaluate(() => {
    const root = document.getElementById("root");
    const text = (root?.innerText || "").trim();
    const bodyBg = getComputedStyle(document.body).backgroundColor;
    const overflow = document.documentElement.scrollWidth - window.innerWidth;

    const parseColor = (value) => {
      const match = String(value || "").match(/rgba?\(([^)]+)\)/);
      if (!match) return null;
      const parts = match[1].split(",").map((part) => Number(part.trim()));
      return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
    };
    const luminance = ({ r, g, b }) => {
      const channel = (v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    };
    const contrast = (fg, bg) => {
      const a = luminance(fg);
      const b = luminance(bg);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    };
    const effectiveBg = (el) => {
      let node = el;
      while (node && node !== document.documentElement) {
        const color = parseColor(getComputedStyle(node).backgroundColor);
        if (color && color.a >= 0.6) return color;
        node = node.parentElement;
      }
      return parseColor(getComputedStyle(document.body).backgroundColor);
    };

    const candidates = [
      ...document.querySelectorAll("#root h1, #root h2, #root h3, #root p, #root li, #root dd, #root dt")
    ];
    const samples = [];
    for (const el of candidates) {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) < 0.3) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      const ownText = [...el.childNodes]
        .filter((node) => node.nodeType === 3)
        .map((node) => node.textContent.trim())
        .join(" ")
        .trim();
      if (!ownText) continue;
      const fg = parseColor(cs.color);
      const bg = effectiveBg(el);
      if (!fg || !bg || fg.a < 0.5) continue;
      samples.push({
        tag: el.tagName,
        text: ownText.slice(0, 48),
        ratio: Math.round(contrast(fg, bg) * 100) / 100
      });
    }

    const reveals = [...document.querySelectorAll(".imm-page .reveal")];
    const hiddenReveals = reveals.filter(
      (el) => parseFloat(getComputedStyle(el).opacity) < 0.5
    ).length;

    return {
      textLength: text.length,
      bodyBg,
      overflow,
      samples,
      reveals: reveals.length,
      hiddenReveals
    };
  });
}

beforeAll(async () => {
  try {
    mkdirSync(SHOTS, { recursive: true });
    await build({ logLevel: "silent" });
    const started = await startStaticServer(readRewrites());
    server = started.server;
    baseUrl = started.url;
    browser = await chromium.launch({
      headless: true,
      args: ["--no-sandbox", "--disable-dev-shm-usage"]
    });
  } catch (error) {
    unavailable = error?.message || String(error);
    if (browser) {
      await browser.close().catch(() => {});
      browser = null;
    }
    if (server) {
      server.close();
      server = null;
    }
  }
}, 240000);

afterAll(async () => {
  if (browser) await browser.close().catch(() => {});
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

describe("screenshot smoke das páginas principais", () => {
  for (const viewport of VIEWPORTS) {
    it(`renderiza as páginas em ${viewport.id} (${viewport.width}x${viewport.height}) com contraste e sem overflow`, async (ctx) => {
      if (!browser) {
        console.warn(`[smoke] Chromium indisponível neste ambiente: ${unavailable}`);
        ctx.skip();
        return;
      }

      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        locale: "pt-BR"
      });

      try {
        for (const item of PAGES) {
          const page = await context.newPage();
          await page.goto(`${baseUrl}${item.path}`, { waitUntil: "domcontentloaded" });
          await page.waitForSelector(item.ready, { timeout: 20000 });
          await page.evaluate(() => document.fonts?.ready);
          await page.waitForTimeout(350);

          // Percorre cada bloco com entrada por IntersectionObserver, como um
          // visitante rolando até o fim, e volta ao topo antes da captura.
          await page.evaluate(async () => {
            const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
            const reveals = [...document.querySelectorAll(".imm-page .reveal")];
            for (const el of reveals) {
              el.scrollIntoView({ block: "center" });
              await sleep(90);
            }
            window.scrollTo(0, document.documentElement.scrollHeight);
            await sleep(250);
            const deadline = Date.now() + 3000;
            while (Date.now() < deadline) {
              if (!document.querySelector(".imm-page .reveal:not(.is-visible)")) break;
              await sleep(100);
            }
            window.scrollTo(0, 0);
            await sleep(900);
          });

          const metrics = await inspectPage(page);
          const shotPath = join(SHOTS, `${item.id}-${viewport.id}.png`);
          await page.screenshot({ path: shotPath, fullPage: true });
          expect(existsSync(shotPath)).toBe(true);
          expect(statSync(shotPath).size).toBeGreaterThan(8000);

          expect(metrics.textLength, `${item.id} sem texto no corpo`).toBeGreaterThan(80);
          expect(["rgba(0, 0, 0, 0)", "rgb(0, 0, 0)"], `${item.id} com corpo vazio/preto`).not.toContain(
            metrics.bodyBg
          );
          expect(metrics.overflow, `${item.id} com overflow horizontal`).toBeLessThanOrEqual(1);
          expect(metrics.samples.length, `${item.id} sem textos visíveis para medir contraste`).toBeGreaterThanOrEqual(3);

          const lowContrast = metrics.samples.filter((sample) => sample.ratio < 3);
          expect(
            lowContrast,
            `${item.id} (${viewport.id}) com contrastes insuficientes: ${JSON.stringify(lowContrast)}`
          ).toEqual([]);
          expect(Math.max(...metrics.samples.map((sample) => sample.ratio))).toBeGreaterThanOrEqual(4.5);
          expect(metrics.hiddenReveals, `${item.id} com blocos ainda ocultos após rolar`).toBe(0);

          await page.close();
        }
      } finally {
        await context.close();
      }
    }, 180000);
  }

  it("mostra a tela de erro em falha de chunk e o retry recupera a página", async (ctx) => {
    if (!browser) {
      console.warn(`[smoke] Chromium indisponível neste ambiente: ${unavailable}`);
      ctx.skip();
      return;
    }

    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: "pt-BR"
    });

    try {
      const page = await context.newPage();
      const chunkPattern = "**/assets/PortfolioPages-*.js";
      await context.route(chunkPattern, (route) => route.abort());

      await page.goto(`${baseUrl}/?view=proposal`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector(".view-error", { timeout: 20000 });

      const errorText = await page.locator(".view-error").innerText();
      expect(errorText).toMatch(/Não consegui carregar esta página/i);
      expect(errorText).toMatch(/Tentar de novo/i);
      expect(await page.locator(".view-error-retry").isVisible()).toBe(true);
      expect(await page.evaluate(() => document.body.innerText.trim().length)).toBeGreaterThan(40);
      await page.screenshot({ path: join(SHOTS, "chunk-error-mobile.png") });

      await context.unroute(chunkPattern);
      await page.locator(".view-error-retry").click();
      await page.waitForSelector(".imm-proposal", { timeout: 20000 });
      expect(await page.locator(".imm-proposal h1").innerText()).toMatch(/Como contratar/i);
    } finally {
      await context.close();
    }
  }, 90000);
});
