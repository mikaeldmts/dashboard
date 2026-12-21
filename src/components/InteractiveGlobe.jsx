import { useEffect, useMemo, useRef, useState } from "react";
import {
  geoArea,
  geoCentroid,
  geoCircle,
  geoContains,
  geoDistance,
  geoGraticule10,
  geoOrthographic,
  geoPath
} from "d3-geo";
import { feature as topoFeature, mesh as topoMesh } from "topojson-client";
import worldAtlas from "world-atlas/countries-110m.json";
import { Pause, Play, RotateCcw } from "lucide-react";
import {
  getCountryByIso,
  getCountryName,
  getCountryRegion,
  resolveCountryFromFeature,
  STRATEGIC_COUNTRY_COORDS
} from "../data/countryCatalog.js";
import { useI18n } from "../lib/i18n.jsx";
import { clockStamp, fingerprint, orbitalSubpoint } from "../lib/telemetry.js";
import { createSizeTracker, getPerfProfile, startFrameLoop } from "../lib/performance.js";

const DEFAULT_COUNTRY_FILL = "rgba(37, 37, 37, 0.92)";
const SELECTED_COUNTRY_FILL = "rgba(240, 240, 240, 0.42)";
const HOVERED_COUNTRY_FILL = "rgba(240, 240, 240, 0.28)";
const CONFLICT_FILL = "rgba(248, 113, 113, 0.19)";
const TECH_FILL = "rgba(240, 240, 240, 0.17)";
const HOT_COUNTRY_FILL = "rgba(52, 52, 52, 0.92)";

const DOMAIN_COLORS = {
  conflict: "#f87171",
  tech: "#d4d4d4",
  economy: "#fbbf24",
  climate: "#34d399",
  society: "#b0b0b0"
};

function clampLat(lat) {
  return Math.max(-72, Math.min(72, lat));
}

function normalizeLonDelta(delta) {
  let d = delta;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

export function InteractiveGlobe({
  selectedCountry,
  onSelectCountry,
  hotspots = [],
  quakes = [],
  eonet = [],
  activeDomainFilter = "all"
}) {
  const { t, lang } = useI18n();
  const containerRef = useRef(null);
  const canvasRef = useRef(null);

  const [hoveredCountry, setHoveredCountry] = useState(null);
  const [autoRotate, setAutoRotate] = useState(true);

  // Mutable animation state for 60fps loop without React re-renders
  const rotationRef = useRef([28, -14, 0]); // Initial view showing Atlantic / Americas / Europe / Africa
  const targetRotationRef = useRef(null);
  const dragStateRef = useRef({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startRot: [28, -14, 0],
    moved: false
  });
  const hoveredIdRef = useRef(null);
  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;

  const selectedRef = useRef(selectedCountry);
  selectedRef.current = selectedCountry;

  const dataOverlayRef = useRef({ hotspots, quakes, eonet, activeDomainFilter });
  dataOverlayRef.current = { hotspots, quakes, eonet, activeDomainFilter };

  const targetsRef = useRef([]);
  targetsRef.current = useMemo(() => {
    const list = [];
    hotspots.slice(0, 4).forEach((spot) => {
      list.push({
        lon: spot.lon,
        lat: spot.lat,
        tag: spot.iso2 || "FOCO",
        tone: DOMAIN_COLORS[spot.domain] || "#f0f0f0"
      });
    });
    quakes.slice(0, 3).forEach((quake) => {
      list.push({
        lon: quake.lon,
        lat: quake.lat,
        tag: `M${Number(quake.mag || 0).toFixed(1)}`,
        tone: quake.mag >= 5.5 ? "#f87171" : "#fbbf24"
      });
    });
    eonet.slice(0, 2).forEach((event) => {
      list.push({ lon: event.lon, lat: event.lat, tag: "EO", tone: "#34d399" });
    });
    return list.slice(0, 7);
  }, [hotspots, quakes, eonet]);

  const constellation = useMemo(
    () => [
      { id: "ORB-11", inclination: 51.6, node: 24, period: 54000, offset: 0.6 },
      { id: "ORB-24", inclination: 97.4, node: 161, period: 61500, offset: 2.4 },
      { id: "ORB-38", inclination: 28.5, node: 268, period: 47500, offset: 4.1 }
    ],
    []
  );

  const [acquisitionTick, setAcquisitionTick] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setAcquisitionTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Precompute world geometries once
  const worldGeo = useMemo(() => {
    const fc = topoFeature(worldAtlas, worldAtlas.objects.countries);
    const borders = topoMesh(worldAtlas, worldAtlas.objects.countries, (a, b) => a !== b);
    const graticule = geoGraticule10();

    const enrichedFeatures = fc.features
      .map((feat) => {
        const meta = resolveCountryFromFeature(feat);
        if (!meta || meta.iso2 === "AQ") return null;
        const strategic = meta.iso2 ? STRATEGIC_COUNTRY_COORDS[meta.iso2] : null;
        const rawCentroid = geoCentroid(feat);
        const centroid =
          strategic ||
          (Array.isArray(rawCentroid) && !Number.isNaN(rawCentroid[0]) ? rawCentroid : [0, 0]);
        const area = geoArea(feat);
        return {
          feature: feat,
          meta: {
            ...meta,
            lon: Number(centroid[0].toFixed(2)),
            lat: Number(centroid[1].toFixed(2))
          },
          area
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.area - b.area); // Smallest polygons tested first for enclaves

    const byIso2 = new Map();
    for (const item of enrichedFeatures) {
      if (item.meta.iso2) byIso2.set(item.meta.iso2, item);
    }

    return { enrichedFeatures, borders, graticule, byIso2 };
  }, []);

  // Fly smoothly to selectedCountry when it changes
  useEffect(() => {
    if (!selectedCountry) return;
    let lon = selectedCountry.lon;
    let lat = selectedCountry.lat;

    if ((lon == null || lat == null) && selectedCountry.iso2) {
      const found = worldGeo.byIso2.get(selectedCountry.iso2);
      if (found) {
        lon = found.meta.lon;
        lat = found.meta.lat;
      } else if (STRATEGIC_COUNTRY_COORDS[selectedCountry.iso2]) {
        [lon, lat] = STRATEGIC_COUNTRY_COORDS[selectedCountry.iso2];
      }
    }

    if (typeof lon === "number" && typeof lat === "number") {
      targetRotationRef.current = [-lon, clampLat(-lat), 0];
    }
  }, [selectedCountry, worldGeo]);

  // Hit test screen [x, y] -> country meta
  const hitTestCountry = (clientX, clientY) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const width = rect.width;
    const height = rect.height;
    const radius = Math.min(width, height) * 0.445;
    const cx = width / 2;
    const cy = height / 2;

    const dx = x - cx;
    const dy = y - cy;
    if (dx * dx + dy * dy > radius * radius) {
      return null;
    }

    const projection = geoOrthographic()
      .translate([cx, cy])
      .scale(radius)
      .rotate(rotationRef.current)
      .clipAngle(90);

    const coords = projection.invert([x, y]);
    if (!coords || Number.isNaN(coords[0]) || Number.isNaN(coords[1])) {
      return null;
    }

    for (const item of worldGeo.enrichedFeatures) {
      if (geoContains(item.feature, coords)) {
        return item.meta;
      }
    }

    // Gentle proximity fallback (<= 2.6 deg) for small islands / narrow territories
    let closest = null;
    let minRad = 0.045;
    for (const item of worldGeo.enrichedFeatures) {
      const dist = geoDistance(coords, [item.meta.lon, item.meta.lat]);
      if (dist < minRad) {
        minRad = dist;
        closest = item.meta;
      }
    }
    return closest;
  };

  // Loop de render do globo: fps e resolução acompanham o aparelho, e o
  // desenho para enquanto o globo está fora da tela ou a aba oculta.
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const profile = getPerfProfile();
    const size = createSizeTracker(container, { width: 520, height: 520 });

    // Projeção e caminho reaproveitados: criar um geoPath por quadro custa caro.
    const projection = geoOrthographic().clipAngle(90);
    const path = geoPath(projection, ctx);
    const satCircle = geoCircle();

    let gradients = { key: "", outer: null, ocean: null };
    let overlayCache = { hotspots: null, filter: null, map: new Map() };

    const renderFrame = (now, dt) => {
      // Update camera rotation
      if (!dragStateRef.current.active) {
        if (targetRotationRef.current) {
          const [curLon, curLat] = rotationRef.current;
          const [tgtLon, tgtLat] = targetRotationRef.current;
          const dLon = normalizeLonDelta(tgtLon - curLon);
          const dLat = tgtLat - curLat;

          if (Math.abs(dLon) < 0.15 && Math.abs(dLat) < 0.15) {
            rotationRef.current = [tgtLon, tgtLat, 0];
            targetRotationRef.current = null;
          } else {
            const ease = 1 - Math.pow(0.88, dt / 16.67);
            rotationRef.current = [curLon + dLon * ease, clampLat(curLat + dLat * ease), 0];
          }
        } else if (autoRotateRef.current && !selectedRef.current) {
          rotationRef.current = [
            ((rotationRef.current[0] + dt * 0.0045 + 180) % 360) - 180,
            rotationRef.current[1],
            0
          ];
        }
      }

      const dpr = Math.min(window.devicePixelRatio || 1, profile.dprCap);
      const measured = size.read();
      const width = Math.round(measured.width) || container.clientWidth || 520;
      const height = Math.round(measured.height) || container.clientHeight || 520;
      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2;
      const radius = Math.min(width, height) * 0.445;

      projection.translate([cx, cy]).scale(radius).rotate(rotationRef.current);

      const viewCenterForOrbit = [-rotationRef.current[0], -rotationRef.current[1]];
      const frontFacing = (lon, lat) =>
        geoDistance([lon, lat], viewCenterForOrbit) < Math.PI / 2 - 0.02;

      // Gradientes só mudam quando o globo é redimensionado.
      const gradientKey = `${Math.round(cx)}|${Math.round(cy)}|${Math.round(radius)}`;
      if (gradients.key !== gradientKey) {
        const outerHalo = ctx.createRadialGradient(cx, cy, radius * 0.88, cx, cy, radius * 1.16);
        outerHalo.addColorStop(0, "rgba(240, 240, 240, 0.18)");
        outerHalo.addColorStop(0.55, "rgba(240, 240, 240, 0.06)");
        outerHalo.addColorStop(1, "rgba(10, 10, 10, 0)");

        const oceanGrad = ctx.createRadialGradient(
          cx - radius * 0.3,
          cy - radius * 0.32,
          radius * 0.06,
          cx,
          cy,
          radius
        );
        oceanGrad.addColorStop(0, "#1a1a1a");
        oceanGrad.addColorStop(0.52, "#060606");
        oceanGrad.addColorStop(1, "#000000");

        gradients = { key: gradientKey, outer: outerHalo, ocean: oceanGrad };
      }

      // 1. Outer atmospheric scatter halo
      ctx.fillStyle = gradients.outer;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.16, 0, Math.PI * 2);
      ctx.fill();

      // 2. Deep ocean sphere
      ctx.fillStyle = gradients.ocean;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      // 3. Graticule meridians & parallels
      ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      path(worldGeo.graticule);
      ctx.stroke();

      // Build quick map of hotspot intensities for subtle country fill tinting
      const {
        hotspots: liveHotspots,
        quakes: liveQuakes,
        eonet: liveEonet,
        activeDomainFilter: filter
      } = dataOverlayRef.current;

      if (overlayCache.hotspots !== liveHotspots || overlayCache.filter !== filter) {
        const map = new Map();
        for (const h of liveHotspots) {
          if (filter !== "all" && h.domain !== filter) continue;
          map.set(h.iso2, h);
        }
        overlayCache = { hotspots: liveHotspots, filter, map };
      }
      const hotspotByIso = overlayCache.map;

      const activeSelectedIso = selectedRef.current?.iso2;
      const activeSelectedId = selectedRef.current?.id;
      const activeHoveredId = hoveredIdRef.current;

      // 4. Country polygons
      // Agrupados por cor: um `fill()` por grupo em vez de um por país
      // (eram ~170 chamadas de preenchimento por quadro).
      const fillBuckets = new Map();
      const outlined = [];
      for (const item of worldGeo.enrichedFeatures) {
        const isSelected =
          (activeSelectedIso && item.meta.iso2 === activeSelectedIso) ||
          (activeSelectedId && item.meta.id === activeSelectedId);
        const isHovered = activeHoveredId && item.meta.id === activeHoveredId;

        // Metade de trás do globo: o clip descartaria tudo, então nem projeta.
        if (
          !isSelected &&
          !isHovered &&
          geoDistance([item.meta.lon, item.meta.lat], viewCenterForOrbit) > Math.PI / 2 + 0.35
        ) {
          continue;
        }

        const hotspot = item.meta.iso2 ? hotspotByIso.get(item.meta.iso2) : null;

        let fill = DEFAULT_COUNTRY_FILL;
        if (isSelected) {
          fill = SELECTED_COUNTRY_FILL;
        } else if (isHovered) {
          fill = HOVERED_COUNTRY_FILL;
        } else if (hotspot) {
          fill =
            hotspot.domain === "conflict"
              ? CONFLICT_FILL
              : hotspot.domain === "tech"
                ? TECH_FILL
                : HOT_COUNTRY_FILL;
        }

        const bucket = fillBuckets.get(fill);
        if (bucket) bucket.push(item.feature);
        else fillBuckets.set(fill, [item.feature]);

        if (isSelected || isHovered) outlined.push({ feature: item.feature, isSelected });
      }

      for (const [fill, features] of fillBuckets) {
        ctx.beginPath();
        for (const feature of features) path(feature);
        ctx.fillStyle = fill;
        ctx.fill();
      }

      for (const item of outlined) {
        ctx.beginPath();
        path(item.feature);
        ctx.strokeStyle = item.isSelected ? "#cfcfcf" : "rgba(240, 240, 240, 0.75)";
        ctx.lineWidth = item.isSelected ? 1.5 : 1.1;
        ctx.stroke();
      }

      // 5. Internal country borders mesh
      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      path(worldGeo.borders);
      ctx.stroke();

      // Visible center in [lon, lat] for hemisphere culling
      const viewCenter = [-rotationRef.current[0], -rotationRef.current[1]];
      const isVisibleOnFront = (lon, lat) =>
        geoDistance([lon, lat], viewCenter) < Math.PI / 2 - 0.04;

      // 5b. Varredura raster de imageamento
      const sweepY = cy - radius + ((now * 0.026) % (radius * 2));
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();
      const sweepTrail = ctx.createLinearGradient(0, sweepY - 52, 0, sweepY);
      sweepTrail.addColorStop(0, "rgba(240, 240, 240, 0)");
      sweepTrail.addColorStop(0.74, "rgba(240, 240, 240, 0.045)");
      sweepTrail.addColorStop(1, "rgba(240, 240, 240, 0.14)");
      ctx.fillStyle = sweepTrail;
      ctx.fillRect(cx - radius, sweepY - 52, radius * 2, 52);
      ctx.fillStyle = "rgba(240, 240, 240, 0.42)";
      ctx.fillRect(cx - radius, sweepY, radius * 2, 1);
      ctx.restore();

      // 5c. Trajetórias orbitais, pegada de cobertura e enlace de downlink
      for (let s = 0; s < constellation.length; s += 1) {
        const sat = constellation[s];
        const nodeDrift = sat.node + (now / sat.period) * 2.6;

        ctx.strokeStyle = "rgba(240, 240, 240, 0.17)";
        ctx.lineWidth = 0.8;
        ctx.setLineDash([3, 5]);
        ctx.beginPath();
        let penDown = false;
        const trackSteps = profile.lowPower ? 72 : 120;
        for (let k = 0; k <= trackSteps; k += 1) {
          const [tlon, tlat] = orbitalSubpoint(
            sat.inclination,
            nodeDrift,
            (k / trackSteps) * Math.PI * 2
          );
          if (!frontFacing(tlon, tlat)) {
            penDown = false;
            continue;
          }
          const tpt = projection([tlon, tlat]);
          if (!tpt) {
            penDown = false;
            continue;
          }
          if (!penDown) {
            ctx.moveTo(tpt[0], tpt[1]);
            penDown = true;
          } else {
            ctx.lineTo(tpt[0], tpt[1]);
          }
        }
        ctx.stroke();
        ctx.setLineDash([]);

        const u = (now / sat.period) * Math.PI * 2 + sat.offset;
        const [slon, slat] = orbitalSubpoint(sat.inclination, nodeDrift, u);
        if (!frontFacing(slon, slat)) continue;
        const spt = projection([slon, slat]);
        if (!spt) continue;

        const footprint = satCircle.center([slon, slat]).radius(5.4 + (s % 3) * 1.4)();
        ctx.beginPath();
        path(footprint);
        ctx.strokeStyle = "rgba(52, 211, 153, 0.26)";
        ctx.lineWidth = 0.9;
        ctx.stroke();

        ctx.fillStyle = "rgba(52, 211, 153, 0.07)";
        ctx.fill();

        ctx.fillStyle = "#f0f0f0";
        ctx.beginPath();
        ctx.arc(spt[0], spt[1], 2.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "rgba(240, 240, 240, 0.5)";
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(spt[0], spt[1], 5.4 + Math.sin(now * 0.003 + s) * 1.2, 0, Math.PI * 2);
        ctx.stroke();

        if (s === 0) {
          let nearest = null;
          let nearestDistance = 0.9;
          for (const spot of liveHotspots) {
            const dist = geoDistance([slon, slat], [spot.lon, spot.lat]);
            if (dist < nearestDistance) {
              nearestDistance = dist;
              nearest = spot;
            }
          }
          if (nearest && frontFacing(nearest.lon, nearest.lat)) {
            const groundPoint = projection([nearest.lon, nearest.lat]);
            if (groundPoint) {
              ctx.strokeStyle = "rgba(240, 240, 240, 0.24)";
              ctx.lineWidth = 0.8;
              ctx.setLineDash([2, 4]);
              ctx.beginPath();
              ctx.moveTo(spt[0], spt[1]);
              ctx.lineTo(groundPoint[0], groundPoint[1]);
              ctx.stroke();
              ctx.setLineDash([]);
            }
          }
        }
      }

      // 6. Live NASA EONET natural markers
      if (filter === "all" || filter === "climate") {
        for (const ev of liveEonet.slice(0, 14)) {
          if (!isVisibleOnFront(ev.lon, ev.lat)) continue;
          const pt = projection([ev.lon, ev.lat]);
          if (!pt) continue;
          ctx.fillStyle = "rgba(52, 211, 153, 0.85)";
          ctx.beginPath();
          ctx.arc(pt[0], pt[1], 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 7. Live USGS Earthquakes M4.5+ (24h)
      if (filter === "all" || filter === "climate") {
        for (let i = 0; i < Math.min(liveQuakes.length, 18); i += 1) {
          const q = liveQuakes[i];
          if (!isVisibleOnFront(q.lon, q.lat)) continue;
          const pt = projection([q.lon, q.lat]);
          if (!pt) continue;

          const wave = ((now * 0.0012 + i * 0.21) % 1);
          const maxR = Math.max(7, (q.mag - 3.8) * 6.5);
          ctx.strokeStyle = q.mag >= 5.5 ? "rgba(248, 113, 113, 0.7)" : "rgba(251, 191, 36, 0.65)";
          ctx.globalAlpha = (1 - wave) * 0.75;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(pt[0], pt[1], 2.5 + wave * maxR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalAlpha = 0.92;
          ctx.fillStyle = q.mag >= 5.5 ? "#f87171" : "#fbbf24";
          ctx.beginPath();
          ctx.arc(pt[0], pt[1], q.mag >= 5.5 ? 3.1 : 2.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      // 8. Global News Hotspots beacons
      for (let i = 0; i < liveHotspots.length; i += 1) {
        const h = liveHotspots[i];
        if (filter !== "all" && h.domain !== filter) continue;
        if (!isVisibleOnFront(h.lon, h.lat)) continue;
        const pt = projection([h.lon, h.lat]);
        if (!pt) continue;

        const color = DOMAIN_COLORS[h.domain] || "#f0f0f0";
        const pulse = ((now * 0.0015 + i * 0.29) % 1);

        ctx.strokeStyle = color;
        ctx.globalAlpha = (1 - pulse) * 0.85;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], 4 + pulse * 15, 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = 1;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], 3.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], 1.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // 9. Target Reticle on Selected Country
      if (selectedRef.current) {
        const sel = selectedRef.current;
        const fallbackMeta = sel.iso2 ? worldGeo.byIso2.get(sel.iso2)?.meta : null;
        const lon = sel.lon ?? fallbackMeta?.lon;
        const lat = sel.lat ?? fallbackMeta?.lat;
        if (typeof lon === "number" && typeof lat === "number" && isVisibleOnFront(lon, lat)) {
          const pt = projection([lon, lat]);
          if (pt) {
            const [px, py] = pt;
            const ringR = 12 + Math.sin(now * 0.005) * 2;
            ctx.strokeStyle = "#cfcfcf";
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(px, py, ringR, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = "#d4d4d4";
            ctx.beginPath();
            ctx.arc(px, py, 3.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 9b. Retículos de aquisição pontual em pontos de interesse
      const acquisitionTargets = targetsRef.current;
      ctx.font = "8px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "left";
      for (let i = 0; i < acquisitionTargets.length; i += 1) {
        const target = acquisitionTargets[i];
        if (!frontFacing(target.lon, target.lat)) continue;
        const apt = projection([target.lon, target.lat]);
        if (!apt) continue;

        const cycle = (now * 0.00021 + fingerprint(i, 3) * 0.8) % 1;
        const alpha =
          cycle < 0.14 ? cycle / 0.14 : cycle > 0.88 ? (1 - cycle) / 0.12 : 1;
        if (alpha <= 0.03) continue;

        const opening = 5 + 4 * Math.sin(Math.min(1, cycle * 1.8) * Math.PI);
        const px = apt[0];
        const py = apt[1];
        ctx.strokeStyle = `rgba(240, 240, 240, ${(0.4 * alpha).toFixed(3)})`;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(px - opening, py - opening + 3);
        ctx.lineTo(px - opening, py - opening);
        ctx.lineTo(px - opening + 3, py - opening);
        ctx.moveTo(px + opening - 3, py - opening);
        ctx.lineTo(px + opening, py - opening);
        ctx.lineTo(px + opening, py - opening + 3);
        ctx.moveTo(px - opening, py + opening - 3);
        ctx.lineTo(px - opening, py + opening);
        ctx.lineTo(px - opening + 3, py + opening);
        ctx.moveTo(px + opening - 3, py + opening);
        ctx.lineTo(px + opening, py + opening);
        ctx.lineTo(px + opening, py + opening - 3);
        ctx.stroke();

        ctx.fillStyle = `rgba(240, 240, 240, ${(0.6 * alpha).toFixed(3)})`;
        ctx.fillText(target.tag, px + opening + 4, py - 1);
        ctx.fillStyle = `rgba(190, 190, 190, ${(0.34 * alpha).toFixed(3)})`;
        ctx.fillText(`${target.lat.toFixed(1)}° ${target.lon.toFixed(1)}°`, px + opening + 4, py + 8);
      }
      ctx.textAlign = "start";

      // 10. Crisp planetary rim stroke
      ctx.strokeStyle = "rgba(240, 240, 240, 0.34)";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    };

    const stopLoop = startFrameLoop(renderFrame, {
      element: canvas,
      fps: profile.globeFps
    });

    return () => {
      stopLoop();
      size.stop();
    };
  }, [worldGeo, constellation]);

  // Pointer interaction handlers (drag to rotate + click to select country)
  const handlePointerDown = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    targetRotationRef.current = null;
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startRot: [...rotationRef.current],
      moved: false
    };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events
    }
  };

  const handlePointerMove = (e) => {
    const drag = dragStateRef.current;
    if (drag.active && drag.pointerId === e.pointerId) {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (Math.hypot(dx, dy) > 5) {
        drag.moved = true;
      }
      const sensitivity = 0.32;
      rotationRef.current = [
        drag.startRot[0] + dx * sensitivity,
        clampLat(drag.startRot[1] - dy * sensitivity),
        0
      ];
      return;
    }

    // Hover hit-test on fine pointers
    if (e.pointerType === "mouse") {
      const hit = hitTestCountry(e.clientX, e.clientY);
      hoveredIdRef.current = hit?.id || null;
      setHoveredCountry((prev) => (prev?.id === hit?.id ? prev : hit));
    }
  };

  const handlePointerUp = (e) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;
    drag.active = false;

    if (!drag.moved) {
      const hit = hitTestCountry(e.clientX, e.clientY);
      if (hit && typeof onSelectCountry === "function") {
        onSelectCountry(hit);
      }
    }
  };

  const handlePointerLeave = () => {
    hoveredIdRef.current = null;
    setHoveredCountry(null);
  };

  const handleResetGlobe = () => {
    targetRotationRef.current = [28, -14, 0];
    if (selectedCountry && typeof onSelectCountry === "function") {
      onSelectCountry(null);
    }
  };

  return (
    <div className="globe-card">
      <div className="globe-topbar">
        <div>
          <span className="globe-kicker">{t("globe.kicker")}</span>
          <h2 className="globe-title">{t("globe.title")}</h2>
        </div>

        <div className="globe-controls">
          <span className="globe-acquisition-chip" title={t("globe.orbitTitle")}>
            <i />
            <span>{t("globe.activeAcquisition")}</span>
            <em>{clockStamp(new Date(acquisitionTick))}</em>
          </span>

          <button
            type="button"
            className="globe-ctrl-btn"
            onClick={() => setAutoRotate((v) => !v)}
            title={autoRotate ? t("globe.pauseRotation") : t("globe.startRotation")}
            aria-label={autoRotate ? t("globe.pauseRotation") : t("globe.startRotation")}
          >
            {autoRotate ? <Pause size={14} /> : <Play size={14} />}
            <span>{autoRotate ? t("globe.pauseSpin") : t("globe.spin")}</span>
          </button>

          <button
            type="button"
            className="globe-ctrl-btn"
            onClick={handleResetGlobe}
            title={t("globe.centerTitle")}
            aria-label={t("globe.centerTitle")}
          >
            <RotateCcw size={14} />
            <span>Global</span>
          </button>
        </div>
      </div>

      <div ref={containerRef} className="globe-canvas-stage">
        <canvas
          ref={canvasRef}
          id="interactive-world-globe"
          className={`globe-canvas ${hoveredCountry ? "is-hovering-country" : ""}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          aria-label={t("globe.canvasAria")}
        />

        <div className="globe-telemetry-hud" aria-hidden="true">
          <div>
            <span>PASS</span>
            <strong>{String(11 + constellation.length).padStart(3, "0")}</strong>
          </div>
          <div>
            <span>SCAN</span>
            <strong>{128 + (Math.floor(acquisitionTick / 1000) % 7)} Hz</strong>
          </div>
          <div>
            <span>LOCK</span>
            <strong>{String(targetsRef.current.length).padStart(2, "0")}/07</strong>
          </div>
        </div>

        {/* Floating Country Readout HUD */}
        <div className="globe-hud-bottom">
          {hoveredCountry ? (
            <div className="globe-hover-pill">
              <span className="globe-flag">{hoveredCountry.flag}</span>
              <div>
                <strong>{getCountryName(hoveredCountry, lang)}</strong>
                <span>
                  {t("globe.hoverHint", { region: getCountryRegion(hoveredCountry, lang) })}
                </span>
              </div>
            </div>
          ) : selectedCountry ? (
            <div className="globe-hover-pill is-selected">
              <span className="globe-flag">{selectedCountry.flag}</span>
              <div>
                <strong>{getCountryName(selectedCountry, lang)}</strong>
                <span>
                  {t("globe.selectedHint", { region: getCountryRegion(selectedCountry, lang) })}
                </span>
              </div>
            </div>
          ) : (
            <div className="globe-hint-pill">{t("globe.dragHint")}</div>
          )}
        </div>
      </div>

      {/* Legend + Quick Active Hotspots */}
      <div className="globe-footer">
        <div className="globe-legend" aria-label={t("globe.legendAria")}>
          <span>
            <i style={{ background: "#f87171" }} /> {t("globe.legendConflict")}
          </span>
          <span>
            <i style={{ background: "#d4d4d4" }} /> {t("globe.legendTech")}
          </span>
          <span>
            <i style={{ background: "#fbbf24" }} /> {t("globe.legendEconomy")}
          </span>
          <span>
            <i style={{ background: "#34d399" }} /> {t("globe.legendClimate")}
          </span>
        </div>

        {hotspots.length > 0 && (
          <div className="globe-hotspots-strip" aria-label={t("globe.hotspotsAria")}>
            {hotspots.slice(0, 6).map((h) => {
              const countryMeta = getCountryByIso(h.iso2);
              if (!countryMeta) return null;
              const isSelected = selectedCountry?.iso2 === h.iso2;
              return (
                <button
                  key={h.iso2}
                  type="button"
                  className={`hotspot-chip ${isSelected ? "active" : ""}`}
                  onClick={() =>
                    onSelectCountry({
                      ...countryMeta,
                      lon: h.lon,
                      lat: h.lat
                    })
                  }
                >
                  <span>{countryMeta.flag}</span>
                  <span>{getCountryName(countryMeta, lang)}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default InteractiveGlobe;
