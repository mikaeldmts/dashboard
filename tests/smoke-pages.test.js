// @vitest-environment node
// Screenshot smoke mobile (390x844) e desktop (1440x900).
// Sem Chromium o teste falha com SMOKE_BROWSER_MISSING.
// Para pular de propósito: SKIP_SMOKE=1 npm test
import { createReadStream, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import http from "node:http";
import { extname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium } from "playwright";
import { build } from "vite";
import { staticHtmlPath } from "../src/lib/staticViews.js";

const ROOT = process.cwd();
const DIST = join(ROOT, "dist");
const SHOTS = join(ROOT, "test-results", "smoke");
const SKIP_SMOKE = process.env.SKIP_SMOKE === "1" || process.env.SKIP_SMOKE === "true";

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

function discoverChromium() {
  const fromEnv = process.env.SMOKE_CHROMIUM_PATH;
  if (fromEnv && existsSync(fromEnv)) return fromEnv;
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH;
  if (!root || !existsSync(root)) return null;
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop();
    let entries = [];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.name === "chrome-headless-shell" || entry.name === "chrome" || entry.name === "chromium") {
        return full;
      }
    }
  }
  return null;
}

async function launchBrowser() {
  const args = ["--no-sandbox", "--disable-dev-shm-usage"];
  try {
    return await chromium.launch({ headless: true, args });
  } catch (primary) {
    const executablePath = discoverChromium();
    if (!executablePath) throw primary;
    try {
      return await chromium.launch({ headless: true, args, executablePath });
    } catch (secondary) {
      throw new Error(`${primary?.message || primary}\nFallback ${executablePath}: ${secondary?.message || secondary}`);
    }
  }
}

function requireBrowser() {
  if (!browser) {
    throw new Error(
      [
        "SMOKE_BROWSER_MISSING: o smoke visual precisa do Chromium e ele não subiu neste ambiente.",
        unavailable || "Nenhum executável de navegador foi encontrado.",
        "Para rodar a suíte sem o smoke, de propósito: SKIP_SMOKE=1 npm test"
      ].join("\n")
    );
  }
}

function startStaticServer() {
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
      // Aplica o rewrite de ?view= do middleware.js (como em produção).
      if (url.pathname === "/") {
        const file = staticHtmlPath(url.searchParams.get("view"), url.searchParams.get("lang"));
        if (file) target = join(DIST, file);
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
    const overlay = document.querySelector(".mascot-overlay");
    const previous = overlay?.style.display;
    if (overlay) overlay.style.display = "none";
    const overflow = document.documentElement.scrollWidth - window.innerWidth;
    if (overlay) overlay.style.display = previous || "";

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
      if (el.closest(".mascot-overlay")) continue;
      if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) < 0.99) continue;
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

    const reveals = [...document.querySelectorAll(".imm-page .reveal, .welcome-stage .reveal")];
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
  if (SKIP_SMOKE) return;
  mkdirSync(SHOTS, { recursive: true });
  await build({ logLevel: "silent" });
  const started = await startStaticServer();
  server = started.server;
  baseUrl = started.url;
  try {
    browser = await launchBrowser();
  } catch (error) {
    unavailable = error?.message || String(error);
    browser = null;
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
      if (SKIP_SMOKE) {
        ctx.skip();
        return;
      }
      requireBrowser();

      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        locale: "pt-BR",
        reducedMotion: "no-preference"
      });

      try {
        for (const item of PAGES) {
          const page = await context.newPage();
          await page.goto(`${baseUrl}${item.path}`, { waitUntil: "domcontentloaded" });
          await page.waitForSelector(item.ready, { timeout: 20000 });
          await page.evaluate(() => document.fonts?.ready);

          // Rola cada bloco até o observer marcar .is-visible e espera a
          // opacidade terminar. O cameo aleatório fica de fora da medida.
          await page.evaluate(async () => {
            const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
            const reveals = () => [...document.querySelectorAll(".imm-page .reveal, .welcome-stage .reveal")];
            for (const el of reveals()) {
              el.scrollIntoView({ block: "center", behavior: "instant" });
              await sleep(90);
            }
            window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
            await sleep(180);
            const deadline = Date.now() + 4000;
            while (Date.now() < deadline) {
              const pending = document.querySelector(".imm-page .reveal:not(.is-visible), .welcome-stage .reveal:not(.is-visible)");
              if (!pending) break;
              pending.scrollIntoView({ block: "center", behavior: "instant" });
              await sleep(160);
            }
            window.scrollTo({ top: 0, behavior: "instant" });
            const fadeDeadline = Date.now() + 3000;
            while (Date.now() < fadeDeadline) {
              const nodes = [
                ...reveals(),
                ...document.querySelectorAll("#root h1, #root h2, #root h3, #root p")
              ];
              const fading = nodes.some((el) => {
                const cs = getComputedStyle(el);
                if (cs.display === "none" || cs.visibility === "hidden") return false;
                const rect = el.getBoundingClientRect();
                if (rect.width < 2 || rect.height < 2) return false;
                return parseFloat(cs.opacity) < 0.99;
              });
              if (!fading) break;
              await sleep(120);
            }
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
    if (SKIP_SMOKE) {
      ctx.skip();
      return;
    }
    requireBrowser();

    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: "pt-BR",
      reducedMotion: "no-preference"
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

  for (const viewport of VIEWPORTS) {
    it(`balão com texto gerado aparece em ${viewport.id} (${viewport.width}x${viewport.height}) sem overflow e com contraste`, async (ctx) => {
      if (SKIP_SMOKE) {
        ctx.skip();
        return;
      }
      requireBrowser();

      const generated = [
        "Eu deixei o 6Point e a Toca do Coelho online: entra em My Projects.",
        "Meus projetos demo estão rodando agora, vai lá espiar.",
        "Se quiser ver meu método, abre como eu trabalho.",
        "A proposta comercial explica como eu contrato, sem preço fechado.",
        "Fala com os meus agentes no MyAgent e me chama em tempo real.",
        "O World Analysis é o meu observatório ao vivo, dá uma olhada."
      ];
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        locale: "pt-BR",
        reducedMotion: "no-preference"
      });

      try {
        let batchCalls = 0;
        await context.route("**/api/agent-lines**", (route) => {
          batchCalls += 1;
          route.fulfill({
            status: 200,
            contentType: "application/json; charset=utf-8",
            headers: { "cache-control": "public, s-maxage=21600" },
            body: JSON.stringify({ lang: "pt", lines: generated, count: generated.length })
          });
        });

        const page = await context.newPage();
        await page.goto(`${baseUrl}/?view=welcome`, { waitUntil: "domcontentloaded" });
        await page.waitForSelector(".welcome-stage", { timeout: 20000 });
        await page.evaluate(() => document.fonts?.ready);

        const bubble = page.locator(".mascot-overlay .mascot-bubble[data-line-source=\"ai\"]");
        await bubble.waitFor({ state: "visible", timeout: 25000 });
        await page.waitForFunction(() => {
          const slot = document.querySelector(".mascot-overlay-slot");
          const line = document.querySelector(".mascot-overlay .mascot-line");
          if (!slot || !line) return false;
          const slotOpacity = parseFloat(getComputedStyle(slot).opacity);
          const lineOpacity = parseFloat(getComputedStyle(line).opacity);
          return slotOpacity >= 0.99 && lineOpacity >= 0.99;
        });
        const line = (await bubble.locator(".mascot-line").innerText()).trim();
        expect(generated).toContain(line);
        expect(batchCalls).toBe(1);

        const check = await page.evaluate(() => {
          const bubble = document.querySelector(".mascot-overlay .mascot-bubble[data-line-source='ai']");
          const line = bubble?.querySelector(".mascot-line");
          if (!bubble || !line) return null;
          const rect = bubble.getBoundingClientRect();
          const parse = (value) => {
            const match = String(value || "").match(/rgba?\(([^)]+)\)/);
            if (!match) return null;
            const parts = match[1].split(",").map((part) => Number(part.trim()));
            return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
          };
          const lum = ({ r, g, b }) => {
            const c = (v) => {
              const n = v / 255;
              return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
            };
            return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b);
          };
          const ratio = (fg, bg) => {
            const a = lum(fg);
            const b = lum(bg);
            return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          };
          const cs = getComputedStyle(line);
          let node = line;
          let bg = null;
          while (node && node !== document.documentElement) {
            const color = parse(getComputedStyle(node).backgroundColor);
            if (color && color.a >= 0.6) {
              bg = color;
              break;
            }
            node = node.parentElement;
          }
          const fg = parse(cs.color);
          return {
            text: line.textContent.trim(),
            fontSize: parseFloat(cs.fontSize),
            contrast: fg && bg ? Math.round(ratio(fg, bg) * 100) / 100 : 0,
            inViewport:
              rect.left >= -1 &&
              rect.top >= -1 &&
              rect.right <= window.innerWidth + 1 &&
              rect.bottom <= window.innerHeight + 1,
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            bodyText: (document.getElementById("root")?.innerText || "").trim().length
          };
        });

        expect(check).toBeTruthy();
        expect(check.text).toBe(line);
        expect(check.inViewport, JSON.stringify(check)).toBe(true);
        expect(check.contrast, JSON.stringify(check)).toBeGreaterThanOrEqual(4.5);
        expect(check.overflow, JSON.stringify(check)).toBeLessThanOrEqual(1);
        expect(check.bodyText).toBeGreaterThan(80);
        expect(check.fontSize).toBeGreaterThanOrEqual(11);

        await page.screenshot({ path: join(SHOTS, `balloon-ai-${viewport.id}.png`) });
        expect(existsSync(join(SHOTS, `balloon-ai-${viewport.id}.png`))).toBe(true);
      } finally {
        await context.close();
      }
    }, 90000);
  }

  it("a porta não dispara nenhuma chamada de dados antes do Entrar", async (ctx) => {
    if (SKIP_SMOKE) {
      ctx.skip();
      return;
    }
    requireBrowser();

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: "pt-BR",
      reducedMotion: "no-preference"
    });

    try {
      const page = await context.newPage();
      const dataCalls = [];
      const consoleErrors = [];
      page.on("request", (request) => {
        const url = request.url();
        if (url.startsWith("/api/") || new URL(url).pathname.startsWith("/api/")) {
          dataCalls.push(url);
          return;
        }
        if (!url.startsWith(baseUrl)) dataCalls.push(url);
      });
      page.on("console", (message) => {
        if (message.type() === "error") consoleErrors.push(message.text());
      });

      await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
      await page.waitForSelector(".gate-stage", { timeout: 20000 });
      await page.waitForTimeout(10500); // passa do primeiro horário possível de balão

      expect(dataCalls, `chamadas antes do Entrar: ${JSON.stringify(dataCalls)}`).toEqual([]);
      expect(await page.locator(".gate-stage").isVisible()).toBe(true);
      expect(await page.locator(".gate-hint").isVisible()).toBe(true);
      expect(await page.locator(".mascot-overlay").count()).toBe(0);
      expect(consoleErrors.filter((text) => /agent-lines|api\//i.test(text))).toEqual([]);
    } finally {
      await context.close();
    }
  }, 90000);
});
