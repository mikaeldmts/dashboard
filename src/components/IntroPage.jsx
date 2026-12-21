import { motion } from "framer-motion";
import {
  ArrowRight,
  Compass,
  Cpu,
  Folder,
  Globe2,
  MessageSquare,
  PlaySquare,
  Radio,
  Sparkles,
  Terminal
} from "lucide-react";
import { FALLBACK_PROFILE } from "../lib/constants.js";
import { useI18n } from "../lib/i18n.jsx";
import { LanguageSwitcher } from "./LanguageSwitcher.jsx";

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

export function IntroPage({ profile, onContinue }) {
  const { t } = useI18n();
  const ghProfile = profile?.avatar_url ? profile : FALLBACK_PROFILE;

  function handleContinue() {
    if (typeof onContinue === "function") onContinue();
  }

  return (
    <section className="intro-stage" aria-label={t("intro.ariaLabel")}>
      <div className="intro-shell">
        <header className="intro-rail">
          <div className="intro-rail-brand">
            <span className="intro-rail-code">{t("intro.railCode")}</span>
            <span className="intro-rail-sep" aria-hidden="true">
              /
            </span>
            <span className="intro-rail-sub">{t("intro.railSub")}</span>
          </div>
          <div className="intro-rail-end">
            <LanguageSwitcher />
            <div className="intro-rail-step">
              <Radio size={12} aria-hidden="true" />
              <span>{t("intro.railStep")}</span>
            </div>
          </div>
        </header>

        <motion.div
          className="intro-hero"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="intro-identity">
            <img
              className="intro-avatar"
              src={ghProfile.avatar_url}
              alt={t("intro.avatarAlt", { login: ghProfile.login })}
              width="44"
              height="44"
              loading="lazy"
            />
            <div className="intro-identity-text">
              <span className="intro-kicker">{t("intro.kicker")}</span>
              <span className="intro-identity-name">Mikael F. de Matos · @{ghProfile.login}</span>
            </div>
          </div>

          <h1 className="intro-title">{t("intro.title")}</h1>
          <p className="intro-lead">
            {t("intro.lead1a")}
            <strong>Mikael F. de Matos</strong>
            {t("intro.lead1b")}
            <strong>datazeromi</strong>
            {t("intro.lead1c")}
          </p>
          <p className="intro-lead intro-lead-secondary">{t("intro.lead2")}</p>

          <div className="intro-hero-actions">
            <button type="button" className="intro-toc-link" onClick={handleContinue}>
              <span>{t("intro.tocCta")}</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>

          <nav className="intro-toc" aria-label={t("intro.tocLabel")}>
            <a href="#intro-o-que-e">{t("intro.tocWhat")}</a>
            <a href="#intro-como-usar">{t("intro.tocHow")}</a>
            <a href="#intro-dicas">{t("intro.tocTips")}</a>
          </nav>
        </motion.div>

        <section id="intro-o-que-e" className="intro-section" aria-labelledby="intro-o-que-e-title">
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
          id="intro-como-usar"
          className="intro-section"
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

        <section id="intro-dicas" className="intro-section" aria-labelledby="intro-dicas-title">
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

        <section className="intro-cta-panel" aria-label={t("intro.ctaAria")}>
          <div className="intro-cta-copy">
            <span className="intro-kicker">{t("intro.ctaKicker")}</span>
            <h2>{t("intro.ctaTitle")}</h2>
            <p>{t("intro.ctaBody")}</p>
          </div>
          <button type="button" className="intro-cta-btn" onClick={handleContinue}>
            <Sparkles size={17} aria-hidden="true" />
            <span>{t("intro.ctaBtn")}</span>
            <ArrowRight size={16} className="intro-cta-arrow" aria-hidden="true" />
          </button>
        </section>
      </div>
    </section>
  );
}

export default IntroPage;
