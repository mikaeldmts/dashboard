import { motion } from "framer-motion";
import { Check, Compass, PieChart, TrendingUp, User } from "lucide-react";
import { useI18n } from "../lib/i18n.jsx";
import { AgentLine } from "./AgentLine.jsx";

const DASHBOARD_STEPS = [
  { id: "1", Icon: Compass },
  { id: "2", Icon: PieChart },
  { id: "3", Icon: TrendingUp },
  { id: "4", Icon: User },
  { id: "5", Icon: Check }
];

const WELCOME_STEPS = ["1", "2", "3", "4", "5"];

// Bloco curto da página de boas-vindas: quem sou eu e como eu trabalho.
export function WelcomeHow() {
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

      <ol className="welcome-how-steps">
        {WELCOME_STEPS.map((id) => (
          <li key={id}>
            <span aria-hidden="true">{id.padStart(2, "0")}</span>
            {t(`welcome.how.step${id}`)}
          </li>
        ))}
      </ol>

      <div className="welcome-how-commit">
        <span className="welcome-how-commit-label">{t("welcome.how.commitLabel")}</span>
        <p>{t("welcome.how.commit")}</p>
      </div>
    </aside>
  );
}

// Seção detalhada do dashboard: as cinco etapas completas e o compromisso.
export function WorkMethodSection({ variants }) {
  const { t } = useI18n();

  return (
    <motion.section
      className="work-method"
      variants={variants}
      aria-labelledby="work-method-title"
    >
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
    </motion.section>
  );
}

export default WelcomeHow;
