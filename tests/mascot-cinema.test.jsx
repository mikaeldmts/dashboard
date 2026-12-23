import { act, fireEvent, render, screen } from "@testing-library/react";
import { MotionConfig } from "framer-motion";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider, translate } from "../src/lib/i18n.jsx";
import {
  LEAK_LINE_KEYS,
  MUZA_LINE_KEYS,
  MascotFigure,
  MascotOverlay,
  MascotPorter
} from "../src/components/MascotCameo.jsx";

function withProviders(ui) {
  return (
    <LanguageProvider initialLanguage="pt">
      <MotionConfig reducedMotion="always">{ui}</MotionConfig>
    </LanguageProvider>
  );
}

describe("Mascot cameos", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renderiza Leak e Muza como SVG inline", () => {
    const { container } = render(
      withProviders(
        <>
          <MascotFigure agent="leak" size={48} />
          <MascotFigure agent="muza" size={48} />
        </>
      )
    );
    expect(container.querySelectorAll("svg.ot-bot")).toHaveLength(2);
    expect(container.querySelector("svg.ot-bot-leak")).toBeInTheDocument();
    expect(container.querySelector("svg.ot-bot-muza")).toBeInTheDocument();
  });

  it("o porter leva à seção pelo CTA e reage ao clique na figura", () => {
    const onFollow = vi.fn();
    const { container } = render(
      withProviders(
        <MascotPorter
          agent="leak"
          side="left"
          line="Vem cá"
          ctaLabel="Suíte"
          tag="[agente]"
          onFollow={onFollow}
        />
      )
    );

    fireEvent.click(screen.getByRole("button", { name: "Suíte" }));
    expect(onFollow).toHaveBeenCalledTimes(1);

    const figureButton = container.querySelector(".mascot-figure-btn");
    expect(figureButton).toHaveAccessibleName("Cutucar Leak");
    fireEvent.click(figureButton);
    expect(container.querySelector(".mascot-cameo")).toHaveClass("is-poked");

    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(container.querySelector(".mascot-cameo")).not.toHaveClass("is-poked");
  });

  it("a camada global sorteia uma aparição decorativa de Leak ou Muza", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.2);
    const { container } = render(withProviders(<MascotOverlay />));
    expect(container.querySelector(".mascot-overlay")).toBeNull();

    act(() => {
      vi.advanceTimersByTime(8000);
    });

    const overlay = container.querySelector(".mascot-overlay");
    expect(overlay).toBeTruthy();
    expect(overlay).toHaveAttribute("aria-hidden", "true");

    const cameo = overlay.querySelector(".mascot-cameo");
    const isLeak = cameo.classList.contains("mascot-cameo--leak");
    expect(isLeak || cameo.classList.contains("mascot-cameo--muza")).toBe(true);

    const keys = isLeak ? LEAK_LINE_KEYS : MUZA_LINE_KEYS;
    const bubbleText = cameo.querySelector(".mascot-line").textContent;
    expect(keys.map((key) => translate("pt", key))).toContain(bubbleText);
  });

  it("tem falas em português e inglês para os dois agentes", () => {
    for (const key of [...LEAK_LINE_KEYS, ...MUZA_LINE_KEYS]) {
      expect(translate("pt", key)).not.toBe(key);
      expect(translate("en", key)).not.toBe(key);
    }
  });
});
