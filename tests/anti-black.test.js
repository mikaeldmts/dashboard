// Guarda anti-página-preta: varre o CSS por var(--x) sem definição e sem
// fallback (a causa do bug da página preta), garante o piso de 11px nos
// rótulos e rel="noreferrer" em todo target="_blank".
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const SRC = join(ROOT, "src");

function walkFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

const srcFiles = walkFiles(SRC);
const cssFiles = srcFiles.filter((file) => file.endsWith(".css"));
const codeFiles = srcFiles.filter((file) => /\.(js|jsx)$/.test(file));
const htmlFiles = readdirSync(ROOT)
  .filter((name) => name.endsWith(".html"))
  .map((name) => join(ROOT, name));

describe("anti black page — CSS variables", () => {
  it("has no var(--x) without a definition and without a fallback", () => {
    const defined = new Set();

    for (const file of cssFiles) {
      const text = readFileSync(file, "utf8");
      for (const match of text.matchAll(/--([a-zA-Z0-9_-]+)\s*:/g)) defined.add(match[1]);
    }

    // Variáveis injetadas inline pelo React (style={{ "--x": ... }} ou setProperty).
    for (const file of codeFiles) {
      const text = readFileSync(file, "utf8");
      for (const match of text.matchAll(/["']--([a-zA-Z0-9_-]+)["']\s*:/g)) defined.add(match[1]);
      for (const match of text.matchAll(/setProperty\(\s*["']--([a-zA-Z0-9_-]+)["']/g)) defined.add(match[1]);
    }

    const missing = [];
    for (const file of cssFiles) {
      const text = readFileSync(file, "utf8");
      for (const match of text.matchAll(/var\(\s*--([a-zA-Z0-9_-]+)\s*(,)?/g)) {
        const [, name, hasFallback] = match;
        if (!hasFallback && !defined.has(name)) {
          missing.push(`${relative(ROOT, file)}: var(--${name})`);
        }
      }
    }

    expect(defined.size).toBeGreaterThan(10);
    expect(missing).toEqual([]);
  });

  it("keeps moved welcome/gate styles reachable from the lazy views (not orphaned)", () => {
    const main = readFileSync(join(SRC, "main.jsx"), "utf8");
    const welcome = readFileSync(join(SRC, "components/WelcomePortal.jsx"), "utf8");
    const gate = readFileSync(join(SRC, "components/OpeningGate.jsx"), "utf8");
    const portfolio = readFileSync(join(SRC, "components/PortfolioPages.jsx"), "utf8");

    // O CSS pesado não entra mais no bundle inicial.
    expect(main).not.toMatch(/world\.css|streaming\.css|pages\.css/);
    expect(welcome).toMatch(/world\.css/);
    expect(welcome).toMatch(/streaming\.css/);
    expect(welcome).toMatch(/pages\.css/);
    expect(gate).toMatch(/gate\.css/);
    expect(portfolio).toMatch(/pages\.css/);
    expect(portfolio).toMatch(/immersive\.css/);
  });
});

describe("auditoria de front-end — pisos de tipografia e links", () => {
  it("keeps every font-size at 11px or more", () => {
    const tooSmall = [];
    for (const file of cssFiles) {
      const text = readFileSync(file, "utf8");
      for (const match of text.matchAll(/font-size:\s*([0-9.]+)(rem|px)/g)) {
        const px = match[2] === "rem" ? parseFloat(match[1]) * 16 : parseFloat(match[1]);
        if (px < 11) tooSmall.push(`${relative(ROOT, file)}: ${match[0]}`);
      }
    }
    expect(tooSmall).toEqual([]);
  });

  it("uses rel=\"noreferrer\" on every target=\"_blank\"", () => {
    const bad = [];
    for (const file of [...codeFiles, ...htmlFiles]) {
      const text = readFileSync(file, "utf8");
      let index = 0;
      while ((index = text.indexOf('target="_blank"', index)) !== -1) {
        const chunk = text.slice(index, index + 260);
        const rel = chunk.match(/rel="([^"]*)"/);
        if (!rel || rel[1] !== "noreferrer") {
          bad.push(`${relative(ROOT, file)}: rel=${rel ? rel[1] : "missing"}`);
        }
        index += 10;
      }
    }
    expect(bad).toEqual([]);
  });

  it("does not keep the eight dead CSS variables", () => {
    const dead = [
      "--bg-0",
      "--bg-1",
      "--ease-in",
      "--look-x",
      "--look-y",
      "--shadow-cameo",
      "--stage-light",
      "--stage-line"
    ];
    const leftovers = [];
    for (const file of cssFiles) {
      const text = readFileSync(file, "utf8");
      for (const name of dead) {
        if (text.includes(`${name}:`)) leftovers.push(`${relative(ROOT, file)}: ${name}`);
      }
    }
    expect(leftovers).toEqual([]);
  });
});
