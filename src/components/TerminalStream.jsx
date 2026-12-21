import { useEffect, useState } from "react";
import { clockStamp, drift, fingerprint, seedOf } from "../lib/telemetry.js";
import { createRandom, organicDelay, useOrganicLoop } from "../lib/organic.js";
import { translate, useI18n } from "../lib/i18n.jsx";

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

export const ACQUISITION_STAGE_KEYS = [
  "world.stage.ingest",
  "world.stage.normalize",
  "world.stage.entities",
  "world.stage.correlate",
  "world.stage.fuse"
];

export function getAcquisitionStageLabel(stageIndex, lang = "pt") {
  const key = ACQUISITION_STAGE_KEYS[stageIndex];
  return key ? translate(lang, key) : ACQUISITION_STAGES[stageIndex] || "";
}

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

function samplePulse(now, seed, stageIndex, lang = "pt") {
  const wobble = (salt, span) =>
    (fingerprint(seed, salt + Math.floor(now / 640)) * 2 - 1) * span;

  return {
    beat: Math.floor(now / 1000),
    stageIndex,
    stage: getAcquisitionStageLabel(stageIndex, lang),
    signals: Math.round(640 + drift(seed, now, 0.0021, 5) * 1720 + wobble(41, 26)),
    sources: 28 + Math.round(drift(seed, now, 0.0011, 17) * 26),
    latency: Math.round(38 + drift(seed, now, 0.0026, 23) * 74 + wobble(53, 7)),
    confidence: Math.round(80 + drift(seed, now, 0.0008, 31) * 17),
    stamp: clockStamp(new Date(now))
  };
}

/**
 * Leitura contínua da malha de aquisição: estágio atual, volume de sinais,
 * fontes, latência e confiança. Serve para amarrar textos da IA ao fluxo
 * que já aparece nas animações de captação.
 *
 * Cada instância agenda a própria próxima leitura, com intervalo variável e
 * estágios que às vezes se sustentam ou saltam — nada avança em uníssono.
 */
export function useAcquisitionPulse({ seed = 0, intervalMs = 1300, active = true } = {}) {
  const { lang } = useI18n();
  const [pulse, setPulse] = useState(() =>
    samplePulse(
      Date.now(),
      seed,
      Math.floor(fingerprint(seedOf(`pulse|${seed}`), 3) * ACQUISITION_STAGES.length) %
        ACQUISITION_STAGES.length,
      lang
    )
  );

  useEffect(() => {
    if (!active) return undefined;

    const rand = createRandom(seedOf(`pulse|${seed}|${intervalMs}`));
    let stage = Math.floor(rand() * ACQUISITION_STAGES.length);
    let timer = null;
    let stopped = false;

    const emit = () => {
      if (stopped) return;
      const move = rand();
      const step = move < 0.18 ? 0 : move < 0.34 ? 2 : 1;
      stage = (stage + step) % ACQUISITION_STAGES.length;
      setPulse(samplePulse(Date.now(), seed, stage, lang));
      timer = window.setTimeout(emit, organicDelay(intervalMs, 0.55, rand));
    };

    setPulse(samplePulse(Date.now(), seed, stage, lang));
    timer = window.setTimeout(emit, organicDelay(intervalMs, 0.55, rand));

    return () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [seed, intervalMs, active, lang]);

  useEffect(() => {
    setPulse((prev) => ({ ...prev, stage: getAcquisitionStageLabel(prev.stageIndex, lang) }));
  }, [lang]);

  return pulse;
}

/**
 * Barra de nível viva e independente — cada medidor tem seu próprio ritmo,
 * para que uma grade de métricas não pulse toda no mesmo instante.
 */
export function LiveMeter({
  seed = 0,
  className = "",
  min = 32,
  max = 96,
  baseMs = 1250,
  spread = 0.6
}) {
  const [value, setValue] = useState(() =>
    Math.round(min + fingerprint(seedOf(`meter|${seed}`), 1) * (max - min))
  );

  useOrganicLoop(
    () => {
      const bucket = Math.floor(Date.now() / 900);
      setValue(Math.round(min + fingerprint(seedOf(`meter|${seed}`), bucket) * (max - min)));
    },
    { baseMs, spread, seed: `meter|${seed}` }
  );

  return (
    <span className={className} aria-hidden="true">
      <i style={{ width: `${value}%` }} />
    </span>
  );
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
