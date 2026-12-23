import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

const BLADE_COUNT = 8;
const TICK_COUNT = 48;
const FOOTLIGHT_COUNT = 9;

const BLADES = Array.from({ length: BLADE_COUNT }, (_, index) => index * (360 / BLADE_COUNT));

const TICKS = Array.from({ length: TICK_COUNT }, (_, index) => {
  const angle = (index * 360) / TICK_COUNT;
  const major = index % 6 === 0;
  return { angle, major };
});

const CARDINAL_LABELS = [
  { x: 360, y: 56, text: "00" },
  { x: 664, y: 366, text: "02" },
  { x: 360, y: 678, text: "04" },
  { x: 56, y: 366, text: "06" }
];

// Palco monocromático do hero: fachos de refletor, íris de câmera que reage
// ao cursor e luzes de proscênio. Substitui o antigo globo de horizonte.
export function StageBackdrop() {
  const reduceMotion = useReducedMotion();
  const rootRef = useRef(null);

  useEffect(() => {
    if (reduceMotion) return undefined;
    const node = rootRef.current;
    if (!node) return undefined;

    let rafId = 0;
    const handlePointerMove = (event) => {
      if (event.pointerType === "touch") return;
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const nx = (event.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        const ny = (event.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
        node.style.setProperty("--stage-px", nx.toFixed(3));
        node.style.setProperty("--stage-py", ny.toFixed(3));
      });
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", handlePointerMove);
    };
  }, [reduceMotion]);

  return (
    <div className="stage-backdrop" aria-hidden="true" ref={rootRef}>
      <div className="stage-backdrop-beam stage-backdrop-beam-a" />
      <div className="stage-backdrop-beam stage-backdrop-beam-b" />

      <svg
        className="stage-aperture"
        viewBox="0 0 720 720"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        focusable="false"
      >
        <g className="stage-aperture-rig">
          <circle className="stage-aperture-ring" cx="360" cy="360" r="332" />
          <circle className="stage-aperture-ring stage-aperture-ring-inner" cx="360" cy="360" r="292" />
          <g className="stage-aperture-ticks">
            {TICKS.map(({ angle, major }) => (
              <line
                key={angle}
                className={major ? "is-major" : undefined}
                x1="360"
                y1={major ? 22 : 32}
                x2="360"
                y2="44"
                transform={`rotate(${angle} 360 360)`}
              />
            ))}
          </g>
          <g className="stage-aperture-labels">
            {CARDINAL_LABELS.map((label) => (
              <text key={label.text} x={label.x} y={label.y} textAnchor="middle">
                {label.text}
              </text>
            ))}
          </g>

          <g className="stage-aperture-spin">
            {BLADES.map((angle) => (
              <path
                key={angle}
                className="stage-aperture-blade"
                d="M 0 -318 C 92 -304 208 -222 254 -98 C 276 -44 280 -4 274 34 L 176 34 C 180 -26 158 -110 104 -178 C 72 -226 38 -272 0 -318 Z"
                transform={`translate(360 360) rotate(${angle})`}
              />
            ))}
          </g>

          <circle className="stage-aperture-opening" cx="360" cy="360" r="150" />
          <circle className="stage-aperture-core" cx="360" cy="360" r="66" />
          <path className="stage-aperture-cross" d="M 360 6 V 714 M 6 360 H 714" />
          <path className="stage-aperture-bracket" d="M 24 76 V 24 H 76" />
          <path className="stage-aperture-bracket" d="M 644 24 H 696 V 76" />
          <path className="stage-aperture-bracket" d="M 696 644 V 696 H 644" />
          <path className="stage-aperture-bracket" d="M 76 696 H 24 V 644" />
        </g>
      </svg>

      <div className="stage-footlights">
        {Array.from({ length: FOOTLIGHT_COUNT }, (_, index) => (
          <span key={index} className="stage-footlight" />
        ))}
      </div>

      <div className="stage-backdrop-grain" />
      <div className="stage-backdrop-vignette" />
    </div>
  );
}

export default StageBackdrop;
