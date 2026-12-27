import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Compass,
  Download,
  Folder,
  Globe2,
  MessageSquare,
  PlaySquare,
  Sparkles,
  Terminal
} from "lucide-react";
import { useI18n } from "../lib/i18n.jsx";
import { AgentLine } from "./AgentLine.jsx";
import { WorkMethodSection } from "./HowIWork.jsx";

const FIND_CARDS = [
  { id: "projects", view: "projects", Icon: Folder, cta: "about.openProjects" },
  { id: "dashboard", view: "github", Icon: Terminal, cta: "about.openDashboard" },
  { id: "agents", view: "welcome", anchor: "welcome-agents", Icon: MessageSquare, cta: "about.openAgents" },
  { id: "world", view: "world", Icon: Globe2, cta: "about.openWorld" }
];

const GUIDE_STEPS = [
  { id: "01", key: "step1", Icon: Compass, tipCount: 2 },
  { id: "02", key: "step2", Icon: Terminal, tipCount: 2 },
  { id: "03", key: "step3", Icon: Globe2, tipCount: 3 },
  { id: "04", key: "step4", Icon: PlaySquare, tipCount: 2 },
  { id: "05", key: "step5", Icon: Folder, tipCount: 2 },
  { id: "06", key: "step6", Icon: MessageSquare, tipCount: 1 },
  { id: "07", key: "step7", Icon: Sparkles, tipCount: 1 }
];

const QUICK_TIP_KEYS = ["intro.tip1", "intro.tip2", "intro.tip3", "intro.tip4"];

const SWITCH_ITEMS = [
  ["welcome", "pages.switch.welcome"],
  ["about", "pages.switch.about"],
  ["how", "pages.switch.how"],
  ["proposal", "pages.switch.proposal"],
  ["contact", "pages.switch.contact"]
];

const PROPOSAL_BLOCKS = ["problem", "offer", "scope", "out", "time"];
const INVEST_STEPS = ["sign", "map", "auto", "care"];
const METHOD_STEP_IDS = ["1", "2", "3", "4", "5"];

const MYAGENT_URL = "https://mikaeldmts.space";
const LINKEDIN_URL = "https://www.linkedin.com/in/mikaelferreira";
const GITHUB_URL = "https://github.com/mikaeldmts";

function PageSwitcher({ current, onNavigate }) {
  const { t } = useI18n();
  return (
    <nav className="doc-switch" aria-label={t("pages.switchAria")}>
      {SWITCH_ITEMS.map(([id, key]) => (
        <button
          key={id}
          type="button"
          className={current === id ? "is-current" : ""}
          onClick={() => onNavigate?.(id)}
          aria-current={current === id ? "page" : undefined}
        >
          {t(key)}
        </button>
      ))}
    </nav>
  );
}

function PdfButton() {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className="doc-pdf-btn"
      onClick={() => window.print()}
      title={t("pages.downloadPdfHint")}
    >
      <Download size={15} aria-hidden="true" />
      <span>{t("pages.downloadPdf")}</span>
    </button>
  );
}

function DocPrint({ kicker, title, children }) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="doc-print-portal" hidden>
      <article className="doc-print">
        <p className="doc-print-kicker">{kicker}</p>
        <h1>{title}</h1>
        {children}
        <footer className="doc-print-foot">datazeromi · Mikael F. de Matos · mikaeldmts.space</footer>
      </article>
    </div>,
    document.body
  );
}

function AgentMarks() {
  return (
    <span className="doc-agents" aria-hidden="true">
      <AgentLine agent="leak" size={34} decorative />
      <AgentLine agent="muza" state="waiting" size={34} decorative />
    </span>
  );
}

export function AboutPage({ onNavigate }) {
  const { t } = useI18n();

  return (
    <motion.main
      className="doc-page"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      <PageSwitcher current="about" onNavigate={onNavigate} />
      <header className="doc-hero">
        <div className="doc-hero-copy">
          <span className="doc-kicker">{t("about.kicker")}</span>
          <h1>{t("about.title")}</h1>
          <p>{t("about.lead")}</p>
        </div>
        <AgentMarks />
      </header>

      <section className="doc-block" aria-labelledby="about-find-title">
        <div className="doc-block-head">
          <span className="doc-kicker">{t("about.findKicker")}</span>
          <h2 id="about-find-title">{t("about.findLead")}</h2>
        </div>
        <div className="doc-grid">
          {FIND_CARDS.map(({ id, view, anchor, Icon, cta }) => (
            <article key={id} className="doc-card">
              <span className="doc-card-icon">
                <Icon size={16} aria-hidden="true" />
              </span>
              <h3>{t(`about.find.${id}.title`)}</h3>
              <p>{t(`about.find.${id}.text`)}</p>
              <button type="button" className="doc-text-btn" onClick={() => onNavigate?.(view, anchor)}>
                <span>{t(cta)}</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </article>
          ))}
        </div>
      </section>

      <p className="doc-note">{t("about.guideNote")}</p>

      <section className="doc-block" aria-labelledby="intro-como-usar-title">
        <div className="doc-block-head">
          <span className="doc-kicker">{t("intro.sec2Kicker")}</span>
          <h2 id="intro-como-usar-title">{t("intro.sec2Title")}</h2>
          <p>{t("intro.sec2Lead")}</p>
        </div>
        <ol className="intro-steps">
          {GUIDE_STEPS.map(({ id, key, Icon, tipCount }) => (
            <li key={id} className="intro-step">
              <div className="intro-step-side">
                <span className="intro-step-num">{id}</span>
                <span className="intro-step-icon">
                  <Icon size={18} aria-hidden="true" />
                </span>
              </div>
              <div className="intro-step-body">
                <h3>{t(`intro.${key}.title`)}</h3>
                <p>{t(`intro.${key}.body`)}</p>
                {tipCount > 0 && (
                  <ul className="intro-step-tips">
                    {Array.from({ length: tipCount }).map((_, tipIndex) => (
                      <li key={tipIndex}>{t(`intro.${key}.tip${tipIndex + 1}`)}</li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="doc-block" aria-labelledby="intro-dicas-title">
        <div className="doc-block-head">
          <span className="doc-kicker">{t("intro.sec3Kicker")}</span>
          <h2 id="intro-dicas-title">{t("intro.sec3Title")}</h2>
        </div>
        <ul className="intro-tips-list">
          {QUICK_TIP_KEYS.map((tipKey) => (
            <li key={tipKey}>{t(tipKey)}</li>
          ))}
        </ul>
      </section>
    </motion.main>
  );
}

export function HowPage({ onNavigate }) {
  const { t } = useI18n();

  return (
    <motion.main
      className="doc-page"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      <PageSwitcher current="how" onNavigate={onNavigate} />
      <header className="doc-hero">
        <div className="doc-hero-copy">
          <span className="doc-kicker">{t("dashboard.how.kicker")}</span>
          <h1>{t("dashboard.how.title")}</h1>
          <p>{t("dashboard.how.lead")}</p>
          <PdfButton />
        </div>
        <AgentMarks />
      </header>

      <section className="doc-card doc-card-edge" aria-labelledby="work-edge-title">
        <span className="doc-kicker">{t("work.edgeKicker")}</span>
        <h2 id="work-edge-title">{t("welcome.how.who")}</h2>
        <p>{t("work.edge")}</p>
      </section>

      <WorkMethodSection showHeading={false} />

      <DocPrint kicker={t("dashboard.how.kicker")} title={t("dashboard.how.title")}>
        <p>{t("welcome.how.who")}</p>
        <p>{t("work.edge")}</p>
        <p>{t("dashboard.how.lead")}</p>
        <ol>
          {METHOD_STEP_IDS.map((id) => (
            <li key={id}>
              <strong>{t(`dashboard.how.step${id}.title`)}</strong>
              <span>{t(`dashboard.how.step${id}.body`)}</span>
            </li>
          ))}
        </ol>
        <p>
          <strong>{t("dashboard.how.commitLabel")}</strong> {t("dashboard.how.commit")}
        </p>
      </DocPrint>
    </motion.main>
  );
}

export function ProposalPage({ onNavigate }) {
  const { t } = useI18n();

  return (
    <motion.main
      className="doc-page"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      <PageSwitcher current="proposal" onNavigate={onNavigate} />
      <header className="doc-hero">
        <div className="doc-hero-copy">
          <span className="doc-kicker">{t("proposal.kicker")}</span>
          <h1>{t("proposal.title")}</h1>
          <p>{t("proposal.lead")}</p>
          <PdfButton />
        </div>
        <AgentMarks />
      </header>

      <div className="doc-stack">
        {PROPOSAL_BLOCKS.map((id) => (
          <section key={id} className="doc-card" aria-labelledby={`proposal-${id}`}>
            <h2 id={`proposal-${id}`}>{t(`proposal.${id}.title`)}</h2>
            <p>{t(`proposal.${id}.body`)}</p>
          </section>
        ))}

        <section className="doc-card" aria-labelledby="proposal-invest">
          <h2 id="proposal-invest">{t("proposal.invest.title")}</h2>
          <p>{t("proposal.invest.body")}</p>
          <ol className="doc-invest">
            {INVEST_STEPS.map((id) => (
              <li key={id}>
                <strong>{t(`proposal.invest.${id}.title`)}</strong>
                <span>{t(`proposal.invest.${id}.body`)}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="doc-card" aria-labelledby="proposal-terms">
          <h2 id="proposal-terms">{t("proposal.terms.title")}</h2>
          <ul className="doc-terms">
            <li>{t("proposal.terms.invoice")}</li>
            <li>{t("proposal.terms.validity")}</li>
            <li>{t("proposal.terms.confidential")}</li>
          </ul>
        </section>

        <section className="doc-card" aria-labelledby="proposal-accept">
          <h2 id="proposal-accept">{t("proposal.accept.title")}</h2>
          <p>{t("proposal.accept.body")}</p>
        </section>
      </div>

      <aside className="doc-cta">
        <p>{t("proposal.ctaBody")}</p>
        <a className="doc-pdf-btn" href={MYAGENT_URL} target="_blank" rel="noreferrer">
          <span>{t("proposal.cta")}</span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </aside>

      <DocPrint kicker={t("proposal.kicker")} title={t("proposal.title")}>
        <p>{t("proposal.lead")}</p>
        {PROPOSAL_BLOCKS.map((id) => (
          <section key={id}>
            <h2>{t(`proposal.${id}.title`)}</h2>
            <p>{t(`proposal.${id}.body`)}</p>
          </section>
        ))}
        <section>
          <h2>{t("proposal.invest.title")}</h2>
          <p>{t("proposal.invest.body")}</p>
          <ol>
            {INVEST_STEPS.map((id) => (
              <li key={id}>
                <strong>{t(`proposal.invest.${id}.title`)}</strong>
                <span>{t(`proposal.invest.${id}.body`)}</span>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h2>{t("proposal.terms.title")}</h2>
          <ul>
            <li>{t("proposal.terms.invoice")}</li>
            <li>{t("proposal.terms.validity")}</li>
            <li>{t("proposal.terms.confidential")}</li>
          </ul>
        </section>
        <section>
          <h2>{t("proposal.accept.title")}</h2>
          <p>{t("proposal.accept.body")}</p>
        </section>
        <p>
          {t("proposal.ctaBody")} {MYAGENT_URL}
        </p>
      </DocPrint>
    </motion.main>
  );
}

export function ContactPage({ onNavigate }) {
  const { t } = useI18n();

  return (
    <motion.main
      className="doc-page"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      <PageSwitcher current="contact" onNavigate={onNavigate} />
      <header className="doc-hero">
        <div className="doc-hero-copy">
          <span className="doc-kicker">{t("contact.kicker")}</span>
          <h1>{t("contact.title")}</h1>
          <p>{t("contact.lead")}</p>
        </div>
        <AgentMarks />
      </header>

      <div className="contact-grid">
        <a className="contact-card is-featured" href={MYAGENT_URL} target="_blank" rel="noreferrer">
          <span className="contact-card-agents" aria-hidden="true">
            <AgentLine agent="leak" size={28} decorative />
            <AgentLine agent="muza" state="waiting" size={28} decorative />
          </span>
          <span className="doc-kicker">{t("contact.myagent.kicker")}</span>
          <strong>{t("contact.myagent.title")}</strong>
          <p>{t("contact.myagent.body")}</p>
          <span className="contact-open">
            {t("contact.open")}
            <ArrowUpRight size={14} aria-hidden="true" />
          </span>
        </a>

        <a className="contact-card" href={LINKEDIN_URL} target="_blank" rel="noreferrer">
          <span className="doc-kicker">LINKEDIN</span>
          <strong>{t("contact.linkedin.title")}</strong>
          <p>{t("contact.linkedin.body")}</p>
          <span className="contact-open">
            {t("contact.open")}
            <ArrowUpRight size={14} aria-hidden="true" />
          </span>
        </a>

        <a className="contact-card" href={GITHUB_URL} target="_blank" rel="noreferrer">
          <span className="doc-kicker">GITHUB</span>
          <strong>{t("contact.github.title")}</strong>
          <p>{t("contact.github.body")}</p>
          <span className="contact-open">
            {t("contact.open")}
            <ArrowUpRight size={14} aria-hidden="true" />
          </span>
        </a>
      </div>
    </motion.main>
  );
}

export function PortfolioPages({ view, onNavigate }) {
  if (view === "how") return <HowPage onNavigate={onNavigate} />;
  if (view === "proposal") return <ProposalPage onNavigate={onNavigate} />;
  if (view === "contact") return <ContactPage onNavigate={onNavigate} />;
  return <AboutPage onNavigate={onNavigate} />;
}

export default PortfolioPages;
