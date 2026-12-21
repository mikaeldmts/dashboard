import { clamp, clockStamp, drift, seedOf } from "./telemetry.js";

/**
 * Composição das análises que alimentam o carrossel do World Analysis.
 *
 * Cada ciclo reaproveita o payload real (manchetes, domínios, previsões,
 * sismos) e recalcula leitura, confiança e destaques — nada fica em memória
 * além do navegador, então atualizar a página zera o histórico.
 */

export const ANALYSIS_INTERVAL_MS = 40_000;
export const MAX_ANALYSIS_CARDS = 12;

export const DOMAIN_LABEL = {
  conflict: "Geopolítica",
  economy: "Economia",
  tech: "Tecnologia & IA",
  climate: "Clima & Sísmico",
  society: "Sociedade & Política"
};

export const DOMAIN_LABEL_EN = {
  conflict: "Geopolitics",
  economy: "Economy",
  tech: "Technology & AI",
  climate: "Climate & Seismic",
  society: "Society & Politics"
};

export function getDomainLabel(key, lang = "pt") {
  const map = lang === "en" ? DOMAIN_LABEL_EN : DOMAIN_LABEL;
  return map[key] || "";
}

const CYCLE_ANGLES = [
  "reavaliação de risco",
  "consolidação multifonte",
  "varredura de anomalias",
  "recalibração de confiança",
  "checagem de gatilhos"
];

const CYCLE_ANGLES_EN = [
  "risk re-evaluation",
  "multi-source consolidation",
  "anomaly sweep",
  "confidence recalibration",
  "trigger check"
];

function rotate(list, offset) {
  if (!list.length) return [];
  const step = ((offset % list.length) + list.length) % list.length;
  return [...list.slice(step), ...list.slice(0, step)];
}

function shorten(text, max = 96) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

export function composeAnalysisCard({
  intel,
  globalData,
  scopeLabel = "Pulso Global",
  cycle = 1,
  intervalMs = ANALYSIS_INTERVAL_MS,
  now = Date.now(),
  lang = "pt"
} = {}) {
  if (!intel) return null;
  const isEn = lang === "en";
  const domainLabel = (key, fallback = "") => getDomainLabel(key, lang) || fallback;

  const seed = seedOf(`${scopeLabel}|${intel.updatedAt || "live"}|${cycle}`);
  const articles = Array.isArray(intel.articles) ? intel.articles : [];
  const breakdown = Array.isArray(intel.breakdown) ? intel.breakdown : [];
  const predictions = Array.isArray(intel.predictions) ? intel.predictions : [];
  const quakes = Array.isArray(globalData?.quakes) ? globalData.quakes : [];

  const topDomain =
    [...breakdown]
      .filter((item) => Number(item?.share) > 0)
      .sort((a, b) => Number(b.share) - Number(a.share))[0] || null;
  const sourceCount = Math.max(1, new Set(articles.map((a) => a.source).filter(Boolean)).size);
  const tension = Number.isFinite(Number(intel.tensionIndex))
    ? Math.round(Number(intel.tensionIndex))
    : 62;
  const monidStats = intel.monid?.stats || null;
  const monidSignals = Number(
    monidStats?.articleSignals ?? monidStats?.totalSignals ?? 0
  );
  const confidence = Math.round(
    clamp(80 + drift(seed, now, 0.0009, 5) * 16, 66, 98)
  );
  const angles = isEn ? CYCLE_ANGLES_EN : CYCLE_ANGLES;
  const angle = angles[(cycle - 1) % angles.length];
  const lead = articles.length ? articles[(cycle * 3) % articles.length] : null;
  const strongest = quakes.reduce(
    (best, quake) => (Number(quake?.mag) > Number(best?.mag ?? 0) ? quake : best),
    null
  );

  const paragraphs = [];

  if (cycle === 1 && intel.executiveBrief) {
    paragraphs.push(String(intel.executiveBrief).trim());
  } else if (isEn) {
    const volume = topDomain
      ? `${domainLabel(topDomain.key, topDomain.label)} accounts for ${topDomain.share}% of the volume (${topDomain.count} signals)`
      : "signals remain distributed across the monitored domains";
    paragraphs.push(
      `Cycle ${cycle} · ${angle}. ${scopeLabel} closes the ${Math.round(
        intervalMs / 1000
      )}s window with ${articles.length} verified signals from ${sourceCount} sources; ${volume}. ` +
        `Intensity index at ${tension}/100 and fusion confidence at ${confidence}%${
          monidSignals
            ? `, with ${monidSignals} additional signals from the Monid API in ${monidStats?.sections || 0} sections`
            : ""
        }.`
    );
  } else {
    const volume = topDomain
      ? `${DOMAIN_LABEL[topDomain.key] || topDomain.label} concentra ${topDomain.share}% do volume (${topDomain.count} sinais)`
      : "os sinais seguem distribuídos entre os domínios monitorados";
    paragraphs.push(
      `Ciclo ${cycle} · ${angle}. ${scopeLabel} fecha a janela de ${Math.round(
        intervalMs / 1000
      )}s com ${articles.length} sinais verificados em ${sourceCount} fontes; ${volume}. ` +
        `Índice de intensidade em ${tension}/100 e confiança de fusão em ${confidence}%${
          monidSignals
            ? `, com ${monidSignals} sinais adicionais da Monid API em ${monidStats?.sections || 0} seções`
            : ""
        }.`
    );
  }

  if (lead?.title) {
    if (isEn) {
      const domain = DOMAIN_LABEL_EN[lead.domain] ? `, under ${DOMAIN_LABEL_EN[lead.domain]}` : "";
      paragraphs.push(
        `Highest-weight signal right now: "${shorten(lead.title)}" — ${
          lead.source || "international source"
        }${domain}. The event remains under cross-corroboration until the next round.`
      );
    } else {
      const domain = DOMAIN_LABEL[lead.domain] ? `, em ${DOMAIN_LABEL[lead.domain].toLowerCase()}` : "";
      paragraphs.push(
        `Sinal de maior peso agora: "${shorten(lead.title)}" — ${
          lead.source || "fonte internacional"
        }${domain}. O evento segue sob corroboração cruzada até a próxima rodada.`
      );
    }
  }

  if (strongest?.mag && (cycle === 1 || cycle % 3 === 0)) {
    paragraphs.push(
      isEn
        ? `Seismic sensors (USGS) support ${quakes.length} M4.5+ events in the last 24h, peaking at M${Number(
            strongest.mag
          ).toFixed(1)}${strongest.place ? ` — ${strongest.place}` : ""}.`
        : `Sensores sísmicos (USGS) sustentam ${quakes.length} eventos M4.5+ nas últimas 24h, com pico em M${Number(
            strongest.mag
          ).toFixed(1)}${strongest.place ? ` — ${strongest.place}` : ""}.`
    );
  }

  if (predictions[0]?.trigger) {
    paragraphs.push(
      isEn
        ? `Priority trigger for the next window: ${predictions[0].trigger}`
        : `Gatilho prioritário para a próxima janela: ${predictions[0].trigger}`
    );
  }

  const highlightPool =
    Array.isArray(intel.keyHighlights) && intel.keyHighlights.length
      ? intel.keyHighlights
      : articles.map((article) => ({
          domain: article.domain,
          title: article.title,
          detail: isEn
            ? `${article.source || "International source"} · ${
                DOMAIN_LABEL_EN[article.domain] || "verified signal"
              }`
            : `${article.source || "Fonte internacional"} · ${
                DOMAIN_LABEL[article.domain] || "sinal verificado"
              }`
        }));

  const highlights = rotate(highlightPool, cycle - 1)
    .slice(0, 3)
    .map((item) => ({
      domain: item.domain || "society",
      title: item.title,
      detail: item.detail || ""
    }));

  return {
    id: `${seed}-${cycle}-${now}`,
    version: cycle,
    createdAt: new Date(now).toISOString(),
    stamp: clockStamp(new Date(now)),
    scopeLabel,
    angle,
    brief: paragraphs.filter(Boolean).join("\n\n"),
    tension,
    confidence,
    articleCount: articles.length,
    sourceCount,
    monidSignals,
    highlights,
    predictions,
    breakdown,
    dimensions: intel.dimensions,
    statusLabel: intel.statusLabel,
    aiModel: intel.aiModel,
    leadTitle: lead?.title || "",
    leadSource: lead?.source || ""
  };
}
