import { fireEvent, render, screen, within } from "@testing-library/react";
import { MotionConfig } from "framer-motion";
import { describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "../src/lib/i18n.jsx";
import { WelcomeHow } from "../src/components/HowIWork.jsx";
import { HamburgerMenu } from "../src/components/HamburgerMenu.jsx";
import { HowPage, ProposalPage, ContactPage, AboutPage } from "../src/components/PortfolioPages.jsx";

function renderUi(ui, lang = "pt") {
  return render(
    <MotionConfig reducedMotion="always">
      <LanguageProvider initialLanguage={lang}>{ui}</LanguageProvider>
    </MotionConfig>
  );
}

describe("portfolio pages", () => {
  it("keeps the welcome block as a bridge, without the detailed method", () => {
    const onNavigate = vi.fn();
    renderUi(<WelcomeHow onNavigate={onNavigate} />);

    expect(screen.getByText(/Sete anos de operação administrativa/i)).toBeInTheDocument();
    expect(screen.queryByText(/Sento com quem executa/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Como eu trabalho/i }));
    fireEvent.click(screen.getByRole("button", { name: /Proposta comercial/i }));
    fireEvent.click(screen.getByRole("button", { name: /Entre em contato comigo/i }));
    fireEvent.click(screen.getByRole("button", { name: /O que é este site/i }));

    expect(onNavigate.mock.calls.map((call) => call[0])).toEqual([
      "how",
      "proposal",
      "contact",
      "about"
    ]);
  });

  it("moves the five steps, the 30-day commitment and the pdf action to the method page", () => {
    renderUi(<HowPage onNavigate={() => {}} />);
    const page = screen.getByRole("main");
    expect(within(page).getByRole("heading", { name: "Como eu trabalho" })).toBeInTheDocument();
    expect(within(page).getByRole("heading", { name: "Imersão" })).toBeInTheDocument();
    expect(within(page).getByRole("heading", { name: "Mapeamento com número" })).toBeInTheDocument();
    expect(within(page).getByRole("heading", { name: "Priorização visível" })).toBeInTheDocument();
    expect(within(page).getByRole("heading", { name: "Protótipo com o usuário do lado" })).toBeInTheDocument();
    expect(within(page).getByRole("heading", { name: "Entrega com dono e medição" })).toBeInTheDocument();
    expect(within(page).getByText(/Em 30 dias, o mapa completo/i)).toBeInTheDocument();
    expect(within(page).getByText(/O método começa nessa rotina real/i)).toBeInTheDocument();
    expect(within(page).getByRole("button", { name: /Baixar PDF/i })).toBeInTheDocument();
  });

  it("explains hiring without a fixed price and points contact to myagent", () => {
    renderUi(<ProposalPage onNavigate={() => {}} />);
    const page = screen.getByRole("main");
    expect(within(page).getByRole("heading", { name: "Como contratar" })).toBeInTheDocument();
    expect(within(page).getByRole("heading", { name: "Fora do escopo" })).toBeInTheDocument();
    expect(within(page).getByText("Assinatura")).toBeInTheDocument();
    expect(within(page).getByText("Entrega do mapa")).toBeInTheDocument();
    expect(within(page).getByText("Primeira automação rodando")).toBeInTheDocument();
    expect(within(page).getByText("Sustentação mensal")).toBeInTheDocument();
    expect(within(page).getByText(/Nota fiscal por parcela/i)).toBeInTheDocument();
    expect(within(page).getByText(/vale por 15 dias/i)).toBeInTheDocument();
    expect(within(page).getByText(/Confidencialidade/i)).toBeInTheDocument();
    expect(within(page).getByRole("heading", { name: "Aceite" })).toBeInTheDocument();
    const cta = within(page).getByRole("link", { name: /Falar pelo myagent/i });
    expect(cta).toHaveAttribute("href", "https://myecosystem.space");
    expect(page.textContent).not.toMatch(/R\$\s*\d|US\$\s*\d|\b\d+\s*(reais|dollars)\b/i);
    expect(within(page).getByRole("button", { name: /Baixar PDF/i })).toBeInTheDocument();
  });

  it("offers linkedin, github and a featured myagent that can call Mikael", () => {
    renderUi(<ContactPage onNavigate={() => {}} />);
    expect(screen.getByRole("link", { name: /myecosystem\.space/i })).toHaveAttribute(
      "href",
      "https://myecosystem.space"
    );
    expect(screen.getByText(/pode me chamar em tempo real/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /LinkedIn/i })).toHaveAttribute(
      "href",
      "https://www.linkedin.com/in/mikaelferreira"
    );
    expect(screen.getByRole("link", { name: /GitHub/i })).toHaveAttribute(
      "href",
      "https://github.com/mikaeldmts"
    );
  });

  it("says what the site is: observatory, portfolio, projects, dashboard, agents and world analysis", () => {
    renderUi(<AboutPage onNavigate={() => {}} />);
    expect(screen.getByRole("heading", { name: /meu observatório e o meu portfólio/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Projetos" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Leak e Muza" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "World Analysis" })).toBeInTheDocument();
    expect(screen.getAllByText(/Overthinker\/myagent/i).length).toBeGreaterThan(0);
  });

  it("lists the new menu items in order, beside the pages that already existed", () => {
    renderUi(<HamburgerMenu activeView="about" onSelectView={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /Abrir menu de navegação/i }));
    const text = document.body.textContent || "";
    const about = text.indexOf("O que é este site");
    const how = text.indexOf("Como eu trabalho");
    const proposal = text.indexOf("Proposta comercial");
    const contact = text.indexOf("Entre em contato comigo");
    const github = text.indexOf("GitHub Dashboard");
    const streaming = text.indexOf("My Streaming");
    expect(about).toBeGreaterThan(-1);
    expect(about).toBeLessThan(how);
    expect(how).toBeLessThan(proposal);
    expect(proposal).toBeLessThan(contact);
    expect(contact).toBeLessThan(github);
    expect(github).toBeLessThan(streaming);
  });
});
