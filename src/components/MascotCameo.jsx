import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { AGENTS } from "../lib/mascot.js";
import { useI18n } from "../lib/i18n.jsx";
import { AgentLine } from "./AgentLine.jsx";

export const LEAK_LINE_KEYS = [
  "mascot.leak1",
  "mascot.leak2",
  "mascot.leak3",
  "mascot.leak4",
  "mascot.leak5",
  "mascot.leak6",
  "mascot.leak7",
  "mascot.leak8"
];

export const MUZA_LINE_KEYS = [
  "mascot.muza1",
  "mascot.muza2",
  "mascot.muza3",
  "mascot.muza4",
  "mascot.muza5",
  "mascot.muza6",
  "mascot.muza7",
  "mascot.muza8"
];

const AGENT_LINE_KEYS = { leak: LEAK_LINE_KEYS, muza: MUZA_LINE_KEYS };

const DESKTOP_SLOTS = [
  { left: "20px", top: "22%" },
  { left: "20px", bottom: "clamp(112px, 20vh, 190px)" },
  { right: "24px", top: "54%" },
  { right: "24px", bottom: "clamp(112px, 16vh, 160px)" }
];

const MOBILE_SLOTS = [
  { left: "10px", bottom: "clamp(96px, 15vh, 136px)" },
  { right: "10px", bottom: "clamp(96px, 15vh, 136px)" }
];

function randomIndex(length) {
  return Math.floor(Math.random() * length);
}

/* Marca viva do agente: uma linha fina na cor dele, nunca um boneco. */
export function MascotFigure({ agent = "leak", size = 96, state, className = "" }) {
  const key = AGENTS[agent] ? agent : "leak";
  const resolvedState = state ?? (key === "muza" ? "waiting" : "idle");

  return (
    <span
      className={`mascot-figure mascot-figure-${key}${className ? ` ${className}` : ""}`}
      data-agent={key}
    >
      <AgentLine agent={key} state={resolvedState} size={size} decorative />
    </span>
  );
}

export function MascotCameo({
  agent = "leak",
  lines = [],
  size = 92,
  bubbleSide = "right",
  decorative = false,
  showBubble = true,
  tag,
  action = null,
  label,
  className = "",
  onPoke
}) {
  const key = AGENTS[agent] ? agent : "leak";
  const { t } = useI18n();
  const pokeTimerRef = useRef(0);
  const [lineIndex, setLineIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [poked, setPoked] = useState(false);

  useEffect(() => () => window.clearTimeout(pokeTimerRef.current), []);

  const currentLine = lines.length ? lines[lineIndex % lines.length] : "";
  const agentName = AGENTS[key].name;
  const resolvedTag = tag ?? t(key === "leak" ? "mascot.leakTag" : "mascot.muzaTag");
  const lineState = poked ? "speaking" : key === "muza" ? "waiting" : "idle";

  const handlePoke = () => {
    if (onPoke) onPoke();
    setPoked(true);
    window.clearTimeout(pokeTimerRef.current);
    pokeTimerRef.current = window.setTimeout(() => setPoked(false), 520);
    if (lines.length > 1) {
      setLineIndex((current) => (current + 1) % lines.length);
    }
  };

  const figureProps = {
    onPointerEnter: () => setHovered(true),
    onPointerLeave: () => setHovered(false)
  };

  return (
    <div
      className={`mascot-cameo mascot-cameo--${key} mascot-cameo--bubble-${bubbleSide}${hovered ? " is-hovered" : ""}${poked ? " is-poked" : ""}${className ? ` ${className}` : ""}`}
      data-agent={key}
      aria-hidden={decorative ? "true" : undefined}
    >
      {showBubble && currentLine ? (
        <div className="mascot-bubble">
          <span className="mascot-tag">{resolvedTag}</span>
          <p className="mascot-line">{currentLine}</p>
          {action ? <div className="mascot-bubble-action">{action}</div> : null}
        </div>
      ) : null}

      {decorative ? (
        <div className="mascot-figure-btn" {...figureProps} onClick={handlePoke}>
          <MascotFigure agent={key} size={size} state={lineState} />
        </div>
      ) : (
        <button
          type="button"
          className="mascot-figure-btn"
          aria-label={label ?? t("mascot.pokeLabel", { name: agentName })}
          onClick={handlePoke}
          {...figureProps}
        >
          <MascotFigure agent={key} size={size} state={lineState} />
        </button>
      )}
    </div>
  );
}

// Duas aparições por visita, sorteando fronteiras, lado e agente.
export function MascotPorter({ agent = "leak", side = "left", line, ctaLabel, tag, onFollow }) {
  const bubbleSide = side === "left" ? "right" : "left";
  return (
    <div className={`mascot-porter mascot-porter--${side}`}>
      <MascotCameo
        agent={agent}
        lines={line ? [line] : []}
        size={92}
        bubbleSide={bubbleSide}
        tag={tag}
        action={
          <button type="button" className="mascot-porter-cta" onClick={onFollow}>
            <span>{ctaLabel}</span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        }
      />
    </div>
  );
}

// Camada global: a cada 11–18 s uma das duas linhas entra em cena em um canto
// aleatório da tela e some. Puramente decorativa.
export function MascotOverlay() {
  const { t } = useI18n();
  const reduceMotion = useReducedMotion();
  const [cameo, setCameo] = useState(null);

  useEffect(() => {
    if (reduceMotion) return undefined;

    let spawnTimer = 0;
    let hideTimer = 0;
    let cancelled = false;
    let lastSlot = -1;

    const schedule = (delay) => {
      spawnTimer = window.setTimeout(spawn, delay);
    };

    const spawn = () => {
      if (cancelled) return;
      if (typeof document !== "undefined" && document.hidden) {
        schedule(7000);
        return;
      }
      const compact = window.innerWidth < 720;
      const slots = compact ? MOBILE_SLOTS : DESKTOP_SLOTS;
      let slotIndex = randomIndex(slots.length);
      if (slots.length > 1 && slotIndex === lastSlot) {
        slotIndex = (slotIndex + 1) % slots.length;
      }
      lastSlot = slotIndex;

      const agent = Math.random() < 0.5 ? "leak" : "muza";
      const keys = AGENT_LINE_KEYS[agent];
      const startIndex = randomIndex(keys.length);
      const agentLines = Array.from({ length: keys.length }, (_, offset) =>
        t(keys[(startIndex + offset) % keys.length])
      );

      setCameo({
        id: `${agent}-${Date.now()}`,
        agent,
        slot: slots[slotIndex],
        slotIndex,
        compact,
        lines: agentLines
      });

      hideTimer = window.setTimeout(() => {
        setCameo(null);
        schedule(8000 + Math.random() * 6000);
      }, 9000);
    };

    schedule(4500 + Math.random() * 3000);

    return () => {
      cancelled = true;
      window.clearTimeout(spawnTimer);
      window.clearTimeout(hideTimer);
    };
  }, [reduceMotion, t]);

  if (reduceMotion || !cameo) return null;

  const onRight = Boolean(cameo.slot.right);
  const bubbleSide = cameo.compact ? "top" : onRight ? "left" : "right";

  return (
    <div className="mascot-overlay" aria-hidden="true">
      <AnimatePresence>
        <motion.div
          key={cameo.id}
          className={`mascot-overlay-slot${cameo.compact ? " is-compact" : ""}`}
          style={cameo.slot}
          initial={{ opacity: 0, y: 20, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.96 }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
        >
          <MascotCameo
            agent={cameo.agent}
            lines={cameo.lines}
            size={cameo.compact ? 76 : 104}
            bubbleSide={bubbleSide}
            decorative
          />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
