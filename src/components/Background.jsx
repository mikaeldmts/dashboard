import { useCallback, useMemo } from "react";
import { Particles, ParticlesProvider } from "@tsparticles/react";
import { loadSlim } from "@tsparticles/slim";
import { useReducedMotion } from "framer-motion";
import { getPerfProfile } from "../lib/performance.js";

// Poeira em suspensão no facho do projetor: só tons de cinza.
const DUST_COLORS = ["#f0f0f0", "#cfcfcf", "#a8a8a8", "#8c8c8c"];

export function createParticlesOptions(shouldReduceMotion = false, profile = null) {
  // Em celulares a poeira cobre a tela inteira: desenhar em 3x (retina) a 60 fps
  // custa caro e não muda o que se vê.
  const lean = Boolean(profile?.lowPower);

  return {
    autoPlay: !shouldReduceMotion,
    fullScreen: {
      enable: false
    },
    fpsLimit: lean ? 40 : 60,
    detectRetina: !lean,
    resize: {
      enable: true
    },
    background: {
      color: {
        value: "transparent"
      }
    },
    interactivity: {
      detectsOn: "window",
      events: {
        onHover: {
          enable: !shouldReduceMotion,
          mode: ["attract"]
        }
      },
      modes: {
        attract: {
          distance: 190,
          duration: 0.5,
          factor: 0.9,
          speed: 0.9,
          maxSpeed: 4
        }
      }
    },
    particles: {
      number: {
        value: lean ? 22 : 36,
        density: {
          enable: true,
          width: 1440,
          height: 900
        }
      },
      paint: {
        color: {
          value: DUST_COLORS
        },
        fill: {
          enable: true,
          opacity: 1
        }
      },
      shape: {
        type: "circle"
      },
      opacity: {
        value: { min: 0.25, max: 0.65 },
        animation: {
          enable: !shouldReduceMotion,
          speed: 0.25,
          sync: false
        }
      },
      size: {
        value: { min: 0.7, max: 2.3 }
      },
      links: {
        enable: false
      },
      move: {
        enable: !shouldReduceMotion,
        speed: 0.28,
        direction: "top",
        random: true,
        straight: false,
        outModes: {
          default: "out"
        }
      }
    }
  };
}

export function Background() {
  const shouldReduceMotion = useReducedMotion();

  const initParticles = useCallback(async (engine) => {
    await loadSlim(engine);
  }, []);

  const options = useMemo(
    () => createParticlesOptions(Boolean(shouldReduceMotion), getPerfProfile()),
    [shouldReduceMotion]
  );

  return (
    <div className="bg-stage" aria-hidden="true">
      <div className="bg-curtain" />
      <div className="bg-beam" />
      <div className="ambient-glow ambient-glow-1" />
      <div className="ambient-glow ambient-glow-2" />
      <div className="ambient-glow ambient-glow-3" />

      {!shouldReduceMotion && (
        <ParticlesProvider init={initParticles}>
          <Particles id="tsparticles" className="particles-canvas-layer" options={options} />
        </ParticlesProvider>
      )}

      <div className="bg-vignette" />
      <div className="bg-grain" />
    </div>
  );
}

export default Background;
