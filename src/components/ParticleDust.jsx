import { useCallback } from "react";
import { Particles, ParticlesProvider } from "@tsparticles/react";
import { loadSlim } from "@tsparticles/slim";

export function ParticleDust({ options }) {
  const initParticles = useCallback(async (engine) => {
    await loadSlim(engine);
  }, []);

  return (
    <ParticlesProvider init={initParticles}>
      <Particles id="tsparticles" className="particles-canvas-layer" options={options} />
    </ParticlesProvider>
  );
}

export default ParticleDust;
