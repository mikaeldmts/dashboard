import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Folder,
  MessageSquare,
  Play,
  PlaySquare,
  Radio,
  Sparkles,
  Terminal
} from "lucide-react";
import { fetchFeaturedVideo } from "../lib/streamingClient.js";
import { FALLBACK_PROFILE } from "../lib/constants.js";
import { useI18n } from "../lib/i18n.jsx";
import { LanguageSwitcher } from "./LanguageSwitcher.jsx";
import { StageBackdrop } from "./StageBackdrop.jsx";
import { AgentBilling, AgentCallDemo, AgentMarquee } from "./AgentShowcase.jsx";
import { MascotFigure, MascotPorter } from "./MascotCameo.jsx";
import { AgentLine } from "./AgentLine.jsx";
import { ContributionsCard } from "./ContributionsCard.jsx";
import { HamburgerMenu } from "./HamburgerMenu.jsx";
import { WelcomeHow } from "./HowIWork.jsx";

// Catálogo fixo dos projetos exibidos na seção "O que está no ar agora".
// Quais aparecem e em que ordem vem de /api/chat?action=welcome e é editado
// no painel admin (página Boas-vindas).
const PROJECT_CATALOG = [
  {
    id: "6point",
    name: "6Point",
    url: "https://6point.vercel.app",
    host: "6point.vercel.app",
    preview: true
  },
  {
    id: "ferreraz",
    name: "Toca do Coelho",
    url: "https://tocadocoelho.vercel.app",
    host: "tocadocoelho.vercel.app",
    preview: true
  },
  {
    id: "myagent",
    name: "Leak & Muza",
    url: "https://myagent-mikael.vercel.app/",
    host: "myagent-mikael.vercel.app",
    // O myagent bloqueia iframe (frame-ancestors 'none'): usa visual próprio.
    preview: false
  }
];

const MYAGENT_URL = "https://myagent-mikael.vercel.app/";

function resolveProjects(remote) {
  if (!Array.isArray(remote)) return null;
  const byId = new Map(PROJECT_CATALOG.map((project) => [project.id, project]));
  const resolved = [];
  for (const item of remote) {
    const id = typeof item === "string" ? item : item?.id;
    const base = byId.get(id);
    if (base && !resolved.some((project) => project.id === id)) resolved.push(base);
  }
  return resolved;
}

const GREETINGS = [
  { lang: "EN", word: "Welcome to the Observatory", note: "Real-time planetary intelligence" },
  { lang: "PT-BR", word: "Bem-vindo ao Observatório", note: "Monitoramento planetário & engenharia" },
  { lang: "FR", word: "Bienvenue à l'Observatoire", note: "Analyse mondiale en temps réel" },
  { lang: "ZH", word: "欢迎来到全球实时观测站", note: "实时地缘与科技态势感知" },
  { lang: "HE", word: "ברוכים הבאים למצפה העולמי", note: "ניתוח עולמי בזמן אמת" }
];

const PORTER_POOL = [
  { targetId: "welcome-agents", lineKey: "mascot.porterAgents", ctaKey: "welcome.dockAgents" },
  { targetId: "welcome-suite", lineKey: "mascot.porterSuite", ctaKey: "welcome.dockSuite" }
];

// Duas aparições por visita: sorteia fronteiras, agente e lado.
function pickPorters() {
  const pool = [...PORTER_POOL];
  for (let index = pool.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [pool[index], pool[swap]] = [pool[swap], pool[index]];
  }
  return pool.slice(0, 2).map((item) => ({
    ...item,
    key: item.targetId,
    agent: Math.random() < 0.5 ? "leak" : "muza",
    side: Math.random() < 0.5 ? "left" : "right"
  }));
}

// Avatar do GitHub com queda para iniciais quando a imagem não carrega.
function ProfileAvatar({ className, src, alt, login, size }) {
  const [failed, setFailed] = useState(false);
  if (failed || !src) {
    const initials = String(login || "mikael").replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase();
    return (
      <span
        className={`${className} avatar-fallback`}
        role="img"
        aria-label={alt}
        style={{ width: size, height: size }}
      >
        {initials}
      </span>
    );
  }
  return (
    <img
      className={className}
      src={src}
      alt={alt}
      loading="lazy"
      width={size}
      height={size}
      onError={() => setFailed(true)}
    />
  );
}

const TOOLS = {
  pt: [
    "React",
    "Node.js",
    "Python",
    "Power BI",
    "SQL",
    "SAP ERP",
    "Automação de processos",
    "Groq AI",
    "Firebase",
    "Vercel",
    "d3-geo",
    "REST APIs"
  ],
  en: [
    "React",
    "Node.js",
    "Python",
    "Power BI",
    "SQL",
    "SAP ERP",
    "Process Automation",
    "Groq AI",
    "Firebase",
    "Vercel",
    "d3-geo",
    "REST APIs"
  ]
};

const POSITIONING_LINE =
  "Business Operations & Data Analyst | Process Automation & Applied AI | Power BI, Python, SQL, SAP ERP";

const DOCK_SECTIONS = [
  { id: "welcome-top", key: "welcome.dockHome" },
  { id: "welcome-agents", key: "welcome.dockAgents" },
  { id: "welcome-suite", key: "welcome.dockSuite" },
  { id: "page-about", key: "welcome.dockAbout", view: "about" },
  { id: "page-how", key: "welcome.dockHow", view: "how" },
  { id: "page-proposal", key: "welcome.dockProposal", view: "proposal" },
  { id: "page-contact", key: "welcome.dockContact", view: "contact" }
];

function formatUtcClock(date) {
  return date.toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

export function WelcomePortal({ profile, onEnterGithub, onEnterProjects, onEnterStreaming, onNavigate }) {
  const { t, lang, setLang } = useI18n();
  const locale = lang === "en" ? "en-US" : "pt-BR";
  const ghProfile = profile?.avatar_url ? profile : FALLBACK_PROFILE;
  const [greetingIndex, setGreetingIndex] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const [featured, setFeatured] = useState(null);
  const [products, setProducts] = useState(PROJECT_CATALOG);
  const [isPlayingFeatured, setIsPlayingFeatured] = useState(false);
  const [activeSection, setActiveSection] = useState("welcome-top");
  const [scrollProgress, setScrollProgress] = useState(0);

  // Prévia do último vídeo publicado no My Streaming.
  useEffect(() => {
    const controller = new AbortController();
    fetchFeaturedVideo(controller.signal)
      .then((post) => {
        if (post) setFeatured(post);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  // Projetos visíveis na seção "O que está no ar agora" (definidos no admin).
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/chat?action=welcome", {
      signal: controller.signal,
      cache: "no-store",
      headers: { Accept: "application/json" }
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        const resolved = resolveProjects(data?.projects);
        if (resolved) setProducts(resolved);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const saasUrl =
    PROJECT_CATALOG.find((product) => product.id === "6point")?.url || PROJECT_CATALOG[0].url;

  useEffect(() => {
    const clockTimer = window.setInterval(() => setNow(new Date()), 1000);
    const greetTimer = window.setInterval(() => {
      setGreetingIndex((prev) => (prev + 1) % GREETINGS.length);
    }, 3400);
    return () => {
      window.clearInterval(clockTimer);
      window.clearInterval(greetTimer);
    };
  }, []);

  // Seção ativa para o menu flutuante da jornada.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActiveSection(entry.target.id);
        });
      },
      { rootMargin: "-40% 0px -50% 0px", threshold: 0 }
    );
    DOCK_SECTIONS.forEach(({ id, view }) => {
      if (view) return;
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  // Barra de progresso da leitura no trilho superior.
  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      setScrollProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
      if (max > 0 && window.scrollY >= max - 120) setActiveSection("welcome-suite");
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const activeGreeting = GREETINGS[greetingIndex];

  function selectGreeting(index) {
    setGreetingIndex(index);
    const code = GREETINGS[index]?.lang;
    if (code === "PT-BR") setLang("pt");
    else if (code === "EN") setLang("en");
  }

  const [porters] = useState(pickPorters);

  function goToSection(id) {
    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({ block: "start" });
  }

  function goToDock(item) {
    if (item.view) {
      onNavigate?.(item.view);
      return;
    }
    goToSection(item.id);
  }

  function renderPorter(targetId) {
    const porter = porters.find((item) => item.targetId === targetId);
    if (!porter) return null;
    return (
      <MascotPorter
        key={porter.key}
        agent={porter.agent}
        side={porter.side}
        line={t(porter.lineKey)}
        ctaLabel={t(porter.ctaKey)}
        tag={t(porter.agent === "leak" ? "mascot.leakTag" : "mascot.muzaTag")}
        onFollow={() => goToSection(targetId)}
      />
    );
  }

  return (
    <section className="welcome-stage" aria-label={t("welcome.ariaLabel")}>
      <div className="welcome-shell welcome-shell--journey">
        <header className="welcome-rail">
          <div className="welcome-rail-brand">
            {typeof onNavigate === "function" && (
              <HamburgerMenu activeView="welcome" onSelectView={onNavigate} />
            )}
            <span className="welcome-rail-code">{t("welcome.railCode")}</span>
            <span className="welcome-rail-sep" aria-hidden="true">
              /
            </span>
            <span className="welcome-rail-sub">{t("welcome.railSub")}</span>
          </div>
          <div className="welcome-rail-end">
            <div className="welcome-rail-step">
              <Sparkles size={12} aria-hidden="true" />
              <span>{t("welcome.railNow")}</span>
            </div>
            <LanguageSwitcher />
            <div className="welcome-rail-clock" aria-live="off">
              <Radio size={13} aria-hidden="true" />
              <span>{formatUtcClock(now)}</span>
            </div>
          </div>
          <span
            className="welcome-rail-progress"
            style={{ transform: `scaleX(${scrollProgress})` }}
            aria-hidden="true"
          />
        </header>

        <section id="welcome-top" className="welcome-hero" aria-label={t("welcome.ariaLabel")}>
          <StageBackdrop />

          <div className="welcome-profile">
            <a
              id="welcome-github-profile"
              className="welcome-profile-identity"
              href={ghProfile.html_url || "https://github.com/mikaeldmts"}
              target="_blank"
              rel="noreferrer"
              aria-label={t("welcome.profileAria", { login: ghProfile.login })}
            >
              <ProfileAvatar
                className="welcome-profile-avatar"
                src={ghProfile.avatar_url}
                alt={t("welcome.avatarAlt", { login: ghProfile.login })}
                login={ghProfile.login}
                size={88}
              />
              <span className="welcome-profile-user">{ghProfile.login}</span>
            </a>
            <a
              id="welcome-saas-link"
              className="welcome-profile-saas"
              href={saasUrl}
              target="_blank"
              rel="noreferrer"
            >
              {t("welcome.visitSaas")}
              <ArrowUpRight size={12} aria-hidden="true" />
            </a>
            <a
              className="welcome-profile-photo"
              href={ghProfile.html_url || "https://github.com/mikaeldmts"}
              target="_blank"
              rel="noreferrer"
              aria-label={t("welcome.profileAria", { login: ghProfile.login })}
            >
              <ProfileAvatar
                className="welcome-profile-avatar"
                src={ghProfile.avatar_url}
                alt=""
                login={ghProfile.login}
                size={56}
              />
            </a>
          </div>

          <div className="welcome-main">
            <motion.div
              className="welcome-copy"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="welcome-polyglot-bar" role="tablist" aria-label={t("welcome.greetingsAria")}>
                {GREETINGS.map((item, idx) => (
                  <button
                    key={item.lang}
                    type="button"
                    role="tab"
                    aria-selected={idx === greetingIndex}
                    className={`welcome-lang-tab ${idx === greetingIndex ? "active" : ""}`}
                    onClick={() => selectGreeting(idx)}
                  >
                    {item.lang}
                  </button>
                ))}
              </div>

              <div className="welcome-salutation-slot">
                <AnimatePresence mode="wait">
                  <motion.p
                    key={activeGreeting.lang}
                    className="welcome-salutation"
                    dir={activeGreeting.lang === "HE" ? "rtl" : "ltr"}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.24 }}
                  >
                    <span>{activeGreeting.word}</span>
                    <small>{activeGreeting.note}</small>
                  </motion.p>
                </AnimatePresence>
              </div>

              <span className="welcome-kicker">{t("intro.kicker")}</span>

              <h1 className="welcome-headline">{t("welcome.headline")}</h1>

              <span className="welcome-user-handle">datazeromi</span>

              <div className="welcome-identity">
                <ProfileAvatar
                  className="welcome-identity-avatar"
                  src={ghProfile.avatar_url}
                  alt={t("intro.avatarAlt", { login: ghProfile.login })}
                  login={ghProfile.login}
                  size={40}
                />
                <span className="welcome-identity-name">Mikael F. de Matos · @{ghProfile.login}</span>
              </div>

              <p className="welcome-role-line">{POSITIONING_LINE}</p>
              <p className="welcome-motto-line">{t("welcome.archLine")}</p>
              <p className="welcome-lead">{t("welcome.summary")}</p>

              <WelcomeHow onNavigate={onNavigate} />

              <div className="welcome-cta-row">
                <motion.button
                  id="enter-dashboard-btn"
                  type="button"
                  className="welcome-primary-btn"
                  onClick={onEnterGithub}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <Terminal size={18} aria-hidden="true" />
                  <span>{t("welcome.enterDashboard")}</span>
                  <ArrowRight size={17} className="welcome-btn-arrow" aria-hidden="true" />
                </motion.button>

                <button
                  id="enter-projects-btn"
                  type="button"
                  className="welcome-secondary-btn"
                  onClick={onEnterProjects}
                >
                  <Folder size={14} aria-hidden="true" />
                  <span>My Projects</span>
                </button>

                <button
                  id="enter-streaming-btn"
                  type="button"
                  className="welcome-secondary-btn"
                  onClick={onEnterStreaming}
                >
                  <PlaySquare size={14} aria-hidden="true" />
                  <span>My Streaming</span>
                </button>
              </div>

              <AgentBilling />
            </motion.div>
          </div>
        </section>

        <ContributionsCard variant="band" />

        <AgentMarquee />

        {renderPorter("welcome-agents")}

        <section
          id="welcome-agents"
          className="intro-section welcome-section welcome-agents"
          aria-labelledby="welcome-agents-title"
        >
          <div className="intro-section-head">
            <span className="intro-kicker">{t("welcome.agentsKicker")}</span>
            <h2 id="welcome-agents-title">{t("welcome.agentsTitle")}</h2>
            <p>{t("welcome.agentsLead")}</p>
          </div>

          <div className="welcome-agents-grid">
            <motion.article
              className="welcome-agent-card welcome-agent-card--leak"
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="welcome-agent-head">
                <span className="welcome-agent-avatar welcome-agent-avatar--mascot is-leak" aria-hidden="true">
                  <MascotFigure agent="leak" size={40} state="idle" />
                </span>
                <div>
                  <div className="welcome-agent-title-row">
                    <h3>Leak</h3>
                    <span className="welcome-agent-tag is-leak">{t("mascot.leakTag")}</span>
                  </div>
                  <span className="welcome-agent-role">{t("welcome.agentsLeakRole")}</span>
                </div>
              </div>
              <p className="welcome-agent-text">{t("welcome.agentsLeakText")}</p>
              <ul className="welcome-agent-tags">
                <li>{t("welcome.agentsLeakTag1")}</li>
                <li>{t("welcome.agentsLeakTag2")}</li>
                <li>{t("welcome.agentsLeakTag3")}</li>
              </ul>
            </motion.article>

            <motion.article
              className="welcome-agent-card welcome-agent-card--muza"
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.35, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="welcome-agent-head">
                <span className="welcome-agent-avatar welcome-agent-avatar--mascot is-muza" aria-hidden="true">
                  <MascotFigure agent="muza" size={40} state="waiting" />
                </span>
                <div>
                  <div className="welcome-agent-title-row">
                    <h3>Muza</h3>
                    <span className="welcome-agent-tag is-muza">{t("mascot.muzaTag")}</span>
                  </div>
                  <span className="welcome-agent-role">{t("welcome.agentsMuzaRole")}</span>
                </div>
              </div>
              <p className="welcome-agent-text">{t("welcome.agentsMuzaText")}</p>
              <ul className="welcome-agent-tags">
                <li>{t("welcome.agentsMuzaTag1")}</li>
                <li>{t("welcome.agentsMuzaTag2")}</li>
                <li>{t("welcome.agentsMuzaTag3")}</li>
              </ul>
            </motion.article>
          </div>

          <AgentCallDemo />

          <p className="welcome-agents-flow">{t("welcome.agentsFlow")}</p>

          <div className="welcome-agents-actions">
            <button type="button" className="welcome-primary-btn" onClick={onEnterGithub}>
              <MessageSquare size={17} aria-hidden="true" />
              <span>{t("welcome.agentsCtaLeak")}</span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
            <a
              className="welcome-secondary-btn"
              href={MYAGENT_URL}
              target="_blank"
              rel="noreferrer"
            >
              <Sparkles size={15} aria-hidden="true" />
              <span>{t("welcome.agentsCtaMyagent")}</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
        </section>

        {renderPorter("welcome-suite")}

        <section
          id="welcome-suite"
          className="intro-section welcome-section welcome-suite"
          aria-labelledby="welcome-suite-title"
        >
          <div className="intro-section-head">
            <span className="intro-kicker">{t("welcome.deckKicker")}</span>
            <h2 id="welcome-suite-title">{t("welcome.deckTitle")}</h2>
            <p>{t("welcome.deckLead")}</p>
          </div>

          <div className="welcome-deck">
            {featured && (
              <div className="welcome-featured">
                <div className="welcome-card-top">
                  <span className="welcome-card-badge">{t("welcome.featuredHead")}</span>
                  <span className="welcome-card-source">
                    {featured.category?.name || "My Streaming"}
                  </span>
                </div>

                <div className="welcome-featured-media">
                  {isPlayingFeatured && featured.embedUrl ? (
                    <iframe
                      src={featured.embedUrl}
                      title={featured.title}
                      loading="lazy"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                      allowFullScreen
                    />
                  ) : isPlayingFeatured && featured.mediaUrl ? (
                    <video
                      controls
                      preload="metadata"
                      playsInline
                      autoPlay
                      poster={featured.coverUrl || undefined}
                    >
                      <source src={featured.mediaUrl} />
                      {t("welcome.videoUnsupported")}
                    </video>
                  ) : (
                    <button
                      type="button"
                      className="welcome-featured-play"
                      onClick={() => setIsPlayingFeatured(true)}
                      aria-label={t("welcome.playAria", { title: featured.title })}
                    >
                      {featured.coverUrl ? (
                        <img src={featured.coverUrl} alt="" loading="lazy" />
                      ) : null}
                      <span>
                        <Play size={20} fill="currentColor" aria-hidden="true" />
                      </span>
                    </button>
                  )}
                </div>

                <div className="welcome-card-body">
                  <span className="welcome-featured-title">{featured.title}</span>
                  <span className="welcome-featured-meta">
                    {featured.provider === "upload" ? "Upload" : featured.provider || t("welcome.video")}
                    {featured.publishedAt
                      ? ` · ${new Date(featured.publishedAt).toLocaleDateString(locale)}`
                      : ""}
                  </span>
                </div>

                <button
                  type="button"
                  className="welcome-featured-link"
                  onClick={onEnterStreaming}
                >
                  {t("welcome.exploreStreaming")}
                  <ArrowRight size={13} aria-hidden="true" />
                </button>
              </div>
            )}

            {products.length > 0 && (
              <div className="welcome-saas-grid" data-count={products.length}>
                {products.map((product) => (
                  <article
                    key={product.id}
                    className={`welcome-saas-preview welcome-saas-preview--${product.id}`}
                  >
                    <div className="welcome-saas-chrome">
                      <span className="welcome-saas-dots" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                      </span>
                      <a className="welcome-saas-host" href={product.url} target="_blank" rel="noreferrer">
                        {product.host}
                        <ArrowUpRight size={11} aria-hidden="true" />
                      </a>
                    </div>

                    <div className="welcome-saas-frame">
                      {product.preview ? (
                        <>
                          <iframe
                            src={product.url}
                            title={t(`welcome.saas.${product.id}.frameTitle`)}
                            loading="lazy"
                            tabIndex={-1}
                            referrerPolicy="strict-origin-when-cross-origin"
                          />
                          <a
                            className="welcome-saas-open"
                            href={product.url}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={t("welcome.previewOpenAria", { name: product.name })}
                          >
                            <ArrowUpRight size={13} aria-hidden="true" />
                            <span>{t("welcome.previewOpenTab")}</span>
                          </a>
                        </>
                      ) : (
                        <a
                          className="welcome-saas-showcase"
                          href={product.url}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={t("welcome.previewOpenAria", { name: product.name })}
                        >
                          <span className="welcome-saas-showcase-glow" aria-hidden="true" />
                          <span className="welcome-saas-showcase-agents">
                            <span className="welcome-saas-agent is-leak">
                              <AgentLine agent="leak" size={22} decorative />
                              Leak
                            </span>
                            <span className="welcome-saas-agent is-muza">
                              <AgentLine agent="muza" state="waiting" size={22} decorative />
                              Muza
                            </span>
                          </span>
                          <span className="welcome-saas-showcase-name">{product.name}</span>
                          <span className="welcome-saas-showcase-cta">
                            {t("welcome.previewOpen")}
                            <ArrowUpRight size={13} aria-hidden="true" />
                          </span>
                        </a>
                      )}
                    </div>

                    <div className="welcome-saas-foot">
                      <div className="welcome-card-body">
                        <span className="welcome-featured-title">
                          {t(`welcome.saas.${product.id}.title`)}
                        </span>
                        <span className="welcome-featured-meta">{t("welcome.previewLive")}</span>
                      </div>
                      <a
                        className="welcome-saas-arrow"
                        href={product.url}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={t("welcome.previewOpenAria", { name: product.name })}
                      >
                        <ArrowUpRight size={15} aria-hidden="true" />
                      </a>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="welcome-tools-block">
            <span className="intro-kicker">{t("welcome.toolsLabel")}</span>
            <div className="welcome-tools-stack">
              {(TOOLS[lang] || TOOLS.pt).map((tool) => (
                <span key={tool}>{tool}</span>
              ))}
            </div>
          </div>
        </section>
      </div>

      <AgentMarquee reverse />

      <nav className="welcome-dock" aria-label={t("welcome.dockAria")}>
        {DOCK_SECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`welcome-dock-btn ${!item.view && activeSection === item.id ? "active" : ""}`}
            onClick={() => goToDock(item)}
            aria-current={!item.view && activeSection === item.id ? "true" : undefined}
          >
            {t(item.key)}
          </button>
        ))}
      </nav>
    </section>
  );
}

export default WelcomePortal;
