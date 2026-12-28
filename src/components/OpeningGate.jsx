import { useEffect, useRef } from "react";
import { ArrowRight } from "lucide-react";
import "../gate.css";
import { useI18n } from "../lib/i18n.jsx";
import { AgentLine } from "./AgentLine.jsx";
import { HamburgerMenu } from "./HamburgerMenu.jsx";
import { LanguageSwitcher } from "./LanguageSwitcher.jsx";

// Poeira de estrelas determinística (sem Math.random no render): leve, em CSS.
const STARS = Array.from({ length: 28 }, (_, index) => ({
  left: `${(index * 37 + 11) % 100}%`,
  top: `${(index * 53 + 7) % 100}%`,
  size: index % 7 === 0 ? 2.5 : index % 3 === 0 ? 2 : 1.5,
  delay: `${(((index * 7) % 13) * 0.42).toFixed(2)}s`,
  duration: `${(3.6 + ((index * 5) % 8) * 0.52).toFixed(2)}s`,
  tone: index % 9 === 0 ? "is-leak" : index % 9 === 4 ? "is-muza" : index % 3 === 0 ? "is-dim" : ""
}));

export function OpeningGate({ onEnter, onNavigate }) {
  const { t } = useI18n();
  const rootRef = useRef(null);

  // As linhas vivas reagem de leve ao cursor e ao toque (só CSS vars, com rAF).
  // Com prefers-reduced-motion, nada se move.
  useEffect(() => {
    const node = rootRef.current;
    if (!node || typeof window === "undefined") return undefined;
    const mql =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    if (mql?.matches) return undefined;

    let rafId = 0;
    let lastX = 0;
    let lastY = 0;

    const apply = () => {
      rafId = 0;
      const nx = Math.max(-1, Math.min(1, (lastX / Math.max(1, window.innerWidth) - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, (lastY / Math.max(1, window.innerHeight) - 0.5) * 2));
      node.style.setProperty("--gate-px", nx.toFixed(3));
      node.style.setProperty("--gate-py", ny.toFixed(3));
    };

    const queue = () => {
      if (!rafId) rafId = window.requestAnimationFrame(apply);
    };

    const onPointerMove = (event) => {
      lastX = event.clientX;
      lastY = event.clientY;
      queue();
    };

    const onPointerDown = (event) => {
      lastX = event.clientX;
      lastY = event.clientY;
      queue();
    };

    const reset = () => {
      lastX = window.innerWidth / 2;
      lastY = window.innerHeight / 2;
      queue();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", reset, { passive: true });
    window.addEventListener("pointercancel", reset, { passive: true });
    window.addEventListener("blur", reset);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", reset);
      window.removeEventListener("pointercancel", reset);
      window.removeEventListener("blur", reset);
    };
  }, []);

  return (
    <main className="gate-stage" ref={rootRef}>
      <div className="gate-stars" aria-hidden="true">
        {STARS.map((star, index) => (
          <span
            key={index}
            className={`gate-star${star.tone ? ` ${star.tone}` : ""}`}
            style={{
              left: star.left,
              top: star.top,
              width: star.size,
              height: star.size,
              animationDelay: star.delay,
              animationDuration: star.duration
            }}
          />
        ))}
      </div>

      <div className="gate-lines" aria-hidden="true">
        <span className="gate-line gate-line--leak">
          <AgentLine agent="leak" size={330} decorative />
        </span>
        <span className="gate-line gate-line--muza">
          <AgentLine agent="muza" state="waiting" size={270} decorative />
        </span>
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
          <p className="gate-hint">
            <span className="gate-hint-dot" aria-hidden="true" />
            <span>{t("gate.hint")}</span>
          </p>
        </div>
      </div>
    </main>
  );
}

export default OpeningGate;
