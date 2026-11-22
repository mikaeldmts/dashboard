import { useEffect, useMemo, useRef } from "react";
import { geoDistance, geoGraticule10, geoOrthographic, geoPath } from "d3-geo";
import { mesh as topoMesh } from "topojson-client";
import worldAtlas from "world-atlas/countries-110m.json";
import { altitudeColor } from "../lib/flights.js";
import { createSizeTracker, getPerfProfile, startFrameLoop } from "../lib/performance.js";

let landMesh = null;
function getLandMesh() {
  if (!landMesh) landMesh = topoMesh(worldAtlas, worldAtlas.objects.land);
  return landMesh;
}

/** Amostragem estável para não desenhar milhares de pontos em um globo pequeno. */
function sampleAircraft(aircraft, limit) {
  if (aircraft.length <= limit) return aircraft;
  const stride = aircraft.length / limit;
  const list = [];
  for (let i = 0; i < limit; i += 1) {
    const plane = aircraft[Math.floor(i * stride)];
    if (plane) list.push(plane);
  }
  return list;
}

/**
 * Globo ortográfico leve com as posições reais das aeronaves.
 * Usado na página do World (acima do globo terrestre) e na prévia da
 * página de boas-vindas. Nenhum dado é inventado: só plota o snapshot real.
 */
export function FlightGlobePreview({ aircraft = [], height = 268, maxPoints = 520, initialRotation = 10 }) {
  const canvasRef = useRef(null);
  const aircraftRef = useRef(aircraft);
  const land = useMemo(getLandMesh, []);
  const graticule = useMemo(() => geoGraticule10(), []);
  const points = useMemo(() => sampleAircraft(aircraft, maxPoints), [aircraft, maxPoints]);

  aircraftRef.current = points;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const profile = getPerfProfile();
    const tracker = createSizeTracker(canvas);
    const projection = geoOrthographic().clipAngle(90);
    const path = geoPath(projection, ctx);
    const rotation = [initialRotation, -16, 0];
    let stopped = false;

    const render = (now, dt) => {
      const { width, height: canvasHeight } = tracker.read();
      if (!width || !canvasHeight) return;

      const dpr = Math.min(window.devicePixelRatio || 1, profile.dprCap);
      const pixelWidth = Math.floor(width * dpr);
      const pixelHeight = Math.floor(canvasHeight * dpr);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      if (stopped) return;

      rotation[0] += dt * 0.0032;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, canvasHeight);

      const radius = Math.min(width, canvasHeight) * 0.44;
      const cx = width / 2;
      const cy = canvasHeight / 2;
      projection.translate([cx, cy]).scale(radius).rotate(rotation);

      // Corpo do planeta
      const body = ctx.createRadialGradient(
        cx - radius * 0.35,
        cy - radius * 0.38,
        radius * 0.1,
        cx,
        cy,
        radius
      );
      body.addColorStop(0, "rgba(38, 38, 38, 0.96)");
      body.addColorStop(0.6, "rgba(17, 17, 17, 0.98)");
      body.addColorStop(1, "rgba(7, 7, 7, 1)");
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();

      // Continentes
      ctx.beginPath();
      path(land);
      ctx.fillStyle = "rgba(235, 235, 235, 0.08)";
      ctx.fill();
      ctx.strokeStyle = "rgba(240, 240, 240, 0.22)";
      ctx.lineWidth = 0.6;
      ctx.stroke();

      // Graticule
      ctx.beginPath();
      path(graticule);
      ctx.strokeStyle = "rgba(240, 240, 240, 0.07)";
      ctx.lineWidth = 0.6;
      ctx.stroke();

      // Arcos de varredura (radar)
      const sweep = ((now * 0.00018) % 1) * Math.PI * 2;
      const sweepGradient = ctx.createLinearGradient(
        cx,
        cy,
        cx + Math.cos(sweep) * radius,
        cy + Math.sin(sweep) * radius
      );
      sweepGradient.addColorStop(0, "rgba(52, 211, 153, 0)");
      sweepGradient.addColorStop(1, "rgba(52, 211, 153, 0.18)");
      ctx.strokeStyle = sweepGradient;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(sweep) * radius, cy + Math.sin(sweep) * radius);
      ctx.stroke();

      // Aeroportos/aeronaves reais
      const centerLon = -rotation[0];
      const centerLat = 16;
      const list = aircraftRef.current;
      for (let i = 0; i < list.length; i += 1) {
        const plane = list[i];
        if (geoDistance([plane.lon, plane.lat], [centerLon, centerLat]) > Math.PI / 2) continue;
        const projected = projection([plane.lon, plane.lat]);
        if (!projected) continue;
        const [x, y] = projected;
        const color = altitudeColor(plane.altitude);
        const isGround = plane.onGround;
        ctx.beginPath();
        ctx.fillStyle = color;
        ctx.globalAlpha = isGround ? 0.35 : 0.85;
        ctx.arc(x, y, isGround ? 1 : 1.7, 0, Math.PI * 2);
        ctx.fill();

        // Pequeno vetor de rumo nas aeronaves em voo mais próximas do centro
        if (!isGround && plane.heading != null && i % 7 === 0) {
          const rad = (plane.heading * Math.PI) / 180;
          ctx.globalAlpha = 0.6;
          ctx.strokeStyle = color;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + Math.sin(rad) * 4.5, y - Math.cos(rad) * 4.5);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      // Aura atmosférica + limbo
      const halo = ctx.createRadialGradient(cx, cy, radius * 0.9, cx, cy, radius * 1.22);
      halo.addColorStop(0, "rgba(240, 240, 240, 0.12)");
      halo.addColorStop(1, "rgba(240, 240, 240, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.22, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(240, 240, 240, 0.3)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();

      // Anel orbital tracejado
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.3);
      ctx.setLineDash([4, 8]);
      ctx.strokeStyle = "rgba(240, 240, 240, 0.14)";
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 1.16, radius * 0.4, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.restore();
    };

    const stop = startFrameLoop(render, {
      element: canvas,
      fps: profile.lowPower ? 20 : 30,
      rootMargin: "120px"
    });

    return () => {
      stopped = true;
      stop();
      tracker.stop();
    };
  }, [graticule, initialRotation, land]);

  return (
    <div className="flight-globe-shell" style={{ height }}>
      <canvas ref={canvasRef} className="flight-globe-canvas" aria-hidden="true" />
    </div>
  );
}

export default FlightGlobePreview;
