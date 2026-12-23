import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Compass,
  Cpu,
  Folder,
  Globe2,
  MessageSquare,
  Play,
  PlaySquare,
  Radio,
  ShieldAlert,
  Sparkles,
  Terminal
} from "lucide-react";
import { fetchFeaturedVideo } from "../lib/streamingClient.js";
import { FALLBACK_PROFILE } from "../lib/constants.js";
import { useI18n } from "../lib/i18n.jsx";
import { LanguageSwitcher } from "./LanguageSwitcher.jsx";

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
    name: "Ferreraz",
    url: "https://ferreraz.vercel.app",
    host: "ferreraz.vercel.app",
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
  { lang: "PT-BR", word: "Bem-vindo ao Observatório", note: "Monitoramento planetário & engenharia" },
  { lang: "EN", word: "Welcome to the Observatory", note: "Real-time planetary intelligence" },
  { lang: "FR", word: "Bienvenue à l'Observatoire", note: "Analyse mondiale en temps réel" },
  { lang: "ZH", word: "欢迎来到全球实时观测站", note: "实时地缘与科技态势感知" },
  { lang: "HE", word: "ברוכים הבאים למצפה העולמי", note: "ניתוח עולמי בזמן אמת" }
];

const ABOUT_CARDS = [
  { id: "about1", Icon: Cpu },
  { id: "about2", Icon: Globe2 },
  { id: "about3", Icon: Sparkles }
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

const TOOLS = ["React", "Node.js", "Python", "Groq AI", "Firebase", "Vercel", "d3-geo", "REST APIs"];

const DOCK_SECTIONS = [
  { id: "welcome-top", key: "welcome.dockHome" },
  { id: "intro-o-que-e", key: "welcome.dockAbout" },
  { id: "welcome-agents", key: "welcome.dockAgents" },
  { id: "welcome-suite", key: "welcome.dockSuite" },
  { id: "intro-como-usar", key: "welcome.dockGuide" },
  { id: "intro-dicas", key: "welcome.dockTips" }
];

function formatUtcClock(date) {
  return date.toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

export function WelcomePortal({ profile, onEnterGithub, onEnterProjects, onEnterStreaming }) {
  const { t, lang } = useI18n();
  const locale = lang === "en" ? "en-US" : "pt-BR";
  const ghProfile = profile?.avatar_url ? profile : FALLBACK_PROFILE;
  const canvasRef = useRef(null);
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

  const saasUrl = products[0]?.url || PROJECT_CATALOG[0].url;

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
    DOCK_SECTIONS.forEach(({ id }) => {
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
      if (max > 0 && window.scrollY >= max - 120) setActiveSection("intro-dicas");
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  // Interactive planetary horizon limb & orbital telemetry arcs on Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    let rafId = 0;
    let pointerX = 0.5;
    let pointerY = 0.5;

    const handlePointerMove = (e) => {
      pointerX = e.clientX / Math.max(1, window.innerWidth);
      pointerY = e.clientY / Math.max(1, window.innerHeight);
    };
    window.addEventListener("pointermove", handlePointerMove, { passive: true });

    const render = (time) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth || window.innerWidth;
      const height = canvas.clientHeight || window.innerHeight;
      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const t = time * 0.00035;
      const cx = width * (width > 900 ? 0.78 : 0.5) + (pointerX - 0.5) * 28;
      const cy = height * (width > 900 ? 0.56 : 0.88) + (pointerY - 0.5) * 22;
      const radius = Math.min(width, height) * (width > 900 ? 0.54 : 0.62);

      // Atmospheric outer aura
      const halo = ctx.createRadialGradient(cx, cy, radius * 0.78, cx, cy, radius * 1.28);
      halo.addColorStop(0, "rgba(240, 240, 240, 0.14)");
      halo.addColorStop(0.5, "rgba(240, 240, 240, 0.05)");
      halo.addColorStop(1, "rgba(10, 10, 10, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.28, 0, Math.PI * 2);
      ctx.fill();

      // Planetary sphere body
      const sphereGrad = ctx.createRadialGradient(
        cx - radius * 0.32,
        cy - radius * 0.34,
        radius * 0.08,
        cx,
        cy,
        radius
      );
      sphereGrad.addColorStop(0, "rgba(41, 41, 41, 0.92)");
      sphereGrad.addColorStop(0.55, "rgba(20, 20, 20, 0.96)");
      sphereGrad.addColorStop(1, "rgba(8, 8, 8, 0.99)");
      ctx.fillStyle = sphereGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      // Clipped meridian & latitude rings inside planetary sphere
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();

      ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
      ctx.lineWidth = 1;

      for (let i = -4; i <= 4; i += 1) {
        const latOffset = (i / 5) * radius;
        const latRadiusX = Math.sqrt(Math.max(0, radius * radius - latOffset * latOffset));
        ctx.beginPath();
        ctx.ellipse(cx, cy + latOffset, latRadiusX, latRadiusX * 0.2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (let i = 0; i < 8; i += 1) {
        const phase = (t + (i * Math.PI) / 8) % Math.PI;
        const rx = Math.abs(Math.cos(phase)) * radius;
        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.max(2, rx), radius, -0.18, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Telemetry pulse nodes on planetary surface
      const beacons = [
        { a: 0.9, b: -0.25, color: "#d4d4d4" },
        { a: 1.45, b: 0.12, color: "#34d399" },
        { a: 2.05, b: -0.35, color: "#fbbf24" },
        { a: 2.6, b: 0.28, color: "#f87171" },
        { a: 0.35, b: 0.32, color: "#f0f0f0" }
      ];

      beacons.forEach((b, idx) => {
        const angle = b.a + t * 0.9;
        const vis = Math.sin(angle);
        if (vis <= 0.05) return;
        const bx = cx + Math.cos(angle) * radius * 0.72 * Math.cos(b.b);
        const by = cy + Math.sin(b.b) * radius * 0.75;
        const pulse = ((time * 0.002 + idx * 0.37) % 1);

        ctx.strokeStyle = b.color;
        ctx.globalAlpha = (1 - pulse) * 0.65 * vis;
        ctx.beginPath();
        ctx.arc(bx, by, 4 + pulse * 18, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = b.color;
        ctx.globalAlpha = 0.9 * vis;
        ctx.beginPath();
        ctx.arc(bx, by, 3, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      ctx.restore();

      // Crisp horizon rim arc
      ctx.strokeStyle = "rgba(240, 240, 240, 0.34)";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();

      // Outer orbital telemetry track
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.32);
      ctx.strokeStyle = "rgba(240, 240, 240, 0.16)";
      ctx.setLineDash([5, 9]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 1.18, radius * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Orbiting satellite marker
      const satAngle = time * 0.00065;
      const sx = Math.cos(satAngle) * radius * 1.18;
      const sy = Math.sin(satAngle) * radius * 0.42;
      ctx.setLineDash([]);
      ctx.fillStyle = "#f2f2f2";
      ctx.beginPath();
      ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", handlePointerMove);
    };
  }, []);

  const activeGreeting = GREETINGS[greetingIndex];

  function goToSection(id) {
    const target = document.getElementById(id);
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <section className="welcome-stage" aria-label={t("welcome.ariaLabel")}>
      <div className="welcome-shell welcome-shell--journey">
        <header className="welcome-rail">
          <div className="welcome-rail-brand">
            <span className="welcome-rail-code">{t("welcome.railCode")}</span>
            <span className="welcome-rail-sep" aria-hidden="true">
              /
            </span>
            <span className="welcome-rail-sub">{t("intro.railSub")}</span>
          </div>
          <div className="welcome-rail-end">
            <div className="welcome-rail-step">
              <Sparkles size={12} aria-hidden="true" />
              <span>{t("intro.railStep")}</span>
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
          <canvas ref={canvasRef} className="welcome-horizon-canvas" aria-hidden="true" />

          <div className="welcome-profile">
            <a
              id="welcome-github-profile"
              className="welcome-profile-identity"
              href={ghProfile.html_url || "https://github.com/mikaeldmts"}
              target="_blank"
              rel="noreferrer"
              aria-label={t("welcome.profileAria", { login: ghProfile.login })}
            >
              <img
                className="welcome-profile-avatar"
                src={ghProfile.avatar_url}
                alt={t("welcome.avatarAlt", { login: ghProfile.login })}
                loading="lazy"
                width="56"
                height="56"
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
                    onClick={() => setGreetingIndex(idx)}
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
                <img
                  className="welcome-identity-avatar"
                  src={ghProfile.avatar_url}
                  alt={t("intro.avatarAlt", { login: ghProfile.login })}
                  loading="lazy"
                  width="40"
                  height="40"
                />
                <span className="welcome-identity-name">Mikael F. de Matos · @{ghProfile.login}</span>
              </div>

              <h2 className="welcome-subhead">{t("intro.title")}</h2>
              <p className="welcome-lead">
                {t("intro.lead1a")}
                <strong>Mikael F. de Matos</strong>
                {t("intro.lead1b")}
                <strong>datazeromi</strong>
                {t("intro.lead1c")}
              </p>
              <p className="welcome-lead welcome-lead-secondary">{t("intro.lead2")}</p>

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

              <div className="welcome-hero-actions">
                <a
                  className="intro-toc-link"
                  href="#intro-o-que-e"
                  onClick={(event) => {
                    event.preventDefault();
                    goToSection("intro-o-que-e");
                  }}
                >
                  <span>{t("intro.tocCta")}</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </a>
              </div>

              <nav className="intro-toc welcome-toc" aria-label={t("intro.tocLabel")}>
                <a
                  href="#intro-o-que-e"
                  onClick={(event) => {
                    event.preventDefault();
                    goToSection("intro-o-que-e");
                  }}
                >
                  {t("intro.tocWhat")}
                </a>
                <a
                  href="#welcome-agents"
                  onClick={(event) => {
                    event.preventDefault();
                    goToSection("welcome-agents");
                  }}
                >
                  {t("welcome.tocAgents")}
                </a>
                <a
                  href="#welcome-suite"
                  onClick={(event) => {
                    event.preventDefault();
                    goToSection("welcome-suite");
                  }}
                >
                  {t("welcome.tocSuite")}
                </a>
                <a
                  href="#intro-como-usar"
                  onClick={(event) => {
                    event.preventDefault();
                    goToSection("intro-como-usar");
                  }}
                >
                  {t("intro.tocHow")}
                </a>
                <a
                  href="#intro-dicas"
                  onClick={(event) => {
                    event.preventDefault();
                    goToSection("intro-dicas");
                  }}
                >
                  {t("intro.tocTips")}
                </a>
              </nav>
            </motion.div>

            <motion.aside
              className="welcome-spec-panel"
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              aria-label={t("welcome.specAria")}
            >
              <div className="welcome-spec-header">
                <span>{t("welcome.specKicker")}</span>
                <strong>{t("welcome.specTitle")}</strong>
              </div>

              <div className="welcome-spec-list">
                <div className="welcome-spec-item">
                  <div className="welcome-spec-icon">
                    <Compass size={17} aria-hidden="true" />
                  </div>
                  <div>
                    <h2>Realtime World Analysis</h2>
                    <p>{t("welcome.spec1.text")}</p>
                  </div>
                </div>

                <div className="welcome-spec-item welcome-spec-item--agents">
                  <div className="welcome-spec-icon">
                    <Cpu size={17} aria-hidden="true" />
                  </div>
                  <div>
                    <div className="welcome-spec-title-row">
                      <h2>Leak &amp; Muza</h2>
                      <span className="welcome-agent-mini is-leak">Leak</span>
                      <span className="welcome-agent-mini is-muza">Muza</span>
                    </div>
                    <p>{t("welcome.spec2.text")}</p>
                  </div>
                </div>

                <div className="welcome-spec-item">
                  <div className="welcome-spec-icon">
                    <ShieldAlert size={17} aria-hidden="true" />
                  </div>
                  <div>
                    <h2>{t("welcome.spec3.title")}</h2>
                    <p>{t("welcome.spec3.text")}</p>
                  </div>
                </div>
              </div>
            </motion.aside>
          </div>
        </section>

        <section
          id="intro-o-que-e"
          className="intro-section welcome-section"
          aria-labelledby="intro-o-que-e-title"
        >
          <div className="intro-section-head">
            <span className="intro-kicker">{t("intro.sec1Kicker")}</span>
            <h2 id="intro-o-que-e-title">{t("intro.sec1Title")}</h2>
            <p>{t("intro.sec1Lead")}</p>
          </div>

          <div className="intro-about-grid">
            {ABOUT_CARDS.map(({ id, Icon }) => (
              <article key={id} className="intro-about-card">
                <span className="intro-about-icon">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <h3>{t(`intro.${id}.title`)}</h3>
                <p>{t(`intro.${id}.text`)}</p>
              </article>
            ))}
          </div>
        </section>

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
                <span className="welcome-agent-avatar" aria-hidden="true">
                  <Bot size={20} />
                </span>
                <div>
                  <h3>Leak</h3>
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
                <span className="welcome-agent-avatar" aria-hidden="true">
                  <Sparkles size={20} />
                </span>
                <div>
                  <h3>Muza</h3>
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
                            <span className="welcome-saas-agent is-leak">Leak</span>
                            <span className="welcome-saas-agent is-muza">Muza</span>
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
              {TOOLS.map((tool) => (
                <span key={tool}>{tool}</span>
              ))}
            </div>
          </div>
        </section>

        <section
          id="intro-como-usar"
          className="intro-section welcome-section"
          aria-labelledby="intro-como-usar-title"
        >
          <div className="intro-section-head">
            <span className="intro-kicker">{t("intro.sec2Kicker")}</span>
            <h2 id="intro-como-usar-title">{t("intro.sec2Title")}</h2>
            <p>{t("intro.sec2Lead")}</p>
          </div>

          <ol className="intro-steps">
            {GUIDE_STEPS.map(({ id, key, Icon, tipCount }) => (
              <motion.li
                key={id}
                className="intro-step"
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              >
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
              </motion.li>
            ))}
          </ol>
        </section>

        <section
          id="intro-dicas"
          className="intro-section welcome-section"
          aria-labelledby="intro-dicas-title"
        >
          <div className="intro-section-head">
            <span className="intro-kicker">{t("intro.sec3Kicker")}</span>
            <h2 id="intro-dicas-title">{t("intro.sec3Title")}</h2>
          </div>
          <ul className="intro-tips-list">
            {QUICK_TIP_KEYS.map((tipKey) => (
              <li key={tipKey}>{t(tipKey)}</li>
            ))}
          </ul>
        </section>

        <section
          className="intro-cta-panel welcome-section welcome-final-cta"
          aria-label={t("intro.ctaAria")}
        >
          <div className="intro-cta-copy">
            <span className="intro-kicker">{t("intro.ctaKicker")}</span>
            <h2>{t("intro.ctaTitle")}</h2>
            <p>{t("intro.ctaBody")}</p>
          </div>
          <div className="welcome-final-actions">
            <button type="button" className="intro-cta-btn" onClick={onEnterGithub}>
              <Sparkles size={17} aria-hidden="true" />
              <span>{t("intro.ctaBtn")}</span>
              <ArrowRight size={16} className="intro-cta-arrow" aria-hidden="true" />
            </button>
            <button type="button" className="welcome-secondary-btn" onClick={onEnterProjects}>
              <Folder size={14} aria-hidden="true" />
              <span>My Projects</span>
            </button>
            <button type="button" className="welcome-secondary-btn" onClick={onEnterStreaming}>
              <PlaySquare size={14} aria-hidden="true" />
              <span>My Streaming</span>
            </button>
          </div>
        </section>
      </div>

      <nav className="welcome-dock" aria-label={t("welcome.dockAria")}>
        {DOCK_SECTIONS.map(({ id, key }) => (
          <button
            key={id}
            type="button"
            className={`welcome-dock-btn ${activeSection === id ? "active" : ""}`}
            onClick={() => goToSection(id)}
            aria-current={activeSection === id ? "true" : undefined}
          >
            {t(key)}
          </button>
        ))}
      </nav>
    </section>
  );
}

export default WelcomePortal;
