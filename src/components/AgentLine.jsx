import { useEffect, useRef } from "react";
import {
  AGENTS,
  FRAME_MS,
  STATIC_D,
  createLineInstance,
  drawLineFrame,
  getAgentTyping,
  lineState,
  resetLineFrame
} from "../lib/mascot.js";

/* Relógios separados por agente: Leak e Muza nunca ficam em sincronia. */
const clocks = {
  leak: { t: 3.2, last: 0 },
  muza: { t: 9.4, last: 0 }
};

function advanceClock(key, now) {
  const clock = clocks[key];
  if (!clock.last) clock.last = now;
  const dt = Math.min(0.09, Math.max(0.001, (now - clock.last) / 1000));
  clock.last = now;
  clock.t += dt;
  return clock.t;
}

function prefersReduced() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/* Uma linha viva de agente. `size` é a largura em px; a altura acompanha a
   proporção da linha. `state` aceita idle, waiting, thinking, speaking e
   executing (working é apelido de thinking). */
export function AgentLine({
  agent = "leak",
  state = "idle",
  size = 24,
  className = "",
  decorative = false,
  syncTyping = false,
  text = ""
}) {
  const key = AGENTS[agent] ? agent : "leak";
  const current = lineState(state);
  const width = Math.max(18, Math.round(Number(size) || 24));
  const height = Math.max(9, Math.round(width / 1.9));

  const wrapRef = useRef(null);
  const strokeRef = useRef(null);
  const glowRef = useRef(null);
  const sparkRef = useRef(null);
  const instRef = useRef(null);
  const stateRef = useRef(current);
  const textRef = useRef(text);
  const syncRef = useRef(syncTyping);

  stateRef.current = current;
  textRef.current = text;
  syncRef.current = syncTyping;

  useEffect(() => {
    if (typeof window === "undefined" || typeof requestAnimationFrame !== "function") return undefined;

    const inst = createLineInstance(key);
    inst.stroke = strokeRef.current;
    inst.glow = glowRef.current;
    inst.spark = sparkRef.current;
    instRef.current = inst;
    resetLineFrame(inst, key);

    const mql =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let reduced = mql ? mql.matches : prefersReduced();
    let visible = true;
    let raf = 0;
    let last = 0;
    let alive = true;

    let observer = null;
    if (typeof IntersectionObserver === "function" && wrapRef.current) {
      visible = false;
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) visible = entry.isIntersecting;
        },
        { rootMargin: "48px" }
      );
      observer.observe(wrapRef.current);
    }

    const applyStatic = () => {
      resetLineFrame(instRef.current, key);
    };

    const onVisibility = () => {
      last = 0;
      clocks[key].last = performance.now();
    };

    const tick = (now) => {
      if (!alive) return;
      raf = requestAnimationFrame(tick);
      if (reduced || document.hidden || !visible) return;
      const currentInst = instRef.current;
      if (!currentInst || !currentInst.stroke || !currentInst.glow) return;
      if (last && now - last < FRAME_MS) return;
      const dt = last ? Math.min(0.09, Math.max(0.001, (now - last) / 1000)) : 0.032;
      last = now;
      const t = advanceClock(key, now);
      const typedText = syncRef.current ? getAgentTyping(key) : textRef.current || "";
      drawLineFrame(currentInst, stateRef.current, t, dt, typedText);
    };

    const onReduceChange = () => {
      reduced = mql ? mql.matches : prefersReduced();
      if (reduced) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        last = 0;
        applyStatic();
      } else if (!raf && alive) {
        last = 0;
        raf = requestAnimationFrame(tick);
      }
    };

    if (reduced) applyStatic();
    else raf = requestAnimationFrame(tick);

    document.addEventListener("visibilitychange", onVisibility);
    if (mql) {
      if (typeof mql.addEventListener === "function") mql.addEventListener("change", onReduceChange);
      else if (typeof mql.addListener === "function") mql.addListener(onReduceChange);
    }

    return () => {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      if (observer) observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      if (mql) {
        if (typeof mql.removeEventListener === "function") mql.removeEventListener("change", onReduceChange);
        else if (typeof mql.removeListener === "function") mql.removeListener(onReduceChange);
      }
      instRef.current = null;
    };
  }, [key]);

  return (
    <span
      ref={wrapRef}
      className={`agent-line agent-line-${key}${className ? ` ${className}` : ""}`}
      data-agent={key}
      data-state={current}
      aria-hidden={decorative ? "true" : undefined}
      style={{ width, height }}
    >
      <svg
        className={`ot-line ot-line-${key}`}
        xmlns="http://www.w3.org/2000/svg"
        width={width}
        height={height}
        viewBox="0 0 120 36"
        preserveAspectRatio="none"
        role={decorative ? undefined : "img"}
        aria-label={decorative ? undefined : AGENTS[key].name}
        aria-hidden={decorative ? "true" : undefined}
        focusable="false"
        data-agent={key}
        data-state={current}
      >
        <path
          ref={glowRef}
          className="ot-line-glow"
          d={STATIC_D[key]}
          fill="none"
          stroke="currentColor"
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity="0.14"
          vectorEffect="non-scaling-stroke"
        />
        <path
          ref={sparkRef}
          className="ot-line-spark"
          d=""
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity="0"
          vectorEffect="non-scaling-stroke"
        />
        <path
          ref={strokeRef}
          className="ot-line-stroke"
          d={STATIC_D[key]}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity="0.94"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </span>
  );
}

export default AgentLine;
