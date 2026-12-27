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
import { AgentBilling, AgentCallDemo, AgentMarquee } from "../src/components/AgentShowcase.jsx";
import { WelcomePortal } from "../src/components/WelcomePortal.jsx";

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

  it("renderiza Leak e Muza como linhas vivas em SVG inline", () => {
    const { container } = render(
      withProviders(
        <>
          <MascotFigure agent="leak" size={48} />
          <MascotFigure agent="muza" size={48} />
        </>
      )
    );
    expect(container.querySelectorAll("svg.ot-line")).toHaveLength(2);
    expect(container.querySelector("svg.ot-line-leak")).toBeInTheDocument();
    expect(container.querySelector("svg.ot-line-muza")).toBeInTheDocument();
    expect(container.querySelector(".ot-bot")).toBeNull();
    expect(container.querySelector(".ot-line-muza")).toHaveAttribute("data-agent", "muza");
    expect(container.querySelector(".ot-line-leak .ot-line-stroke")).toBeInTheDocument();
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

describe("Agent showcase", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("a cartela mostra o lockup e responde ao clique em cada personagem", () => {
    const { container } = render(withProviders(<AgentBilling />));
    expect(screen.getByText("Leak")).toBeInTheDocument();
    expect(screen.getByText("Muza")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cutucar Leak" }));
    expect(container.querySelector(".agent-billing")).toHaveClass("is-poked-leak");
    expect(container.querySelector(".agent-billing-line").textContent).toContain("Leak:");

    fireEvent.click(screen.getByRole("button", { name: "Cutucar Muza" }));
    expect(container.querySelector(".agent-billing")).toHaveClass("is-poked-muza");
    expect(container.querySelector(".agent-billing-line").textContent).toContain("Muza:");

    act(() => {
      vi.advanceTimersByTime(2700);
    });
    expect(container.querySelector(".agent-billing")).not.toHaveClass("is-poked");
  });

  it("a mesa de roteiro só mostra a Muza depois do @muza", () => {
    const { container } = render(withProviders(<AgentCallDemo />));
    expect(container.querySelector(".agent-call-msg.is-muza")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Chamar @muza/ }));
    expect(container.querySelector(".agent-call-msg.is-leak")).toBeTruthy();
    expect(container.querySelector(".agent-call-msg.is-muza")).toBeNull();

    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(container.querySelector(".agent-call-msg.is-muza")).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByRole("button", { name: /Chamar de novo/ })).toBeEnabled();
  });

  it("a marquesina é decorativa e repete o elenco", () => {
    const { container } = render(withProviders(<AgentMarquee />));
    expect(container.querySelector(".agent-marquee")).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelectorAll(".agent-marquee-group")).toHaveLength(2);
    expect(container.textContent).toContain("LEAK & MUZA");
  });

  it("tem textos da cartela em português e inglês", () => {
    for (const key of ["welcome.billingLine", "welcome.callBtn", "welcome.callMuzaReply", "welcome.marqueeNow"]) {
      expect(translate("pt", key)).not.toBe(key);
      expect(translate("en", key)).not.toBe(key);
      expect(translate("pt", key)).not.toBe(translate("en", key));
    }
  });
});

describe("Welcome salutation language", () => {
  it("escolher PT-BR na barra de saludo também coloca a interface em português", () => {
    render(
      <LanguageProvider initialLanguage="en">
        <MotionConfig reducedMotion="always">
          <WelcomePortal />
        </MotionConfig>
      </LanguageProvider>
    );

    const ptTab = screen.getByRole("tab", { name: "PT-BR" });
    fireEvent.click(ptTab);
    expect(ptTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { name: "Leak e Muza, meus agentes" })).toBeInTheDocument();
    expect(screen.getByText(/O Leak é o meu agente para assuntos simples/i)).toBeInTheDocument();
  });
});
