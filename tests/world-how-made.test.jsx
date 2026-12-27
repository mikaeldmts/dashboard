import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WorldHowMade } from "../src/components/WorldHowMade.jsx";
import { LanguageProvider } from "../src/lib/i18n.jsx";

function renderMade(lang) {
  return render(
    <LanguageProvider initialLanguage={lang}>
      <WorldHowMade />
    </LanguageProvider>
  );
}

describe("World how-it-was-made section", () => {
  it("explains the in-portfolio observatory in Portuguese", () => {
    renderMade("pt");

    expect(screen.getByRole("heading", { level: 2, name: "Como foi feito" })).toBeInTheDocument();
    const text = screen.getByRole("region", { name: "Como foi feito" }).textContent;
    expect(text).toMatch(/demonstração/i);
    expect(text).toMatch(/6Point/);
    expect(text).toMatch(/Toca do Coelho/);
    expect(text).toMatch(/myagent/);
    expect(text).toMatch(/USGS/);
    expect(text).toMatch(/NASA EONET/);
    expect(text).toMatch(/Groq/);
    expect(text).toMatch(/Banco Mundial/);
    expect(text).toMatch(/Google Notícias/);
    expect(text).toMatch(/Monid/);
    expect(text).toMatch(/d3-geo/);
    expect(text).not.toMatch(/nb professional/i);
  });

  it("explains the same section in English", () => {
    renderMade("en");

    expect(screen.getByRole("heading", { level: 2, name: "How it was made" })).toBeInTheDocument();
    const text = screen.getByRole("region", { name: "How it was made" }).textContent;
    expect(text).toMatch(/demonstration/i);
    expect(text).toMatch(/6Point/);
    expect(text).toMatch(/Toca do Coelho/);
    expect(text).toMatch(/myagent/);
    expect(text).toMatch(/Google News/);
    expect(text).toMatch(/World Bank/);
    expect(text).toMatch(/every 4 minutes/);
    expect(text).toMatch(/40 seconds/);
    expect(text).not.toMatch(/nb professional/i);
  });
});
