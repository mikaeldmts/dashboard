import { render, screen, waitFor } from "@testing-library/react";
import { MotionConfig } from "framer-motion";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createParticlesOptions } from "../src/components/Background.jsx";
import { LanguageProvider } from "../src/lib/i18n.jsx";
import { OpeningGate } from "../src/components/OpeningGate.jsx";
import { resolveInitialView } from "../src/App.jsx";

function renderStill(ui) {
  return render(<MotionConfig reducedMotion="always">{ui}</MotionConfig>);
}

describe("views that leave the opening bundle", () => {
  beforeEach(() => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ posts: [], categories: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      })
    );
  });

  it("renders the streaming library when that view is opened", async () => {
    const { StreamingView } = await import("../src/components/StreamingView.jsx");
    renderStill(<StreamingView />);
    expect(await screen.findByRole("heading", { name: /Content, classes and materials/i })).toBeInTheDocument();
    expect(screen.getByText("MY STREAMING // PERSONAL LIBRARY")).toBeInTheDocument();
  });

  it("renders the 3D globe when the observatory view is opened", async () => {
    const { InteractiveGlobe } = await import("../src/components/InteractiveGlobe.jsx");
    renderStill(<InteractiveGlobe />);
    expect(screen.getByText("3D PLANETARY SENSORS")).toBeInTheDocument();
    expect(document.querySelector(".globe-canvas-stage")).toBeTruthy();
  });

  it("keeps the particle layer as its own module and still builds valid options", async () => {
    const dust = await import("../src/components/ParticleDust.jsx");
    expect(dust.ParticleDust).toBeTypeOf("function");
    const options = createParticlesOptions(false);
    expect(options.particles.number.value).toBeGreaterThan(0);
    expect(options.fullScreen.enable).toBe(false);
  });

  it("shows the streaming total only after the view module loads, not on the welcome card copy", async () => {
    const { WelcomePortal } = await import("../src/components/WelcomePortal.jsx");
    renderStill(<WelcomePortal />);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Welcome to my observatory|Bem vindo ao meu observatório/i })).toBeInTheDocument();
    });
    expect(screen.queryByText("MY STREAMING // PERSONAL LIBRARY")).not.toBeInTheDocument();
    expect(screen.queryByText("3D PLANETARY SENSORS")).not.toBeInTheDocument();
  });
});

describe("opening gate", () => {
  it("shows the first-person door and enters the welcome page", () => {
    const onEnter = vi.fn();
    render(
      <MotionConfig reducedMotion="always">
        <LanguageProvider initialLanguage="pt">
          <OpeningGate onEnter={onEnter} />
        </LanguageProvider>
      </MotionConfig>
    );
    expect(screen.getByRole("heading", { name: "O que é este site?" })).toBeInTheDocument();
    expect(screen.getByText(/observatório e portfólio de Mikael Ferreira/i)).toBeInTheDocument();
    expect(screen.getByText(/Hoje eu construo automações, dados e agentes de IA/i)).toBeInTheDocument();
    screen.getByRole("button", { name: /Entrar/i }).click();
    expect(onEnter).toHaveBeenCalledTimes(1);
  });

  it("lands on a direct view and only uses the gate when there is no view", () => {
    const prev = window.location.href;
    window.history.replaceState({}, "", "/");
    expect(resolveInitialView()).toBe("gate");
    window.history.replaceState({}, "", "/?view=how");
    expect(resolveInitialView()).toBe("how");
    window.history.replaceState({}, "", "/?view=intro");
    expect(resolveInitialView()).toBe("welcome");
    window.history.replaceState({}, "", "/?view=nope");
    expect(resolveInitialView()).toBe("welcome");
    window.history.replaceState({}, "", "/?post=abc");
    expect(resolveInitialView()).toBe("streaming");
    window.history.replaceState({}, "", prev);
  });
});
