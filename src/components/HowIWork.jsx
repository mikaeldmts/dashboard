import { motion } from "framer-motion";
import { ArrowRight, Check, Compass, PieChart, TrendingUp, User } from "lucide-react";
import { useI18n } from "../lib/i18n.jsx";
import { AgentLine } from "./AgentLine.jsx";

const DASHBOARD_STEPS = [
  { id: "1", Icon: Compass },
  { id: "2", Icon: PieChart },
  { id: "3", Icon: TrendingUp },
  { id: "4", Icon: User },
  { id: "5", Icon: Check }
];

const BRIDGE_LINKS = [
  { id: "about", key: "welcome.how.linkAbout" },
  { id: "how", key: "welcome.how.linkHow" },
  { id: "proposal", key: "welcome.how.linkProposal" },
  { id: "contact", key: "welcome.how.linkContact" }
];

// Bloco curto da página de boas-vindas: ponte, sem o método detalhado.
export function WelcomeHow({ onNavigate }) {
  const { t } = useI18n();

  return (
    <aside className="welcome-how" aria-labelledby="welcome-how-kicker">
      <div className="welcome-how-head">
        <span className="welcome-how-agents" aria-hidden="true">
          <AgentLine agent="leak" size={26} decorative />
          <AgentLine agent="muza" state="waiting" size={26} decorative />
        </span>
        <span id="welcome-how-kicker" className="welcome-how-kicker">
          {t("welcome.how.kicker")}
        </span>
      </div>

      <p className="welcome-how-who">{t("welcome.how.who")}</p>
      <p className="welcome-how-bridge">{t("welcome.how.bridge")}</p>

      <div className="welcome-how-links">
        {BRIDGE_LINKS.map(({ id, key }) => (
          <button
            key={id}
            type="button"
            className="welcome-how-link"
            onClick={() => onNavigate?.(id)}
          >
            <span>{t(key)}</span>
            <ArrowRight size={13} aria-hidden="true" />
          </button>
        ))}
      </div>
    </aside>
  );
}

// Resumo curto no dashboard: o método completo mora na página própria.
export function DashboardHowSummary({ variants, onOpen }) {
  const { t } = useI18n();

  return (
    <motion.section
      className="work-method work-method-summary"
      variants={variants}
      aria-labelledby="work-summary-title"
    >
      <div className="work-method-head">
        <div className="work-method-heading">
          <span className="work-method-kicker">{t("dashboard.how.kicker")}</span>
          <h2 id="work-summary-title">{t("dashboard.how.title")}</h2>
          <p>{t("dashboard.how.summary")}</p>
        </div>
        <span className="work-method-agents" aria-hidden="true">
          <AgentLine agent="leak" size={38} decorative />
          <AgentLine agent="muza" state="waiting" size={38} decorative />
        </span>
      </div>
      <button type="button" className="work-method-open" onClick={onOpen}>
        <span>{t("dashboard.how.open")}</span>
        <ArrowRight size={15} aria-hidden="true" />
      </button>
    </motion.section>
  );
}

// As cinco etapas completas, o compromisso de 30 dias. Usado só na página própria.
export function WorkMethodSection({ variants, showHeading = true }) {
  const { t } = useI18n();
  const Tag = motion.section;

  return (
    <Tag
      className="work-method"
      variants={variants}
      aria-labelledby={showHeading ? "work-method-title" : undefined}
      aria-label={showHeading ? undefined : t("dashboard.how.title")}
    >
      {showHeading && (
        <div className="work-method-head">
          <div className="work-method-heading">
            <span className="work-method-kicker">{t("dashboard.how.kicker")}</span>
            <h2 id="work-method-title">{t("dashboard.how.title")}</h2>
            <p>{t("dashboard.how.lead")}</p>
          </div>
          <span className="work-method-agents" aria-hidden="true">
            <AgentLine agent="leak" size={38} decorative />
            <AgentLine agent="muza" state="waiting" size={38} decorative />
          </span>
        </div>
      )}

      <ol className="work-method-steps">
        {DASHBOARD_STEPS.map(({ id, Icon }) => (
          <li key={id} className="work-method-step">
            <div className="work-method-step-side">
              <span className="work-method-step-num" aria-hidden="true">
                {id.padStart(2, "0")}
              </span>
              <span className="work-method-step-icon">
                <Icon size={17} aria-hidden="true" />
              </span>
            </div>
            <div className="work-method-step-body">
              <h3>{t(`dashboard.how.step${id}.title`)}</h3>
              <p>{t(`dashboard.how.step${id}.body`)}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="work-method-commit">
        <span className="work-method-commit-label">{t("dashboard.how.commitLabel")}</span>
        <p>{t("dashboard.how.commit")}</p>
      </div>
    </Tag>
  );
}

export default WelcomeHow;
