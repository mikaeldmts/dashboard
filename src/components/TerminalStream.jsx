import { useEffect, useState } from "react";
import { clockStamp, drift } from "../lib/telemetry.js";

/**
 * Vocabulário de estágios da malha de captação. Usado para dar a impressão
 * de que os textos gerados pela IA chegam junto com o fluxo de sinais.
 */
export const ACQUISITION_STAGES = [
  "ingestão",
  "normalização",
  "entidades",
  "correlação",
  "fusão"
];

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Revela o texto progressivamente, como se fosse escrito em um terminal.
 * O ritmo é ajustado pelo tamanho do texto para que respostas longas não
 * demorem mais que `maxDurationMs`.
 */
export function useTypewriter(
  text,
  {
    enabled = true,
    charsPerSecond = 190,
    minDurationMs = 420,
    maxDurationMs = 4600,
    startDelayMs = 0
  } = {}
) {
  const full = String(text ?? "");
  const [visible, setVisible] = useState(() => (enabled ? 0 : full.length));

  useEffect(() => {
    const shouldAnimate = enabled && !prefersReducedMotion();
    if (!shouldAnimate) {
      setVisible(full.length);
      return undefined;
    }

    setVisible(0);
    if (!full.length) return undefined;

    const duration = Math.min(
      maxDurationMs,
      Math.max(minDurationMs, (full.length / Math.max(1, charsPerSecond)) * 1000)
    );
    const tickMs = 28;
    const chunk = Math.max(1, Math.ceil(full.length / Math.max(1, duration / tickMs)));

    let shown = 0;
    let intervalId = null;
    const kickId = window.setTimeout(() => {
      intervalId = window.setInterval(() => {
        shown = Math.min(full.length, shown + chunk);
        setVisible(shown);
        if (shown >= full.length) window.clearInterval(intervalId);
      }, tickMs);
    }, startDelayMs);

    return () => {
      window.clearTimeout(kickId);
      if (intervalId) window.clearInterval(intervalId);
    };
  }, [full, enabled, charsPerSecond, minDurationMs, maxDurationMs, startDelayMs]);

  return {
    text: full.slice(0, visible),
    done: visible >= full.length,
    progress: full.length ? visible / full.length : 1
  };
}

/**
 * Leitura contínua da malha de aquisição: estágio atual, volume de sinais,
 * fontes, latência e confiança. Serve para amarrar textos da IA ao fluxo
 * que já aparece nas animações de captação.
 */
export function useAcquisitionPulse({ seed = 0, intervalMs = 1300, active = true } = {}) {
  const [pulse, setPulse] = useState(() => ({
    beat: 0,
    stageIndex: 0,
    stage: ACQUISITION_STAGES[0],
    signals: 1284,
    sources: 41,
    latency: 62,
    confidence: 88,
    stamp: clockStamp()
  }));

  useEffect(() => {
    if (!active) return undefined;

    const sample = () => {
      const now = Date.now();
      const beat = Math.floor(now / intervalMs);
      const stageIndex = beat % ACQUISITION_STAGES.length;
      return {
        beat,
        stageIndex,
        stage: ACQUISITION_STAGES[stageIndex],
        signals: Math.round(640 + drift(seed, now, 0.0021, 5) * 1720),
        sources: 28 + Math.round(drift(seed, now, 0.0011, 17) * 26),
        latency: Math.round(38 + drift(seed, now, 0.0026, 23) * 74),
        confidence: Math.round(80 + drift(seed, now, 0.0008, 31) * 17),
        stamp: clockStamp(new Date(now))
      };
    };

    setPulse(sample());
    const id = window.setInterval(() => setPulse(sample()), intervalMs);
    return () => window.clearInterval(id);
  }, [seed, intervalMs, active]);

  return pulse;
}

/**
 * Linha de texto com revelação progressiva e cursor de bloco.
 * Use dentro de <p>, <span> ou células de terminal.
 */
export function StreamLine({
  text,
  className = "",
  caretClassName = "ot-type-caret",
  charsPerSecond = 420,
  minDurationMs = 240,
  maxDurationMs = 1800,
  startDelayMs = 0,
  enabled = true
}) {
  const { text: shown, done } = useTypewriter(text, {
    enabled,
    charsPerSecond,
    minDurationMs,
    maxDurationMs,
    startDelayMs
  });

  return (
    <span className={className}>
      {shown}
      {!done && <span className={caretClassName} aria-hidden="true" />}
    </span>
  );
}

export default StreamLine;
