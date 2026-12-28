import { ArrowRight } from "lucide-react";
import "../gate.css";
import { useI18n } from "../lib/i18n.jsx";
import { AgentLine } from "./AgentLine.jsx";
import { HamburgerMenu } from "./HamburgerMenu.jsx";
import { LanguageSwitcher } from "./LanguageSwitcher.jsx";

export function OpeningGate({ onEnter, onNavigate }) {
  const { t } = useI18n();

  return (
    <main className="gate-stage">
      <div className="gate-lines" aria-hidden="true">
        <AgentLine agent="leak" size={320} decorative />
        <AgentLine agent="muza" state="waiting" size={260} decorative />
      </div>

      <header className="gate-bar">
        {typeof onNavigate === "function" ? (
          <HamburgerMenu activeView="gate" onSelectView={onNavigate} />
        ) : (
          <span />
        )}
        <span className="gate-brand">datazeromi</span>
        <LanguageSwitcher />
      </header>

      <div className="gate-stage-body">
        <div className="gate-copy">
          <p className="gate-kicker">{t("gate.kicker")}</p>
          <h1 className="gate-title">{t("gate.title")}</h1>
          <p className="gate-lead">{t("gate.lead")}</p>
          <p className="gate-body">{t("gate.body")}</p>
          <button type="button" className="gate-enter" onClick={onEnter}>
            <span>{t("gate.enter")}</span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
    </main>
  );
}

export default OpeningGate;
