import { useEffect, useRef, useState } from "react";
import { RotateCcw, Send } from "lucide-react";
import { useI18n } from "../lib/i18n.jsx";
import { MascotFigure } from "./MascotCameo.jsx";

const SITE = "myecosystem.space";

// Cartela de estreia no hero: o lockup "LEAK & MUZA" da arte de referência,
// com as duas linhas clicáveis para responderem ao visitante.
export function AgentBilling() {
  const { t } = useI18n();
  const [poked, setPoked] = useState(null);
  const timerRef = useRef(0);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  function poke(agent) {
    setPoked(agent);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setPoked(null), 2600);
  }

  const line =
    poked === "leak"
      ? t("welcome.billingPokeLeak")
      : poked === "muza"
        ? t("welcome.billingPokeMuza")
        : t("welcome.billingLine");

  return (
    <div
      className={`agent-billing${poked ? ` is-poked is-poked-${poked}` : ""}`}
      role="group"
      aria-label={t("welcome.billingAria")}
    >
      <div className="agent-billing-lockup">
        <span className="agent-billing-eyebrow">{t("welcome.billingEyebrow")}</span>
        <p className="agent-billing-names">
          <span className="agent-billing-name is-leak">Leak</span>
          <span className="agent-billing-amp">&amp;</span>
          <span className="agent-billing-name is-muza">Muza</span>
        </p>
        <span className="agent-billing-site">
          <span className="agent-billing-site-dot" aria-hidden="true" />
          {SITE}
        </span>
      </div>

      <div className="agent-billing-cast">
        <button
          type="button"
          className="agent-billing-agent is-leak"
          onClick={() => poke("leak")}
          aria-label={t("mascot.pokeLabel", { name: "Leak" })}
        >
          <MascotFigure agent="leak" size={66} state={poked === "leak" ? "speaking" : "idle"} />
          <span className="agent-billing-tag">{t("mascot.leakTag")}</span>
        </button>
        <button
          type="button"
          className="agent-billing-agent is-muza"
          onClick={() => poke("muza")}
          aria-label={t("mascot.pokeLabel", { name: "Muza" })}
        >
          <MascotFigure agent="muza" size={66} state={poked === "muza" ? "speaking" : "waiting"} />
          <span className="agent-billing-tag">{t("mascot.muzaTag")}</span>
        </button>
      </div>

      <p className="agent-billing-line" aria-live="polite">
        {line}
      </p>
    </div>
  );
}

// Marquesina de pôster entre seções: fitas com perfurações de filme e o
// elenco correndo em tons de cinza — só os nomes carregam os acentos deles.
export function AgentMarquee({ reverse = false }) {
  const { t } = useI18n();
  const items = [
    { key: "brand", text: "LEAK & MUZA", tone: "brand" },
    { key: "now", text: t("welcome.marqueeNow"), tone: "plain" },
    { key: "leak", text: t("mascot.leakTag"), tone: "leak" },
    { key: "site", text: SITE, tone: "plain" },
    { key: "muza", text: t("mascot.muzaTag"), tone: "muza" },
    { key: "call", text: "@muza", tone: "plain" },
    { key: "intermission", text: t("welcome.marqueeIntermission"), tone: "plain" }
  ];
  const track = [...items, ...items, ...items];

  return (
    <div className={`agent-marquee${reverse ? " is-reverse" : ""}`} aria-hidden="true">
      <div className="agent-marquee-track">
        {[0, 1].map((copy) => (
          <div className="agent-marquee-group" key={copy}>
            {track.map((item, index) => (
              <span className={`agent-marquee-item tone-${item.tone}`} key={`${copy}-${item.key}-${index}`}>
                <span className="agent-marquee-dot" />
                {item.text}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// Mesa de roteiro: a Muza só entra em cena quando o Leak digita @muza.
export function AgentCallDemo() {
  const { t } = useI18n();
  const [phase, setPhase] = useState(0);
  const timersRef = useRef([]);

  useEffect(
    () => () => {
      timersRef.current.forEach(window.clearTimeout);
      timersRef.current = [];
    },
    []
  );

  function callMuza() {
    timersRef.current.forEach(window.clearTimeout);
    setPhase(1);
    timersRef.current = [
      window.setTimeout(() => setPhase(2), 900),
      window.setTimeout(() => setPhase(3), 1900)
    ];
  }

  const busy = phase === 1 || phase === 2;
  const stateLabel =
    phase === 0
      ? t("welcome.callIdle")
      : phase === 1
        ? t("welcome.callDialing")
        : phase === 2
          ? t("welcome.callAnswering")
          : t("welcome.callDone");

  const leakLine =
    phase === 1
      ? t("welcome.callLeakCalling")
      : phase === 2
        ? t("welcome.callLeakIntro")
        : t("welcome.callLeakDone");

  const leakState = phase === 1 ? "executing" : phase === 2 ? "speaking" : "idle";
  const muzaState = phase === 0 ? "waiting" : phase === 2 ? "speaking" : "waiting";

  return (
    <div className="agent-call" role="group" aria-label={t("welcome.callAria")}>
      <div className="agent-call-head">
        <span className="agent-call-title">{t("welcome.callTitle")}</span>
        <span className={`agent-call-state${busy ? " is-live" : ""}`}>
          <span className="agent-call-state-dot" aria-hidden="true" />
          {stateLabel}
        </span>
      </div>

      <div className="agent-call-screen">
        <div className="agent-call-log" aria-live="polite">
          <p className="agent-call-row">
            <span className="agent-call-prompt">leak@observatorio:~$</span>
            <span className={`agent-call-cmd${phase > 0 ? " is-sent" : ""}`}>@muza</span>
          </p>

          {phase >= 1 ? (
            <p className="agent-call-msg is-leak">
              <span className="agent-call-avatar is-leak" aria-hidden="true">
                <MascotFigure agent="leak" size={24} state={leakState} />
              </span>
              <span className="agent-call-who">Leak</span>
              <span>{leakLine}</span>
            </p>
          ) : null}

          {phase >= 2 ? (
            <p className="agent-call-msg is-muza">
              <span className="agent-call-avatar is-muza" aria-hidden="true">
                <MascotFigure agent="muza" size={24} state={muzaState} />
              </span>
              <span className="agent-call-who">Muza</span>
              <span>{t("welcome.callMuzaReply")}</span>
            </p>
          ) : null}
        </div>

        <div className="agent-call-foot">
          <button
            type="button"
            className="agent-call-btn"
            onClick={callMuza}
            disabled={busy}
          >
            {phase === 3 ? (
              <RotateCcw size={14} aria-hidden="true" />
            ) : (
              <Send size={14} aria-hidden="true" />
            )}
            <span>
              {phase === 0
                ? t("welcome.callBtn")
                : phase === 3
                  ? t("welcome.callAgain")
                  : t("welcome.callCalling")}
            </span>
          </button>
          <span className="agent-call-hint">{t("welcome.callHint")}</span>
        </div>
      </div>
    </div>
  );
}
