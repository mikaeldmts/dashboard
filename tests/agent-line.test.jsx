import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AgentLine } from "../src/components/AgentLine.jsx";
import { AGENTS, LINE_TUNING, STATIC_D, lineState } from "../src/lib/mascot.js";

describe("Agent lines", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("maps state aliases and keeps distinct temperaments for Leak and Muza", () => {
    expect(lineState("working")).toBe("thinking");
    expect(lineState("speaking")).toBe("speaking");
    expect(lineState("executing")).toBe("executing");
    expect(lineState("waiting")).toBe("waiting");
    expect(lineState("anything-else")).toBe("idle");
    expect(AGENTS.leak.color).toBe("#34d399");
    expect(AGENTS.muza.color).toBe("#fbbf24");
    expect(LINE_TUNING.leak.tempo).toBeGreaterThan(LINE_TUNING.muza.tempo);
    expect(LINE_TUNING.muza.amp).toBeGreaterThan(LINE_TUNING.leak.amp);
  });

  it("renders one fine line per agent with the right state and no robot art", () => {
    const { container } = render(<AgentLine agent="muza" state="waiting" size={48} />);
    const svg = container.querySelector("svg.ot-line.ot-line-muza");
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute("data-agent", "muza");
    expect(svg).toHaveAttribute("data-state", "waiting");
    expect(svg.querySelectorAll("path.ot-line-stroke")).toHaveLength(1);
    expect(svg.querySelector(".ot-bot")).toBeNull();
  });

  it("stays static with prefers-reduced-motion and starts moving when it changes", () => {
    let matches = true;
    let onChange = null;
    const mql = {
      get matches() {
        return matches;
      },
      addEventListener: (event, cb) => {
        if (event === "change") onChange = cb;
      },
      removeEventListener: () => {}
    };
    vi.stubGlobal("matchMedia", vi.fn(() => mql));
    const raf = vi.fn(() => 1);
    vi.stubGlobal("requestAnimationFrame", raf);
    vi.stubGlobal("cancelAnimationFrame", vi.fn());

    const { container } = render(<AgentLine agent="leak" state="thinking" size={64} />);
    const stroke = container.querySelector(".ot-line-stroke");
    expect(stroke.getAttribute("d")).toBe(STATIC_D.leak);
    expect(raf).not.toHaveBeenCalled();
    expect(onChange).toBeTypeOf("function");

    matches = false;
    onChange();
    expect(raf).toHaveBeenCalled();
  });
});
