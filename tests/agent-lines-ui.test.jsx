import { act, render } from "@testing-library/react";
import { MotionConfig } from "framer-motion";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider, translate } from "../src/lib/i18n.jsx";
import {
  LEAK_LINE_KEYS,
  MUZA_LINE_KEYS,
  MascotOverlay
} from "../src/components/MascotCameo.jsx";

const GENERATED = [
  "Eu deixei o 6Point e a Toca do Coelho online: entra em My Projects.",
  "Meus projetos demo estão rodando agora, vai lá espiar.",
  "Se quiser ver meu método, abre como eu trabalho.",
  "A proposta comercial explica como eu contrato, sem preço fechado.",
  "Fala com os meus agentes no MyAgent e me chama em tempo real.",
  "O World Analysis é o meu observatório ao vivo, dá uma olhada."
];

function withProviders(ui, lang = "pt") {
  return (
    <LanguageProvider initialLanguage={lang}>
      <MotionConfig reducedMotion="always">{ui}</MotionConfig>
    </LanguageProvider>
  );
}

function flush() {
  return act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function renderOverlay(props = {}, lang = "pt") {
  const view = render(withProviders(<MascotOverlay {...props} />, lang));
  await flush();
  return view;
}

describe("Balões do agente com lote gerado", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0.2);
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    window.localStorage.clear();
  });

  it("consome o lote sem nova chamada até acabar e exibe o texto gerado", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ lines: GENERATED })
    }));
    vi.stubGlobal("fetch", fetchMock);

    const { container } = await renderOverlay();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/agent-lines?lang=pt");

    // Primeira aparição: 6500 + 0.2 * 3000 = 7100 ms.
    act(() => vi.advanceTimersByTime(7100));
    let overlay = container.querySelector(".mascot-overlay");
    expect(overlay).toBeTruthy();
    let bubble = overlay.querySelector(".mascot-bubble");
    expect(bubble).toHaveAttribute("data-line-source", "ai");
    expect(bubble.querySelector(".mascot-line").textContent).toBe(GENERATED[0]);

    // Segunda aparição: esconde em 8500 ms + próxima em 15000 + 0.2 * 7000.
    act(() => vi.advanceTimersByTime(8500));
    expect(container.querySelector(".mascot-overlay")).toBeNull();
    act(() => vi.advanceTimersByTime(16400));
    overlay = container.querySelector(".mascot-overlay");
    bubble = overlay.querySelector(".mascot-bubble");
    expect(bubble.querySelector(".mascot-line").textContent).toBe(GENERATED[1]);
    expect(bubble).toHaveAttribute("data-line-source", "ai");

    // Terceira aparição: ainda o mesmo lote, sem nova chamada à API.
    act(() => vi.advanceTimersByTime(8500));
    act(() => vi.advanceTimersByTime(16400));
    bubble = container.querySelector(".mascot-bubble");
    expect(bubble.querySelector(".mascot-line").textContent).toBe(GENERATED[2]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("quando a API falha, o balão aparece com os textos fixos atuais", async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error("Groq fora do ar");
    });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = await renderOverlay();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    act(() => vi.advanceTimersByTime(7100));
    const bubble = container.querySelector(".mascot-bubble");
    expect(bubble).toHaveAttribute("data-line-source", "fallback");
    const cameo = container.querySelector(".mascot-cameo");
    const isLeak = cameo.classList.contains("mascot-cameo--leak");
    const keys = isLeak ? LEAK_LINE_KEYS : MUZA_LINE_KEYS;
    expect(keys.map((key) => translate("pt", key))).toContain(
      bubble.querySelector(".mascot-line").textContent
    );
  });

  it("não busca lote nem mostra balão quando desabilitado (porta de entrada)", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ lines: GENERATED })
    }));
    vi.stubGlobal("fetch", fetchMock);

    const { container } = await renderOverlay({ enabled: false });
    expect(fetchMock).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(60_000));
    expect(container.querySelector(".mascot-overlay")).toBeNull();
  });

  it("pede o lote no idioma ativo (en) e pausa quando a aba fica oculta", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ lines: GENERATED })
    }));
    vi.stubGlobal("fetch", fetchMock);
    let hiddenValue = true;
    const hiddenSpy = vi.spyOn(document, "hidden", "get");
    hiddenSpy.mockImplementation(() => hiddenValue);

    await renderOverlay({}, "en");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/agent-lines?lang=en");

    // Aba oculta na montagem: agenda, mas não dispara o balão.
    const { container } = render(withProviders(<MascotOverlay />, "en"));
    await flush();
    act(() => vi.advanceTimersByTime(60_000));
    expect(container.querySelector(".mascot-overlay")).toBeNull();

    // Ao voltar a ficar visível, reagenda e mostra o balão.
    hiddenValue = false;
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    act(() => vi.advanceTimersByTime(7100));
    expect(container.querySelector(".mascot-bubble")).toBeTruthy();
  });
});
