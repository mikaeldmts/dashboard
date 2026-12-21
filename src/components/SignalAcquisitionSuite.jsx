import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Activity, Globe2, Sparkles, TrendingUp } from "lucide-react";
import {
  clockStamp,
  drift,
  fingerprint,
  hexToRgba,
  lookAngles,
  orbitalSubpoint,
  seedOf,
  clamp
} from "../lib/telemetry.js";
import { useOrganicLoop, useOrganicRows, useOrganicValue } from "../lib/organic.js";
import { createSizeTracker, getPerfProfile, startFrameLoop } from "../lib/performance.js";
import { useI18n } from "../lib/i18n.jsx";

const TONE = {
  conflict: "#f87171",
  economy: "#fbbf24",
  tech: "#d4d4d4",
  climate: "#34d399",
  society: "#b0b0b0"
};

const DOMAIN_KEYS = ["conflict", "economy", "tech", "climate", "society"];
const DOMAIN_TAG = {
  conflict: "GEO",
  economy: "ECO",
  tech: "TEC",
  climate: "CLI",
  society: "SOC"
};

const BAND_PLAN = [
  ["VLF", "#f87171"],
  ["LF", "#f0f0f0"],
  ["MF", "#d4d4d4"],
  ["HF", "#fbbf24"],
  ["VHF", "#34d399"],
  ["UHF", "#d4d4d4"],
  ["SHF", "#fbbf24"],
  ["EHF", "#f87171"]
];

const SPECTRAL_CHANNELS = BAND_PLAN.flatMap(([band, tone], group) =>
  [0, 1].map((slot) => ({
    id: `CH-${String(group * 2 + slot + 1).padStart(2, "0")}`,
    band,
    tone,
    center: 0.062 + group * 0.116 + slot * 0.051,
    width: 0.019 + fingerprint(group * 7 + slot, 3) * 0.021,
    gain: 0.46 + fingerprint(group * 13 + slot, 9) * 0.6
  }))
);

const PIPELINE_STAGES = [
  { id: "ingest" },
  { id: "normalize" },
  { id: "entities" },
  { id: "correlate" },
  { id: "fuse" }
];

function shortSource(name = "") {
  const clean = String(name).replace(/\s+/g, " ").trim();
  if (clean.length <= 15) return clean;
  return `${clean.slice(0, 14)}.`;
}

function buildStreamLines({ articles = [], hotspots = [], quakes = [], eonet = [], tensionIndex = 60, t }) {
  const lines = [];

  articles.slice(0, 9).forEach((article) => {
    lines.push({
      tag: "INGEST",
      tone: TONE[article.domain] || TONE.society,
      text: `${article.source} · ${article.title}`
    });
  });

  quakes.slice(0, 4).forEach((quake) => {
    lines.push({
      tag: "GEOFONE",
      tone: quake.mag >= 5.5 ? "#f87171" : "#fbbf24",
      text: `USGS M${Number(quake.mag || 0).toFixed(1)} · ${quake.place}`
    });
  });

  hotspots.slice(0, 5).forEach((spot) => {
    lines.push({
      tag: "TRILHA",
      tone: TONE[spot.domain] || TONE.tech,
      text: t("signal.track.mentions", {
        iso: spot.iso2,
        mentions: spot.mentions,
        intensity: spot.intensity,
        headline: spot.leadHeadline || t("signal.track.aggregated")
      })
    });
  });

  eonet.slice(0, 3).forEach((event) => {
    lines.push({
      tag: "ORBITAL",
      tone: "#34d399",
      text: `${event.category || t("signal.event")} · ${event.title}`
    });
  });

  lines.push({
    tag: t("signal.stage.fuse").toUpperCase(),
    tone: "#d4d4d4",
    text: t("signal.fusion.normalized", {
      articles: articles.length,
      hotspots: hotspots.length,
      tension: tensionIndex
    })
  });
  lines.push({
    tag: "AGENTE",
    tone: "#d4d4d4",
    text: t("signal.fusion.hypothesis", {
      confidence: Math.min(97, 62 + Math.round(tensionIndex * 0.3))
    })
  });
  lines.push({
    tag: t("world.brief.index"),
    tone: "#fbbf24",
    text: t("signal.fusion.recalibration", {
      deviation: (0.12 + (tensionIndex % 7) * 0.03).toFixed(2)
    })
  });

  return lines;
}

function hexToRgbaSafe(tone, alpha) {
  return hexToRgba(tone || "#d4d4d4", clamp(alpha, 0, 1));
}

/* ------------------------------------------------------------------ */
/* Array espectral — cascata contínua de aquisição por canal           */
/* ------------------------------------------------------------------ */

function SpectralArray({ seedBase }) {
  const { t } = useI18n();
  const canvasRef = useRef(null);
  // Cada canal tem o próprio relógio: as barras não sobem em uníssono.
  const levels = useOrganicRows(
    SPECTRAL_CHANNELS.length,
    { baseMs: 880, spread: 0.55, seed: seedBase + 3 },
    (index, now) => {
      const channel = SPECTRAL_CHANNELS[index];
      const base = drift(seedBase + index * 37, now, 0.00085 + index * 0.000013, index);
      const burst =
        fingerprint(Math.floor((now + index * 197) / 1300) + index * 11, 5) > 0.9 ? 0.22 : 0;
      const level = clamp(base * 0.78 + 0.16 + burst, 0.04, 1);
      return { ...channel, level, db: Math.round(-96 + level * 58) };
    }
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;
    const buffer = document.createElement("canvas");
    const bctx = buffer.getContext("2d");
    const profile = getPerfProfile();
    const size = createSizeTracker(canvas, { width: 320, height: 186 });
    let lastPush = 0;
    let width = 0;
    let height = 0;
    let fade = null;
    let fadeKey = "";

    // Amplitude de cada canal: uma vez por linha, não a cada pixel.
    const channelPeaks = SPECTRAL_CHANNELS.map(() => 0.5);

    const pushRow = (now) => {
      const w = buffer.width;
      const h = buffer.height;
      if (w < 4 || h < 4) return;
      bctx.drawImage(buffer, 0, 1, w, h - 1, 0, 0, w, h - 1);
      bctx.fillStyle = "#080808";
      bctx.fillRect(0, 0, w, 1);

      for (let i = 0; i < SPECTRAL_CHANNELS.length; i += 1) {
        channelPeaks[i] =
          0.3 + 0.7 * drift(seedBase + i * 131, now, 0.0004 + i * 0.000012, i);
      }

      for (let x = 0; x < w; x += 2) {
        const freq = x / w;
        let peak = 0;
        let strongest = null;
        for (let i = 0; i < SPECTRAL_CHANNELS.length; i += 1) {
          const channel = SPECTRAL_CHANNELS[i];
          const offset = (freq - channel.center) / channel.width;
          if (offset < -2 || offset > 2) continue;
          const amplitude = Math.exp(-offset * offset) * channelPeaks[i] * channel.gain;
          if (amplitude > peak) {
            peak = amplitude;
            strongest = channel;
          }
        }
        if (peak < 0.055 || !strongest) continue;
        bctx.fillStyle = hexToRgbaSafe(strongest.tone, 0.08 + peak * 0.82);
        bctx.fillRect(x, 0, 2, 1);
      }
    };

    const rowMs = profile.lowPower ? 56 : 44;

    const frame = (now) => {
      const measured = size.read();
      const cssWidth = Math.max(180, Math.round(measured.width));
      const cssHeight = Math.max(80, Math.round(measured.height));

      if (width !== cssWidth || height !== cssHeight) {
        width = cssWidth;
        height = cssHeight;
        buffer.width = cssWidth;
        buffer.height = cssHeight;
        bctx.fillStyle = "#080808";
        bctx.fillRect(0, 0, buffer.width, buffer.height);
      }

      const dpr = Math.min(window.devicePixelRatio || 1, profile.dprCap);
      const targetW = Math.round(cssWidth * dpr);
      const targetH = Math.round(cssHeight * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      if (now - lastPush >= rowMs) {
        lastPush = now;
        pushRow(now);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssWidth, cssHeight);
      ctx.drawImage(buffer, 0, 0, cssWidth, cssHeight);

      // Máscaras de leitura: fading inferior + régua de frequência
      const key = `${cssWidth}x${cssHeight}`;
      if (fadeKey !== key) {
        fade = ctx.createLinearGradient(0, cssHeight * 0.55, 0, cssHeight);
        fade.addColorStop(0, "rgba(8, 8, 8, 0)");
        fade.addColorStop(1, "rgba(8, 8, 8, 0.92)");
        fadeKey = key;
      }
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, cssWidth, cssHeight);

      ctx.strokeStyle = "rgba(240, 240, 240, 0.08)";
      ctx.lineWidth = 1;
      for (let i = 1; i < 8; i += 1) {
        const x = (cssWidth / 8) * i;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, cssHeight);
        ctx.stroke();
      }

      ctx.strokeStyle = "rgba(240, 240, 240, 0.16)";
      ctx.beginPath();
      ctx.moveTo(0, 0.5);
      ctx.lineTo(cssWidth, 0.5);
      ctx.stroke();
    };

    const stopLoop = startFrameLoop(frame, { element: canvas, fps: profile.canvasFps });
    return () => {
      stopLoop();
      size.stop();
    };
  }, [seedBase]);

  return (
    <article className="signal-card signal-card--spectral">
      <div className="signal-card-head">
        <div>
          <span className="world-card-kicker">{t("signal.spectral.kicker")}</span>
          <h3>{t("signal.spectral.title")}</h3>
        </div>
        <Activity size={16} className="world-card-icon" aria-hidden="true" />
      </div>

      <div className="signal-spectral-body">
        <div className="signal-spectral-canvas">
          <canvas ref={canvasRef} aria-label={t("signal.spectral.aria")} />
          <div className="signal-spectral-scale" aria-hidden="true">
            <span>0.4 GHz</span>
            <span>1.8 GHz</span>
            <span>3.6 GHz</span>
            <span>5.2 GHz</span>
          </div>
        </div>

        <div className="signal-channel-list" role="list">
          {levels.map((channel) => (
            <div key={channel.id} className="signal-channel-row" role="listitem">
              <span className="signal-channel-id">{channel.id}</span>
              <span className="signal-channel-band" style={{ color: channel.tone }}>
                {channel.band}
              </span>
              <span className="signal-channel-track">
                <i
                  style={{
                    width: `${Math.round(channel.level * 100)}%`,
                    background: channel.tone
                  }}
                />
              </span>
              <span className="signal-channel-db">{channel.db}</span>
            </div>
          ))}
        </div>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* Cadeia de fusão — estágios de processamento e rastro de decisão     */
/* ------------------------------------------------------------------ */

function FusionPipeline({ seedBase, lines, throughput }) {
  const { t, lang } = useI18n();
  const stages = useOrganicRows(
    PIPELINE_STAGES.length,
    { baseMs: 780, spread: 0.5, seed: seedBase + 41 },
    (index, now) => {
      const stage = PIPELINE_STAGES[index];
      const load = clamp(
        0.22 + 0.72 * drift(seedBase + index * 71, now, 0.0012, index),
        0.08,
        0.98
      );
      return {
        ...stage,
        load,
        processed: Math.round((throughput * (0.4 + load)) / 8),
        latency: Math.round(3 + 44 * drift(seedBase + index * 29, now, 0.0016, index + 9))
      };
    }
  );

  const [stream, setStream] = useState(() => lines.slice(0, 5));
  const linesRef = useRef(lines);
  linesRef.current = lines;
  const cursorRef = useRef(5);

  // O rastro de decisão chega em rajadas, nunca em intervalos redondos.
  useOrganicLoop(
    (now) => {
      const source = linesRef.current;
      if (!source.length) return;
      const cursor = cursorRef.current % source.length;
      cursorRef.current += 1;
      setStream((prev) => [{ ...source[cursor], at: now }, ...prev].slice(0, 5));
    },
    { baseMs: 2400, spread: 0.62, seed: seedBase + 7, enabled: lines.length > 0 }
  );

  return (
    <article className="signal-card">
      <div className="signal-card-head">
        <div>
          <span className="world-card-kicker">{t("signal.fusion.kicker")}</span>
          <h3>{t("signal.fusion.title")}</h3>
        </div>
        <Sparkles size={16} className="world-card-icon" aria-hidden="true" />
      </div>

      <div className="fusion-stages">
        {stages.map((stage, index) => (
          <div
            key={stage.id}
            className={`fusion-stage ${index === stages.length - 1 ? "is-terminal" : ""}`}
          >
            <span className="fusion-stage-dot" />
            <div className="fusion-stage-meta">
              <strong>{t(`signal.stage.${stage.id}`)}</strong>
              <small>{t(`signal.stage.${stage.id}Meta`)}</small>
            </div>
            <div className="fusion-stage-track">
              <i style={{ width: `${Math.round(stage.load * 100)}%` }} />
            </div>
            <span className="fusion-stage-readout">
              {stage.latency}ms
              <em>{stage.processed.toLocaleString(lang === "en" ? "en-US" : "pt-BR")}</em>
            </span>
          </div>
        ))}
      </div>

      <div className="fusion-log">
        <div className="fusion-log-head">
          <span>{t("signal.fusion.trail")}</span>
          <span className="fusion-log-live">
            <i />
            streaming
          </span>
        </div>

        <ul className="fusion-log-list">
          {stream.map((line, index) => (
            <li key={`${line.tag}-${line.at || index}-${index}`} className="fusion-log-row">
              <span className="fusion-log-time">{clockStamp(new Date(line.at || Date.now()))}</span>
              <span className="fusion-log-tag" style={{ color: line.tone }}>
                {line.tag}
              </span>
              <span className="fusion-log-text">{line.text}</span>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* Matriz de corroboração — convergência entre fontes e domínios       */
/* ------------------------------------------------------------------ */

function CorroborationMatrix({ seedBase, sources, breakdown }) {
  const { t, lang } = useI18n();
  const matrix = useOrganicRows(
    sources.length,
    { baseMs: 1450, spread: 0.5, seed: seedBase + 97 },
    (row, now) => {
      const source = sources[row];
      return DOMAIN_KEYS.map((key, col) => {
        const seed = seedOf(source) + row * 17 + col * 31;
        const weight = (breakdown.find((item) => item.key === key)?.share || 18) / 100;
        return Math.round(6 + 92 * drift(seed, now, 0.0009, row * 5 + col) * (0.68 + weight));
      });
    }
  );

  const [scanCol, setScanCol] = useState(0);

  // A varredura pula colunas de forma irregular, como um feixe realinhando.
  useOrganicLoop(
    () => {
      setScanCol((prev) => {
        const next = Math.floor(Math.random() * (DOMAIN_KEYS.length - 1));
        return next >= prev ? next + 1 : next;
      });
    },
    { baseMs: 1250, spread: 0.65, seed: seedBase + 131, enabled: sources.length > 0 }
  );

  const convergence = useMemo(() => {
    if (!matrix.length) return 0;
    const rows = matrix.map((row) => Math.max(...row));
    return Math.round(rows.reduce((sum, value) => sum + value, 0) / rows.length);
  }, [matrix]);

  return (
    <article className="signal-card">
      <div className="signal-card-head">
        <div>
          <span className="world-card-kicker">{t("signal.corro.kicker")}</span>
          <h3>{t("signal.corro.title")}</h3>
        </div>
        <TrendingUp size={16} className="world-card-icon" aria-hidden="true" />
      </div>

      <div className="corro-grid" style={{ "--corro-cols": DOMAIN_KEYS.length }}>
        <span className="corro-corner">{t("signal.corro.source")}</span>
        {DOMAIN_KEYS.map((key) => (
          <span key={key} className="corro-col-head" style={{ color: TONE[key] }}>
            {t(`chart.axis.${key}.short`)}
          </span>
        ))}

        {sources.map((source, row) => (
          <Fragment key={`${source}-${row}`}>
            <span className="corro-row-head" title={source}>
              {shortSource(source)}
            </span>
            {(matrix[row] || []).map((value, col) => (
              <span
                key={col}
                className={`corro-cell ${scanCol === col ? "is-scanning" : ""}`}
                style={{ background: hexToRgbaSafe(TONE[DOMAIN_KEYS[col]], 0.05 + (value / 100) * 0.62) }}
                title={`${source} · ${DOMAIN_KEYS[col]} · ${value}`}
              />
            ))}
          </Fragment>
        ))}
      </div>

      <div className="corro-footer">
        <span>
          {t("signal.corro.average")} <strong>{convergence}%</strong>
        </span>
        <span>
          {t("signal.corro.samples")}{" "}
          <strong>
            {(sources.length * DOMAIN_KEYS.length * 7).toLocaleString(
              lang === "en" ? "en-US" : "pt-BR"
            )}
          </strong>
        </span>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* Geometria orbital — janela de visada da estação de solo             */
/* ------------------------------------------------------------------ */

function OrbitalAcquisition({ seedBase, site }) {
  const { t } = useI18n();
  const canvasRef = useRef(null);
  const siteLon = site?.lon ?? -46.63;
  const siteLat = site?.lat ?? -23.55;

  const constellation = useMemo(
    () => [
      { id: "ORB-11", inclination: 51.6, node: 24, period: 54_000, offset: 0.6 },
      { id: "ORB-24", inclination: 97.4, node: 161, period: 61_500, offset: 2.4 },
      { id: "ORB-38", inclination: 28.5, node: 268, period: 47_500, offset: 4.1 }
    ],
    []
  );

  const readout = useOrganicValue(
    { baseMs: 620, spread: 0.5, seed: seedBase + 53 },
    (now) => {
      const satellites = constellation.map((sat) => {
        const u = (now / sat.period) * Math.PI * 2 + sat.offset;
        const [lon, lat] = orbitalSubpoint(sat.inclination, sat.node, u);
        const look = lookAngles(siteLon, siteLat, lon, lat);
        return { ...sat, lon, lat, ...look };
      });
      const tracked = satellites.reduce((best, sat) =>
        sat.elevation > best.elevation ? sat : best
      );
      return { satellites, tracked };
    }
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;
    const profile = getPerfProfile();
    const size = createSizeTracker(canvas, { width: 240, height: 240 });
    const steps = profile.orbitSteps;

    const frame = (now) => {
      const measured = size.read();
      const cssWidth = Math.max(160, Math.round(measured.width));
      const cssHeight = Math.max(160, Math.round(measured.height));
      const dpr = Math.min(window.devicePixelRatio || 1, profile.dprCap);
      if (canvas.width !== Math.round(cssWidth * dpr) || canvas.height !== Math.round(cssHeight * dpr)) {
        canvas.width = Math.round(cssWidth * dpr);
        canvas.height = Math.round(cssHeight * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssWidth, cssHeight);

      const cx = cssWidth / 2;
      const cy = cssHeight / 2;
      const radius = Math.min(cssWidth, cssHeight) / 2 - 14;

      ctx.strokeStyle = "rgba(240, 240, 240, 0.14)";
      ctx.lineWidth = 1;
      [1, 0.66, 0.33].forEach((scale) => {
        ctx.beginPath();
        ctx.arc(cx, cy, radius * scale, 0, Math.PI * 2);
        ctx.stroke();
      });

      ctx.strokeStyle = "rgba(240, 240, 240, 0.08)";
      for (let angle = 0; angle < 360; angle += 30) {
        const rad = (angle * Math.PI) / 180;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.sin(rad) * radius, cy - Math.cos(rad) * radius);
        ctx.stroke();
      }

      ctx.fillStyle = "rgba(200, 200, 200, 0.45)";
      ctx.font = "9px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "center";
      ctx.fillText("N", cx, cy - radius - 3);
      ctx.fillText("S", cx, cy + radius + 10);
      ctx.textAlign = "left";
      ctx.fillText("E", cx + radius + 3, cy + 3);
      ctx.textAlign = "right";
      ctx.fillText("W", cx - radius - 3, cy + 3);
      ctx.textAlign = "left";

      constellation.forEach((sat, index) => {
        ctx.strokeStyle = hexToRgbaSafe(["#f0f0f0", "#34d399", "#fbbf24"][index], 0.4);
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        let drawing = false;
        for (let step = 0; step <= steps; step += 1) {
          const u = (step / steps) * Math.PI * 2 + (now / sat.period) * Math.PI * 2 + sat.offset;
          const [lon, lat] = orbitalSubpoint(sat.inclination, sat.node, u);
          const look = lookAngles(siteLon, siteLat, lon, lat);
          if (look.elevation < 1) {
            drawing = false;
            continue;
          }
          const radial = radius * (1 - look.elevation / 90);
          const rad = (look.azimuth * Math.PI) / 180;
          const px = cx + Math.sin(rad) * radial;
          const py = cy - Math.cos(rad) * radial;
          if (!drawing) {
            ctx.moveTo(px, py);
            drawing = true;
          } else {
            ctx.lineTo(px, py);
          }
        }
        ctx.stroke();
      });

      const current = constellation.map((sat) => {
        const u = (now / sat.period) * Math.PI * 2 + sat.offset;
        const [lon, lat] = orbitalSubpoint(sat.inclination, sat.node, u);
        return { sat, ...lookAngles(siteLon, siteLat, lon, lat) };
      });

      current.forEach((entry, index) => {
        if (entry.elevation < 0) return;
        const radial = radius * (1 - entry.elevation / 90);
        const rad = (entry.azimuth * Math.PI) / 180;
        const px = cx + Math.sin(rad) * radial;
        const py = cy - Math.cos(rad) * radial;
        const tone = ["#f0f0f0", "#34d399", "#fbbf24"][index];
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.004 + index);

        ctx.strokeStyle = hexToRgbaSafe(tone, 0.24 + pulse * 0.4);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(px, py, 5 + pulse * 5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = tone;
        ctx.beginPath();
        ctx.arc(px, py, 2.6, 0, Math.PI * 2);
        ctx.fill();
      });
    };

    const stopLoop = startFrameLoop(frame, { element: canvas, fps: profile.canvasFps });
    return () => {
      stopLoop();
      size.stop();
    };
  }, [constellation, siteLat, siteLon]);

  const tracked = readout.tracked;
  const visible = readout.satellites.filter((sat) => sat.elevation > 0);
  const linkTone = tracked.elevation > 24 ? "#34d399" : tracked.elevation > 0 ? "#fbbf24" : "#f87171";

  return (
    <article className="signal-card">
      <div className="signal-card-head">
        <div>
          <span className="world-card-kicker">{t("signal.orbital.kicker")}</span>
          <h3>{t("signal.orbital.title")}</h3>
        </div>
        <Globe2 size={16} className="world-card-icon" aria-hidden="true" />
      </div>

      <div className="orbital-body">
        <div className="orbital-plot">
          <canvas ref={canvasRef} aria-label={t("signal.orbital.aria")} />
        </div>

        <div className="orbital-readouts">
          <div className="orbital-readout">
            <span>{t("signal.orbital.target")}</span>
            <strong>{tracked.id}</strong>
            <small>{t("signal.orbital.inSight", { count: visible.length })}</small>
          </div>
          <div className="orbital-readout">
            <span>{t("signal.orbital.elevation")}</span>
            <strong style={{ color: linkTone }}>
              {tracked.elevation.toFixed(1)}°
            </strong>
            <small>{t("signal.orbital.azimuth", { value: tracked.azimuth.toFixed(0) })}</small>
          </div>
          <div className="orbital-readout">
            <span>SLANT RANGE</span>
            <strong>{tracked.range.toFixed(0)} km</strong>
            <small>altitude 550 km</small>
          </div>
          <div className="orbital-readout">
            <span>DOWNLINK</span>
            <strong>{Math.round(120 + Math.max(0, tracked.elevation) * 9.4)} Mbps</strong>
            <small>
              {t("signal.orbital.station", {
                cycle: String(Math.floor(seedBase / 1000) % 900 + 100)
              })}
            </small>
          </div>
        </div>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* Faixa de captação — fluxo contínuo no topo da página                 */
/* ------------------------------------------------------------------ */

export function LiveIngestRail({ articles = [], stats, updatedAt }) {
  const { t, lang } = useI18n();
  const canvasRef = useRef(null);
  const seedBase = useMemo(() => seedOf(updatedAt || "world-pulse"), [updatedAt]);
  const historyRef = useRef([]);

  const metrics = useOrganicValue(
    { baseMs: 920, spread: 0.45, seed: seedBase + 61 },
    (now) => {
      const rate = 240 + drift(seedBase, now, 0.0012, 3) * 1120;
      const value = Math.round(rate);
      const history = historyRef.current;
      history.push(value);
      if (history.length > 96) history.shift();
      return {
        rate: value,
        queue: Math.round(18 + drift(seedBase, now, 0.0018, 7) * 84),
        sources: 34 + Math.round(drift(seedBase, now, 0.0005, 11) * 22),
        latency: Math.round(42 + drift(seedBase, now, 0.0021, 5) * 96),
        uptime: 99.4 + drift(seedBase, now, 0.0003, 13) * 0.6
      };
    }
  );

  const feed = useMemo(() => {
    const items = [];
    articles.slice(0, 6).forEach((article) => {
      items.push(`${article.source} → ${article.title}`);
    });
    if (stats?.quakes24h) items.push(t("signal.rail.usgs", { count: stats.quakes24h }));
    if (stats?.activeNaturalEvents) {
      items.push(t("signal.rail.nasa", { count: stats.activeNaturalEvents }));
    }
    if (stats?.monidSignals) {
      items.push(
        t("signal.rail.monid", {
          signals: stats.monidSignals,
          sections: stats.monidSections || 0
        })
      );
    }
    items.push(t("signal.rail.sources", { count: metrics.sources }));
    items.push(
      t("signal.rail.index", { stamp: clockStamp(new Date(updatedAt || Date.now())) })
    );
    return items.length ? items : [t("signal.rail.waiting")];
  }, [articles, stats, metrics.sources, updatedAt, t]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;
    const profile = getPerfProfile();
    const size = createSizeTracker(canvas, { width: 120, height: 28 });
    let fill = null;
    let fillKey = "";

    const frame = () => {
      const measured = size.read();
      const cssWidth = Math.max(120, Math.round(measured.width));
      const cssHeight = Math.max(24, Math.round(measured.height));
      const dpr = Math.min(window.devicePixelRatio || 1, profile.dprCap);
      if (canvas.width !== Math.round(cssWidth * dpr) || canvas.height !== Math.round(cssHeight * dpr)) {
        canvas.width = Math.round(cssWidth * dpr);
        canvas.height = Math.round(cssHeight * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssWidth, cssHeight);

      const data = historyRef.current;
      if (data.length < 2) return;

      const max = Math.max(...data);
      const min = Math.min(...data);
      const span = Math.max(1, max - min);

      ctx.beginPath();
      data.forEach((value, index) => {
        const x = (index / (data.length - 1)) * cssWidth;
        const y = cssHeight - 3 - ((value - min) / span) * (cssHeight - 8);
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = "rgba(240, 240, 240, 0.72)";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.lineTo(cssWidth, cssHeight);
      ctx.lineTo(0, cssHeight);
      ctx.closePath();
      const key = `${cssWidth}x${cssHeight}`;
      if (fillKey !== key) {
        fill = ctx.createLinearGradient(0, 0, 0, cssHeight);
        fill.addColorStop(0, "rgba(240, 240, 240, 0.22)");
        fill.addColorStop(1, "rgba(240, 240, 240, 0)");
        fillKey = key;
      }
      ctx.fillStyle = fill;
      ctx.fill();
    };

    const stopLoop = startFrameLoop(frame, { element: canvas, fps: profile.sparkFps });
    return () => {
      stopLoop();
      size.stop();
    };
  }, []);

  return (
    <section className="ingest-rail" aria-label={t("signal.rail.aria")}>
      <div className="ingest-rail-label">
        <span className="signal-live-dot" />
        <span>{t("signal.rail.live")}</span>
      </div>

      <div className="ingest-metric">
        <span>{t("signal.rail.rate")}</span>
        <strong>{metrics.rate.toLocaleString(lang === "en" ? "en-US" : "pt-BR")}/s</strong>
      </div>
      <div className="ingest-metric">
        <span>{t("signal.rail.queue")}</span>
        <strong>{metrics.queue}</strong>
      </div>
      <div className="ingest-metric">
        <span>{t("signal.rail.sourcesLabel")}</span>
        <strong>{metrics.sources}</strong>
      </div>
      <div className="ingest-metric">
        <span>{t("signal.rail.latency")}</span>
        <strong>{metrics.latency}ms</strong>
      </div>

      <div className="ingest-spark">
        <canvas ref={canvasRef} aria-hidden="true" />
      </div>

      <div className="ingest-ticker" aria-hidden="true">
        <div className="ingest-ticker-track">
          {[0, 1].map((cycle) => (
            <span key={cycle} className="ingest-ticker-group">
              {feed.map((item, index) => (
                <span key={`${cycle}-${index}`} className="ingest-ticker-item">
                  <i />
                  {item}
                </span>
              ))}
            </span>
          ))}
        </div>
      </div>

      <div className="ingest-uptime">
        <span>UPTIME</span>
        <strong>{metrics.uptime.toFixed(2)}%</strong>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Suíte completa                                                      */
/* ------------------------------------------------------------------ */

export function SignalAcquisitionSuite({
  hotspots = [],
  quakes = [],
  eonet = [],
  articles = [],
  breakdown = [],
  tensionIndex = 60,
  updatedAt
}) {
  const { t } = useI18n();
  const seedBase = useMemo(() => seedOf(updatedAt || "world-pulse"), [updatedAt]);

  const lines = useMemo(
    () => buildStreamLines({ articles, hotspots, quakes, eonet, tensionIndex, t }),
    [articles, hotspots, quakes, eonet, tensionIndex, t]
  );

  const sources = useMemo(() => {
    const unique = [];
    articles.forEach((article) => {
      const name = article.source || t("signal.intlAgency");
      if (!unique.includes(name)) unique.push(name);
    });
    const fallbacks = [
      "Reuters",
      "Associated Press",
      "Agência Brasil",
      "USGS",
      "NASA EONET",
      t("signal.worldBank")
    ];
    fallbacks.forEach((name) => {
      if (unique.length < 7 && !unique.includes(name)) unique.push(name);
    });
    return unique.slice(0, 7);
  }, [articles, t]);

  const throughput = 320 + (articles.length + quakes.length + hotspots.length) * 46;

  return (
    <section className="signal-suite" aria-label={t("signal.suite.aria")}>
      <header className="signal-suite-head">
        <div>
          <span className="world-card-kicker">{t("signal.suite.kicker")}</span>
          <h2>{t("signal.suite.title")}</h2>
        </div>
        <div className="signal-suite-status">
          <span className="signal-live-dot" />
          <span>
            {t("signal.suite.status", {
              channels: SPECTRAL_CHANNELS.length,
              sources: sources.length
            })}
          </span>
        </div>
      </header>

      <div className="signal-suite-grid">
        <SpectralArray seedBase={seedBase} />
        <FusionPipeline seedBase={seedBase + 41} lines={lines} throughput={throughput} />
        <CorroborationMatrix seedBase={seedBase + 97} sources={sources} breakdown={breakdown} />
        <OrbitalAcquisition
          seedBase={seedBase}
          site={hotspots[0] ? { lon: hotspots[0].lon, lat: hotspots[0].lat } : null}
        />
      </div>
    </section>
  );
}

export default SignalAcquisitionSuite;
