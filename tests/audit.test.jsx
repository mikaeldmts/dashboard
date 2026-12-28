import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { MotionConfig } from "framer-motion";
import { describe, expect, it, vi } from "vitest";
import { App } from "../src/App.jsx";
import { createParticlesOptions } from "../src/components/Background.jsx";
import { ErrorBoundary, ViewLoading } from "../src/components/ErrorBoundary.jsx";
import { HamburgerMenu } from "../src/components/HamburgerMenu.jsx";
import { useGithubData } from "../src/hooks/useGithubData.js";
import { LanguageProvider, useI18n } from "../src/lib/i18n.jsx";
import { sanitizeContentHtml } from "../src/lib/streaming.js";
import { applyViewMeta, canonicalUrl, renderViewDocument, resolveViewMeta, shareUrl, STATIC_HTML_VIEWS } from "../src/lib/viewMeta.js";
import { staticHtmlPath } from "../src/lib/staticViews.js";
import middleware from "../middleware.js";

const ROOT = process.cwd();

function renderUi(ui, lang = "pt") {
  return render(
    <MotionConfig reducedMotion="always">
      <LanguageProvider initialLanguage={lang}>{ui}</LanguageProvider>
    </MotionConfig>
  );
}

describe("meta por view (A4)", () => {
  it("has distinct title, description and canonical per view and language", () => {
    const howPt = resolveViewMeta("how", "pt");
    const howEn = resolveViewMeta("how", "en");
    const proposalPt = resolveViewMeta("proposal", "pt");
    const proposalEn = resolveViewMeta("proposal", "en");

    expect(howPt.title).toMatch(/Como eu trabalho/);
    expect(howEn.title).toMatch(/How I work/);
    expect(howPt.description).toMatch(/30 dias/);
    expect(howEn.description).toMatch(/30 days/);
    expect(proposalPt.title).toMatch(/Proposta comercial/);
    expect(proposalEn.title).toMatch(/Commercial proposal/);
    expect(proposalPt.description).toMatch(/Valores combinados caso a caso/);
    expect(proposalPt.title).not.toBe(howPt.title);
    expect(proposalPt.description).not.toBe(howPt.description);
    expect(canonicalUrl("how")).toBe("https://datazeromi.vercel.app/?view=how");
    expect(canonicalUrl("proposal")).toBe("https://datazeromi.vercel.app/?view=proposal");
    expect(canonicalUrl("gate")).toBe("https://datazeromi.vercel.app/");
  });

  it("updates document title, description, OG and canonical on the client", () => {
    applyViewMeta("how", "pt");
    expect(document.title).toBe("Como eu trabalho · Método em 30 dias · Mikael F. de Matos");
    expect(document.querySelector('meta[name="description"]').getAttribute("content")).toMatch(/30 dias/);
    expect(document.querySelector('meta[property="og:title"]').getAttribute("content")).toMatch(/Como eu trabalho/);
    expect(document.querySelector('meta[property="og:url"]').getAttribute("content")).toBe(
      "https://datazeromi.vercel.app/?view=how"
    );
    expect(document.querySelector('link[rel="canonical"]').getAttribute("href")).toBe(
      "https://datazeromi.vercel.app/?view=how"
    );

    applyViewMeta("proposal", "en");
    expect(document.title).toMatch(/Commercial proposal/);
    expect(document.querySelector('meta[name="description"]').getAttribute("content")).toMatch(/case by case/);
    expect(document.querySelector('link[rel="canonical"]').getAttribute("href")).toBe(
      "https://datazeromi.vercel.app/?view=proposal"
    );
  });

  it("rewrites shared ?view= links to static HTML in the edge middleware, with robots.txt and canonical", () => {
    for (const view of STATIC_HTML_VIEWS) {
      const response = middleware(new Request(`https://datazeromi.vercel.app/?view=${view}`));
      expect(response?.headers.get("x-middleware-rewrite")).toBe(
        `https://datazeromi.vercel.app/${view}.html`
      );
    }
    expect(middleware(new Request("https://datazeromi.vercel.app/"))).toBeUndefined();
    expect(middleware(new Request("https://datazeromi.vercel.app/?view=desconhecido"))).toBeUndefined();
    expect(existsSync(join(ROOT, "public/robots.txt"))).toBe(true);
    expect(readFileSync(join(ROOT, "public/robots.txt"), "utf8")).toMatch(/User-agent: \*/);
    expect(readFileSync(join(ROOT, "index.html"), "utf8")).toMatch(/rel="canonical"/);
  });

  it("rewrites ?lang=en to the English preview and keeps Portuguese as the default", () => {
    expect(staticHtmlPath("how", null)).toBe("how.html");
    expect(staticHtmlPath("how", "pt-BR")).toBe("how.html");
    expect(staticHtmlPath("how", "en")).toBe("how.en.html");
    expect(staticHtmlPath("proposal", "en-US")).toBe("proposal.en.html");
    expect(middleware(new Request("https://datazeromi.vercel.app/?view=how&lang=en"))?.headers.get("x-middleware-rewrite")).toBe(
      "https://datazeromi.vercel.app/how.en.html"
    );
    expect(middleware(new Request("https://datazeromi.vercel.app/?view=proposal&lang=en"))?.headers.get("x-middleware-rewrite")).toBe(
      "https://datazeromi.vercel.app/proposal.en.html"
    );
    expect(middleware(new Request("https://datazeromi.vercel.app/?view=how&lang=pt"))?.headers.get("x-middleware-rewrite")).toBe(
      "https://datazeromi.vercel.app/how.html"
    );

    const shell = `<html lang="en"><head><title>old</title><meta name="description" content="old" /><meta property="og:title" content="old" /><meta property="og:description" content="old" /><meta property="og:url" content="old" /><meta property="og:locale" content="old" /><meta property="og:locale:alternate" content="old" /><meta name="twitter:title" content="old" /><meta name="twitter:description" content="old" /><link rel="canonical" href="old" /></head><body></body></html>`;
    const howEn = renderViewDocument(shell, "how", "en");
    const proposalPt = renderViewDocument(shell, "proposal", "pt");
    expect(howEn).toMatch(/<html lang="en">/);
    expect(howEn).toMatch(/How I work/);
    expect(howEn).toMatch(/30 days/);
    expect(howEn).toMatch(/property="og:locale" content="en_US"/);
    expect(howEn).toMatch(/property="og:description" content="In 30 days/);
    expect(howEn).toMatch(/\?view=how&amp;lang=en/);
    expect(proposalPt).toMatch(/<html lang="pt-BR">/);
    expect(proposalPt).toMatch(/Proposta comercial/);
    expect(proposalPt).toMatch(/Valores combinados caso a caso/);
    expect(proposalPt).not.toMatch(/lang=en/);
    expect(shareUrl("how", "en")).toBe("https://datazeromi.vercel.app/?view=how&lang=en");
    expect(shareUrl("proposal", "pt")).toBe("https://datazeromi.vercel.app/?view=proposal");
  });

  it("keeps framer-motion out of the gate entry modules", () => {
    const files = [
      "src/main.jsx",
      "src/App.jsx",
      "src/components/OpeningGate.jsx",
      "src/components/Background.jsx",
      "src/components/HamburgerMenu.jsx",
      "src/components/AgentLine.jsx",
      "src/components/LanguageSwitcher.jsx"
    ];
    for (const file of files) {
      expect(readFileSync(join(ROOT, file), "utf8"), file).not.toMatch(/from ["']framer-motion["']/);
    }
  });
});

describe("ErrorBoundary e fallback de carregamento (A1)", () => {
  it("shows a short first-person message and the retry button when a view throws", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const onRetry = vi.fn();
    let shouldThrow = true;
    function Bomb() {
      if (shouldThrow) throw new Error("chunk failed");
      return <p>conteúdo recuperado</p>;
    }

    render(
      <ErrorBoundary
        onRetry={onRetry}
        title="Não consegui carregar esta página."
        body="Pode ter sido a rede ou uma atualização no site. Tente de novo."
        retry="Tentar de novo"
      >
        <Bomb />
      </ErrorBoundary>
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Não consegui carregar esta página/i })).toBeInTheDocument();
    expect(screen.getByText(/Pode ter sido a rede/i)).toBeInTheDocument();
    shouldThrow = false;
    fireEvent.click(screen.getByRole("button", { name: /Tentar de novo/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it("renders the live line fallback instead of null while a view loads", () => {
    render(<ViewLoading label="Carregando..." />);
    expect(screen.getByRole("status")).toHaveTextContent("Carregando...");
    expect(document.querySelector(".view-fallback .agent-line")).toBeTruthy();
  });
});

describe("dados só na view que usa e presença depois do Entrar (A2)", () => {
  it("does not fetch GitHub while disabled and fetches when enabled", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ login: "mikaeldmts", public_repos: 1 }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      })
    );

    const { rerender } = renderHook(({ enabled }) => useGithubData(undefined, { enabled }), {
      initialProps: { enabled: false }
    });
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(fetchSpy).not.toHaveBeenCalled();

    rerender({ enabled: true });
    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
  });

  it("makes no GitHub, world-intel or presence request on the gate, then starts after Entrar", async () => {
    window.scrollTo = vi.fn();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/api/chat?action=welcome")) {
        return new Response(JSON.stringify({ projects: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      if (url.includes("/api/streaming")) {
        return new Response(JSON.stringify({ posts: [], categories: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    });

    render(
      <MotionConfig reducedMotion="always">
        <LanguageProvider initialLanguage="pt">
          <App />
        </LanguageProvider>
      </MotionConfig>
    );

    expect(screen.getByRole("heading", { name: "O que é este site?" })).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 60));

    const urlsBefore = fetchSpy.mock.calls.map((call) => String(call[0]));
    expect(urlsBefore.some((url) => url.includes("/api/github"))).toBe(false);
    expect(urlsBefore.some((url) => url.includes("/api/world-intel"))).toBe(false);
    expect(urlsBefore.some((url) => url.includes("action=presence"))).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /Entrar/i }));

    await waitFor(() => {
      const urls = fetchSpy.mock.calls.map((call) => String(call[0]));
      expect(urls.some((url) => url.includes("/api/github"))).toBe(true);
      expect(urls.some((url) => url.includes("action=presence"))).toBe(true);
    });
    await waitFor(() =>
      expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument()
    );
  });

  it("caps the particles at about 30 fps", () => {
    expect(createParticlesOptions(false).fpsLimit).toBe(30);
    expect(createParticlesOptions(false, { lowPower: true }).fpsLimit).toBe(30);
  });
});

describe("idioma padrão pelo navegador (A6)", () => {
  it("starts in Portuguese when navigator.language is pt and in English otherwise", () => {
    const descriptor = Object.getOwnPropertyDescriptor(window.navigator, "language");
    const original = window.navigator.language;

    function Probe() {
      const { t } = useI18n();
      return <span>{t("gate.enter")}</span>;
    }

    try {
      Object.defineProperty(window.navigator, "language", { configurable: true, get: () => "pt-BR" });
      const pt = render(<LanguageProvider><Probe /></LanguageProvider>);
      expect(pt.getByText("Entrar")).toBeInTheDocument();
      pt.unmount();

      Object.defineProperty(window.navigator, "language", { configurable: true, get: () => "en-US" });
      const en = render(<LanguageProvider><Probe /></LanguageProvider>);
      expect(en.getByText("Enter")).toBeInTheDocument();
      en.unmount();
    } finally {
      if (descriptor) Object.defineProperty(window.navigator, "language", descriptor);
      else Object.defineProperty(window.navigator, "language", { configurable: true, get: () => original });
    }
  });
});

describe("menu acessível e HTML sanitizado (A6)", () => {
  it("moves focus into the menu on open and returns it to the trigger on close", async () => {
    renderUi(<HamburgerMenu activeView="gate" onSelectView={() => {}} />);
    const trigger = document.getElementById("hamburger-menu-btn");
    fireEvent.click(trigger);

    const drawer = document.getElementById("main-navigation-drawer");
    expect(drawer).toBeTruthy();
    await waitFor(() => expect(drawer.contains(document.activeElement)).toBe(true));

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("removes scripts, event handlers and javascript URLs from streaming HTML", () => {
    const dirty =
      '<p>Olá</p><script>alert(1)</script><img src="https://x.test/a.png" onerror="alert(1)"><a href="javascript:alert(1)">x</a>';
    const clean = sanitizeContentHtml(dirty);
    expect(clean).toContain("<p>Olá</p>");
    expect(clean).toContain('src="https://x.test/a.png"');
    expect(clean).not.toMatch(/script/i);
    expect(clean).not.toMatch(/onerror/i);
    expect(clean).not.toMatch(/javascript:/i);
  });
});
