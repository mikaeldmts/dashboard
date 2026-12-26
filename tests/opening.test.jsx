import { render, screen, waitFor } from "@testing-library/react";
import { MotionConfig } from "framer-motion";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createParticlesOptions } from "../src/components/Background.jsx";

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
