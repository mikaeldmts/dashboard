import { createPortal } from "react-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Compass,
  Download,
  FileText,
  Folder,
  Globe2,
  MessageSquare,
  PieChart,
  PlaySquare,
  Route,
  ShieldCheck,
  Sparkles,
  Terminal,
  TrendingUp,
  User,
  X
} from "lucide-react";
import "../pages.css";
import "../immersive.css";
import { useI18n } from "../lib/i18n.jsx";
import { AgentLine } from "./AgentLine.jsx";
import { Reveal } from "./Reveal.jsx";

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

const HOW_STEPS = [
  { id: "1", Icon: Compass, agent: "leak" },
  { id: "2", Icon: PieChart, agent: "leak" },
  { id: "3", Icon: TrendingUp, agent: "muza" },
  { id: "4", Icon: User, agent: "muza" },
  { id: "5", Icon: Check, agent: "muza" }
];

const TIMELINE_WEEKS = ["week1", "week2", "week3", "week4"];

const PACKAGE_ITEMS = [
  { id: "map", Icon: Compass },
  { id: "priority", Icon: TrendingUp },
  { id: "automation", Icon: Terminal },
  { id: "training", Icon: FileText },
  { id: "measure", Icon: ShieldCheck }
];

const FLOW_STEPS = ["proposal", "accept", "start", "weekly", "measure"];

const WHY_ITEMS = [
  { id: "bridge", Icon: Route },
  { id: "ops", Icon: Compass },
  { id: "agents", Icon: Sparkles }
];

const MYAGENT_URL = "https://myecosystem.space";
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

function SavePdfButton({ className = "" }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className={`doc-pdf-btn${className ? ` ${className}` : ""}`}
      onClick={() => window.print()}
      title={t("pages.downloadPdfHint")}
    >
      <Download size={15} aria-hidden="true" />
      <span>{t("pages.savePdf")}</span>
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
        <footer className="doc-print-foot">datazeromi · Mikael F. de Matos · myecosystem.space</footer>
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

function HeroLines({ large = false }) {
  return (
    <div className={`imm-hero-lines${large ? " imm-hero-lines--large" : ""}`} aria-hidden="true">
      <span className="imm-hero-line imm-hero-line--leak">
        <AgentLine agent="leak" size={large ? 330 : 240} decorative />
      </span>
      <span className="imm-hero-line imm-hero-line--muza">
        <AgentLine agent="muza" state="waiting" size={large ? 280 : 200} decorative />
      </span>
    </div>
  );
}

export function AboutPage({ onNavigate }) {
  const { t } = useI18n();

  return (
    <main className="doc-page">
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
    </main>
  );
}

export function HowPage({ onNavigate }) {
  const { t } = useI18n();

  return (
    <main className="doc-page imm-page imm-how">
      <PageSwitcher current="how" onNavigate={onNavigate} />

      <header className="imm-hero">
        <HeroLines large />
        <div className="imm-hero-copy">
          <span className="doc-kicker">{t("dashboard.how.kicker")}</span>
          <h1>{t("dashboard.how.title")}</h1>
          <p className="imm-lead">{t("dashboard.how.lead")}</p>

          <Reveal className="imm-promise" delay={60}>
            <span className="imm-label">{t("how.promiseLabel")}</span>
            <p>{t("how.promise")}</p>
          </Reveal>

          <div className="imm-actions">
            <PdfButton />
            <button
              type="button"
              className="doc-text-btn"
              onClick={() => onNavigate?.("contact")}
            >
              <span>{t("how.ctaContact")}</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
          <span className="imm-scroll-hint" aria-hidden="true">
            <span>{t("how.scrollHint")}</span>
            <span className="imm-scroll-arrow">↓</span>
          </span>
        </div>
      </header>

      <section className="imm-section imm-method" aria-labelledby="how-method-title">
        <Reveal className="imm-section-head">
          <span className="doc-kicker">{t("how.methodKicker")}</span>
          <h2 id="how-method-title">{t("how.methodTitle")}</h2>
          <p>{t("how.methodLead")}</p>
        </Reveal>

        <ol className="imm-steps">
          {HOW_STEPS.map(({ id, Icon, agent }, index) => (
            <Reveal
              as="li"
              key={id}
              className={`imm-step imm-step--${agent}`}
              delay={Math.min(index * 40, 160)}
            >
              <div className="imm-step-rail" aria-hidden="true">
                <span className="imm-step-num">{id.padStart(2, "0")}</span>
                <span className="imm-step-node" />
                <span className="imm-step-icon">
                  <Icon size={17} aria-hidden="true" />
                </span>
              </div>
              <div className="imm-step-card">
                <div className="imm-step-head">
                  <h3>{t(`dashboard.how.step${id}.title`)}</h3>
                  <span className="imm-step-line" aria-hidden="true">
                    <AgentLine
                      agent={agent}
                      state={agent === "muza" ? "waiting" : "idle"}
                      size={74}
                      decorative
                    />
                  </span>
                </div>
                <p className="imm-step-summary">{t(`how.step${id}.summary`)}</p>
                <dl className="imm-facts">
                  <div className="imm-fact">
                    <dt>{t("how.whatIDo")}</dt>
                    <dd>{t(`how.step${id}.do`)}</dd>
                  </div>
                  <div className="imm-fact">
                    <dt>{t("how.whatYouGet")}</dt>
                    <dd>{t(`how.step${id}.receive`)}</dd>
                  </div>
                  <div className="imm-fact imm-fact--time">
                    <dt>{t("how.howLong")}</dt>
                    <dd>{t(`how.step${id}.time`)}</dd>
                  </div>
                </dl>
              </div>
            </Reveal>
          ))}
        </ol>
      </section>

      <section className="imm-section imm-timeline" aria-labelledby="how-timeline-title">
        <Reveal className="imm-section-head imm-section-head--row">
          <div>
            <span className="doc-kicker">{t("how.timelineKicker")}</span>
            <h2 id="how-timeline-title">{t("how.timelineTitle")}</h2>
            <p>{t("how.timelineLead")}</p>
          </div>
          <span className="imm-head-line" aria-hidden="true">
            <AgentLine agent="muza" state="waiting" size={148} decorative />
          </span>
        </Reveal>

        <ol className="imm-timeline-track">
          {TIMELINE_WEEKS.map((key, index) => (
            <Reveal
              as="li"
              key={key}
              className={`imm-week imm-week--${index % 2 === 0 ? "leak" : "muza"}`}
              delay={Math.min(index * 40, 160)}
            >
              <span className="imm-week-rail" aria-hidden="true">
                <span className="imm-week-node" />
              </span>
              <span className="imm-week-stage">{t(`how.timeline.${key}.stage`)}</span>
              <h3>{t(`how.timeline.${key}.title`)}</h3>
              <p>{t(`how.timeline.${key}.body`)}</p>
            </Reveal>
          ))}
          <Reveal as="li" className="imm-week imm-week--after" delay={160}>
            <span className="imm-week-rail" aria-hidden="true">
              <span className="imm-week-node" />
            </span>
            <span className="imm-week-stage">{t("how.timeline.after.stage")}</span>
            <h3>{t("how.timeline.after.title")}</h3>
            <p>{t("how.timeline.after.body")}</p>
          </Reveal>
        </ol>
        <p className="imm-note">{t("how.timelineNote")}</p>
      </section>

      <section className="imm-section imm-proof" aria-labelledby="how-proof-title">
        <Reveal className="imm-proof-card">
          <span className="doc-kicker">{t("how.proofKicker")}</span>
          <h2 id="how-proof-title">{t("how.proofTitle")}</h2>
          <p>{t("work.edge")}</p>
          <p>{t("how.proofBody")}</p>
        </Reveal>

        <div className="imm-proof-grid">
          <Reveal className="imm-proof-agent imm-proof-agent--leak" delay={60}>
            <div className="imm-proof-agent-head">
              <span className="imm-proof-agent-line" aria-hidden="true">
                <AgentLine agent="leak" size={84} decorative />
              </span>
              <h3>{t("how.proofLeakTitle")}</h3>
            </div>
            <p>{t("how.proofLeak")}</p>
          </Reveal>
          <Reveal className="imm-proof-agent imm-proof-agent--muza" delay={100}>
            <div className="imm-proof-agent-head">
              <span className="imm-proof-agent-line" aria-hidden="true">
                <AgentLine agent="muza" state="waiting" size={84} decorative />
              </span>
              <h3>{t("how.proofMuzaTitle")}</h3>
            </div>
            <p>{t("how.proofMuza")}</p>
          </Reveal>
        </div>

        <Reveal className="imm-proof-personal" delay={60}>
          <p>{t("how.proofPersonal")}</p>
          <button
            type="button"
            className="doc-text-btn"
            onClick={() => onNavigate?.("projects")}
          >
            <span>{t("how.linkProjects")}</span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        </Reveal>
      </section>

      <Reveal as="aside" className="imm-cta" aria-labelledby="how-cta-title">
        <span className="doc-kicker">{t("how.ctaKicker")}</span>
        <h2 id="how-cta-title">{t("how.ctaTitle")}</h2>
        <p>{t("how.ctaBody")}</p>
        <div className="imm-actions">
          <button
            type="button"
            className="imm-btn imm-btn--primary"
            onClick={() => onNavigate?.("contact")}
          >
            <MessageSquare size={16} aria-hidden="true" />
            <span>{t("how.ctaContact")}</span>
          </button>
          <a className="imm-btn" href={MYAGENT_URL} target="_blank" rel="noreferrer">
            <Sparkles size={15} aria-hidden="true" />
            <span>{t("how.ctaMyagent")}</span>
            <ArrowUpRight size={14} aria-hidden="true" />
          </a>
          <SavePdfButton className="imm-btn" />
        </div>
      </Reveal>

      <DocPrint kicker={t("dashboard.how.kicker")} title={t("dashboard.how.title")}>
        <p>
          <strong>{t("how.promiseLabel")}</strong> {t("how.promise")}
        </p>
        <p>{t("work.edge")}</p>
        <p>{t("how.proofBody")}</p>
        {HOW_STEPS.map(({ id }) => (
          <section key={id}>
            <h2>
              {id}. {t(`dashboard.how.step${id}.title`)}
            </h2>
            <p>{t(`how.step${id}.summary`)}</p>
            <p>
              <strong>{t("how.whatIDo")}</strong> {t(`how.step${id}.do`)}
            </p>
            <p>
              <strong>{t("how.whatYouGet")}</strong> {t(`how.step${id}.receive`)}
            </p>
            <p>
              <strong>{t("how.howLong")}</strong> {t(`how.step${id}.time`)}
            </p>
          </section>
        ))}
        <section>
          <h2>{t("how.timelineTitle")}</h2>
          <ul>
            {TIMELINE_WEEKS.map((key) => (
              <li key={key}>
                <strong>
                  {t(`how.timeline.${key}.title`)} · {t(`how.timeline.${key}.stage`)}
                </strong>
                <span> {t(`how.timeline.${key}.body`)}</span>
              </li>
            ))}
            <li>
              <strong>
                {t("how.timeline.after.title")} · {t("how.timeline.after.stage")}
              </strong>
              <span> {t("how.timeline.after.body")}</span>
            </li>
          </ul>
          <p>{t("how.timelineNote")}</p>
        </section>
        <section>
          <h2>{t("how.proofKicker")}</h2>
          <p>{t("how.proofPersonal")}</p>
        </section>
        <p>
          <strong>{t("how.ctaTitle")}</strong> {t("how.ctaBody")} {MYAGENT_URL}
        </p>
      </DocPrint>
    </main>
  );
}

export function ProposalPage({ onNavigate }) {
  const { t } = useI18n();

  return (
    <main className="doc-page imm-page imm-proposal">
      <PageSwitcher current="proposal" onNavigate={onNavigate} />

      <header className="imm-hero">
        <HeroLines large />
        <div className="imm-hero-copy">
          <span className="doc-kicker">{t("proposal.kicker")}</span>
          <h1>{t("proposal.title")}</h1>
          <p className="imm-lead">{t("proposal.lead")}</p>
          <div className="imm-actions">
            <PdfButton />
            <button
              type="button"
              className="doc-text-btn"
              onClick={() => onNavigate?.("how")}
            >
              <span>{t("proposal.linkHow")}</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <section className="imm-section imm-forwhom" aria-labelledby="proposal-forwhom-title">
        <Reveal className="imm-section-head">
          <span className="doc-kicker">{t("proposal.kicker")}</span>
          <h2 id="proposal-forwhom-title">{t("proposal.forWhom.title")}</h2>
          <p>{t("proposal.forWhom.body")}</p>
        </Reveal>
        <div className="imm-two">
          <Reveal className="imm-block-card" delay={40}>
            <h3>{t("proposal.problem.title")}</h3>
            <p>{t("proposal.problem.body")}</p>
          </Reveal>
          <Reveal className="imm-block-card imm-block-card--accent" delay={80}>
            <h3>{t("proposal.offer.title")}</h3>
            <p>{t("proposal.offer.body")}</p>
          </Reveal>
        </div>
      </section>

      <section className="imm-section imm-package" aria-labelledby="proposal-package-title">
        <Reveal className="imm-section-head imm-section-head--row">
          <div>
            <span className="doc-kicker">{t("proposal.packageKicker")}</span>
            <h2 id="proposal-package-title">{t("proposal.packageTitle")}</h2>
            <p>{t("proposal.packageLead")}</p>
          </div>
          <span className="imm-head-line" aria-hidden="true">
            <AgentLine agent="leak" size={148} decorative />
          </span>
        </Reveal>

        <ol className="imm-package-grid">
          {PACKAGE_ITEMS.map(({ id, Icon }, index) => (
            <Reveal as="li" key={id} className="imm-package-card" delay={Math.min(index * 40, 160)}>
              <span className="imm-package-top">
                <span className="imm-package-icon">
                  <Icon size={17} aria-hidden="true" />
                </span>
                <span className="imm-package-num" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
              </span>
              <h3>{t(`proposal.package.${id}.title`)}</h3>
              <p>{t(`proposal.package.${id}.body`)}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      <section className="imm-section imm-scope" aria-labelledby="proposal-scope-title">
        <div className="imm-two">
          <Reveal className="imm-scope-card imm-scope-card--in" delay={40}>
            <span className="imm-scope-icon" aria-hidden="true">
              <Check size={16} />
            </span>
            <h2 id="proposal-scope-title">{t("proposal.scope.title")}</h2>
            <p>{t("proposal.scope.body")}</p>
          </Reveal>
          <Reveal className="imm-scope-card imm-scope-card--out" delay={80}>
            <span className="imm-scope-icon" aria-hidden="true">
              <X size={16} />
            </span>
            <h2>{t("proposal.out.title")}</h2>
            <p>{t("proposal.out.body")}</p>
            <h3>{t("proposal.time.title")}</h3>
            <p>{t("proposal.time.body")}</p>
          </Reveal>
        </div>
      </section>

      <section className="imm-section imm-flow" aria-labelledby="proposal-flow-title">
        <Reveal className="imm-section-head">
          <span className="doc-kicker">{t("proposal.flowKicker")}</span>
          <h2 id="proposal-flow-title">{t("proposal.flowTitle")}</h2>
        </Reveal>
        <ol className="imm-flow-track">
          {FLOW_STEPS.map((id, index) => (
            <Reveal as="li" key={id} className="imm-flow-step" delay={Math.min(index * 40, 160)}>
              <span className="imm-flow-num" aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <strong>{t(`proposal.flow.${id}.title`)}</strong>
              <p>{t(`proposal.flow.${id}.body`)}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      <section className="imm-section imm-formats" aria-labelledby="proposal-formats-title">
        <Reveal className="imm-section-head">
          <span className="doc-kicker">{t("proposal.formatsKicker")}</span>
          <h2 id="proposal-formats-title">{t("proposal.formatsTitle")}</h2>
        </Reveal>
        <div className="imm-two">
          <Reveal className="imm-block-card" delay={40}>
            <h3>{t("proposal.formats.entry.title")}</h3>
            <p>{t("proposal.formats.entry.body")}</p>
          </Reveal>
          <Reveal className="imm-block-card" delay={80}>
            <h3>{t("proposal.formats.monthly.title")}</h3>
            <p>{t("proposal.formats.monthly.body")}</p>
          </Reveal>
        </div>
        <Reveal className="imm-callout" delay={40}>
          <p>{t("proposal.priceNote")}</p>
        </Reveal>
      </section>

      <section className="imm-section imm-invest" aria-labelledby="proposal-invest">
        <Reveal className="imm-block-card">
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
        </Reveal>

        <div className="imm-two">
          <Reveal className="imm-block-card" delay={40}>
            <h2 id="proposal-terms">{t("proposal.terms.title")}</h2>
            <ul className="doc-terms">
              <li>{t("proposal.terms.invoice")}</li>
              <li>{t("proposal.terms.validity")}</li>
              <li>{t("proposal.terms.confidential")}</li>
            </ul>
          </Reveal>
          <Reveal className="imm-block-card" delay={80}>
            <h2 id="proposal-accept">{t("proposal.accept.title")}</h2>
            <p>{t("proposal.accept.body")}</p>
          </Reveal>
        </div>
      </section>

      <section className="imm-section imm-why" aria-labelledby="proposal-why-title">
        <Reveal className="imm-section-head imm-section-head--row">
          <div>
            <span className="doc-kicker">{t("proposal.whyKicker")}</span>
            <h2 id="proposal-why-title">{t("proposal.whyTitle")}</h2>
          </div>
          <span className="imm-head-line" aria-hidden="true">
            <AgentLine agent="muza" state="waiting" size={148} decorative />
          </span>
        </Reveal>
        <div className="imm-why-grid">
          {WHY_ITEMS.map(({ id, Icon }, index) => (
            <Reveal key={id} className="imm-why-card" delay={Math.min(index * 40, 120)}>
              <span className="imm-package-icon">
                <Icon size={17} aria-hidden="true" />
              </span>
              <h3>{t(`proposal.why.${id}.title`)}</h3>
              <p>{t(`proposal.why.${id}.body`)}</p>
            </Reveal>
          ))}
        </div>
        <Reveal className="imm-proof-links" delay={60}>
          <button type="button" className="doc-text-btn" onClick={() => onNavigate?.("how")}>
            <span>{t("proposal.linkHow")}</span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
          <button type="button" className="doc-text-btn" onClick={() => onNavigate?.("projects")}>
            <span>{t("proposal.linkProjects")}</span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        </Reveal>
      </section>

      <Reveal as="aside" className="imm-cta" aria-labelledby="proposal-cta-title">
        <span className="doc-kicker">{t("proposal.kicker")}</span>
        <h2 id="proposal-cta-title">{t("proposal.ctaTitle")}</h2>
        <p>{t("proposal.ctaBody")}</p>
        <div className="imm-actions">
          <a className="imm-btn imm-btn--primary" href={MYAGENT_URL} target="_blank" rel="noreferrer">
            <Sparkles size={16} aria-hidden="true" />
            <span>{t("proposal.cta")}</span>
            <ArrowUpRight size={14} aria-hidden="true" />
          </a>
          <button
            type="button"
            className="imm-btn"
            onClick={() => onNavigate?.("contact")}
          >
            <MessageSquare size={15} aria-hidden="true" />
            <span>{t("proposal.ctaContact")}</span>
          </button>
          <SavePdfButton className="imm-btn" />
        </div>
      </Reveal>

      <DocPrint kicker={t("proposal.kicker")} title={t("proposal.title")}>
        <p>{t("proposal.lead")}</p>
        <section>
          <h2>{t("proposal.forWhom.title")}</h2>
          <p>{t("proposal.forWhom.body")}</p>
        </section>
        {PROPOSAL_BLOCKS.map((id) => (
          <section key={id}>
            <h2>{t(`proposal.${id}.title`)}</h2>
            <p>{t(`proposal.${id}.body`)}</p>
          </section>
        ))}
        <section>
          <h2>{t("proposal.packageTitle")}</h2>
          <ul>
            {PACKAGE_ITEMS.map(({ id }) => (
              <li key={id}>
                <strong>{t(`proposal.package.${id}.title`)}</strong>
                <span> {t(`proposal.package.${id}.body`)}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2>{t("proposal.flowTitle")}</h2>
          <ol>
            {FLOW_STEPS.map((id) => (
              <li key={id}>
                <strong>{t(`proposal.flow.${id}.title`)}</strong>
                <span> {t(`proposal.flow.${id}.body`)}</span>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h2>{t("proposal.formatsTitle")}</h2>
          <p>
            <strong>{t("proposal.formats.entry.title")}</strong> {t("proposal.formats.entry.body")}
          </p>
          <p>
            <strong>{t("proposal.formats.monthly.title")}</strong> {t("proposal.formats.monthly.body")}
          </p>
          <p>{t("proposal.priceNote")}</p>
        </section>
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
        <section>
          <h2>{t("proposal.whyTitle")}</h2>
          <ul>
            {WHY_ITEMS.map(({ id }) => (
              <li key={id}>
                <strong>{t(`proposal.why.${id}.title`)}</strong>
                <span> {t(`proposal.why.${id}.body`)}</span>
              </li>
            ))}
          </ul>
        </section>
        <p>
          <strong>{t("proposal.ctaTitle")}</strong> {t("proposal.ctaBody")} {MYAGENT_URL}
        </p>
      </DocPrint>
    </main>
  );
}

export function ContactPage({ onNavigate }) {
  const { t } = useI18n();

  return (
    <main className="doc-page">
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
    </main>
  );
}

export function PortfolioPages({ view, onNavigate }) {
  if (view === "how") return <HowPage onNavigate={onNavigate} />;
  if (view === "proposal") return <ProposalPage onNavigate={onNavigate} />;
  if (view === "contact") return <ContactPage onNavigate={onNavigate} />;
  return <AboutPage onNavigate={onNavigate} />;
}

export default PortfolioPages;
