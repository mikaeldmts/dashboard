import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import "../world.view.css";
import {
  Activity,
  ArrowLeft,
  Download,
  ExternalLink,
  Flame,
  Globe2,
  Loader2,
  Newspaper,
  Search,
  Sparkles,
  X
} from "lucide-react";
import {
  getCountryName,
  getCountryRegion,
  searchCountries,
  STRATEGIC_COUNTRY_COORDS
} from "../data/countryCatalog.js";
import { useI18n } from "../lib/i18n.jsx";
import { seedOf } from "../lib/telemetry.js";
import { useAnalysisHistory } from "../hooks/useAnalysisHistory.js";
import {
  StreamLine,
  useAcquisitionPulse,
  useTypewriter
} from "./TerminalStream.jsx";
import { AnalysisNav } from "./AnalysisNav.jsx";
import { WorldReport } from "./WorldReport.jsx";
import { InteractiveGlobe } from "./InteractiveGlobe.jsx";
import {
  IntelRadarChart,
  PredictionsDeck,
  TelemetryAnalyticsCard
} from "./WorldCharts.jsx";
import { LiveIngestRail, SignalAcquisitionSuite } from "./SignalAcquisitionSuite.jsx";
import { WorldMonidPanel } from "./WorldMonidPanel.jsx";
import { WorldHowMade } from "./WorldHowMade.jsx";

const DOMAIN_FILTER_IDS = ["all", "conflict", "tech", "economy", "climate"];

const DOMAIN_BADGE = {
  conflict: { color: "#f87171" },
  tech: { color: "#d4d4d4" },
  economy: { color: "#fbbf24" },
  climate: { color: "#34d399" },
  society: { color: "#b0b0b0" }
};

function formatRelativeTime(isoDate, t) {
  if (!isoDate) return t("world.relative.now");
  const diffMs = Date.now() - new Date(isoDate).getTime();
  if (Number.isNaN(diffMs) || diffMs < 60_000) return t("world.relative.now");
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return t("world.relative.min", { mins });
  const hours = Math.floor(mins / 60);
  if (hours < 24) return t("world.relative.hour", { hours });
  const days = Math.floor(hours / 24);
  return t("world.relative.day", { days });
}

/**
 * Bloco da síntese executiva em formato de terminal. O texto chega em fluxo,
 * junto com os estágios de captação, e cada card do carrossel carrega sua
 * própria barra de histórico — o visitante pode voltar sem perder a leitura.
 */
function IntelBriefTerminal({ card, scopeLabel, history }) {
  const { t } = useI18n();
  const seed = useMemo(
    () => seedOf(`${scopeLabel}|${card?.id || "live"}`),
    [scopeLabel, card?.id]
  );
  const pulse = useAcquisitionPulse({ seed });
  const body = card?.brief || t("world.briefFallback");
  const { text, done } = useTypewriter(body, {
    charsPerSecond: 300,
    minDurationMs: 700,
    maxDurationMs: 5400
  });
  const cycleLabel = String(card?.version || 1).padStart(2, "0");
  const highlights = card?.highlights || [];

  return (
    <div className="intel-brief-stack">
      <motion.div
        key={card?.id || "pending"}
        className="intel-term-frame"
        initial={{ opacity: 0, x: 24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className={`intel-brief-box intel-term ${done ? "is-synced" : "is-streaming"}`}>
          <div className="intel-term-bar">
            <span className="intel-term-lights" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span className="intel-term-path">
              {`world-intel:~$ brief --cycle=${cycleLabel} --scope="${scopeLabel.toLowerCase()}" --live`}
            </span>
            <span className={`intel-term-state${done ? " is-synced" : ""}`}>
              <i aria-hidden="true" />
              {done ? t("world.brief.synced") : t("world.brief.receiving")}
            </span>
          </div>

          <div className="intel-term-stage" aria-hidden="true">
            <span className="intel-term-arrow">{`>`}</span>
            <Sparkles size={11} />
            <span className="intel-term-stage-name">{pulse.stage}</span>
            <span className="intel-term-stage-track">
              <i style={{ width: `${34 + pulse.stageIndex * 15}%` }} />
            </span>
            <span className="intel-term-stage-read">
              {t("world.brief.read", {
                signals: pulse.signals,
                sources: pulse.sources,
                latency: pulse.latency
              })}
            </span>
          </div>

          <p className="intel-brief-text intel-term-text">
            {text}
            {!done && <span className="ot-type-caret" aria-hidden="true" />}
          </p>

          <div className="intel-term-footer" aria-hidden="true">
            <span>
              {t("world.brief.confidence")} <strong>{pulse.confidence}%</strong>
            </span>
            <span>
              {t("world.brief.signals")} <strong>{card?.articleCount ?? "--"}</strong>
            </span>
            <span>
              {t("world.brief.index")} <strong>{card?.tension ?? "--"}</strong>
            </span>
            <span className="intel-term-stamp">sync {pulse.stamp}</span>
          </div>

          {highlights.length > 0 && (
            <div className="intel-highlights-grid intel-term-grid">
              {highlights.slice(0, 3).map((hl, idx) => {
                const dMeta = DOMAIN_BADGE[hl.domain] || DOMAIN_BADGE.society;
                return (
                  <div
                    key={`${hl.title}-${idx}`}
                    className="intel-highlight-item intel-term-item"
                    style={{ animationDelay: `${idx * 120}ms` }}
                  >
                    <span className="intel-term-item-head" style={{ color: dMeta.color }}>
                      <i className="intel-term-tick" aria-hidden="true" />
                      {t(`world.domain.${hl.domain in DOMAIN_BADGE ? hl.domain : "society"}`)}
                      <em>{String(idx + 1).padStart(2, "0")}</em>
                    </span>
                    <strong>{hl.title}</strong>
                    <p>
                      <span className="intel-term-inline-prompt" aria-hidden="true">
                        {`>`}
                      </span>
                      <StreamLine
                        text={hl.detail}
                        charsPerSecond={520}
                        minDurationMs={260}
                        maxDurationMs={1500}
                        startDelayMs={180 + idx * 180}
                      />
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </motion.div>

      <AnalysisNav history={history} />
    </div>
  );
}

export function WorldAnalysisView({
  globalData,
  selectedCountry,
  countryData,
  activeIntel,
  isLoadingGlobal,
  isLoadingCountry,
  error,
  onSelectCountry,
  onClearCountry
}) {
  const { t, lang } = useI18n();
  const [domainFilter, setDomainFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const searchResults = useMemo(() => searchCountries(searchQuery, 7), [searchQuery]);

  const selectedCountryName = selectedCountry ? getCountryName(selectedCountry, lang) : "";
  const scopeLabel = selectedCountryName || t("world.scope.global");
  const intel = activeIntel || globalData;

  const filteredArticles = useMemo(() => {
    const list = intel?.articles || [];
    if (domainFilter === "all") return list;
    return list.filter((a) => a.domain === domainFilter);
  }, [intel, domainFilter]);

  const tensionValue = intel?.tensionIndex ?? 62;
  const tensionTone =
    tensionValue >= 72 ? "#f87171" : tensionValue >= 52 ? "#fbbf24" : "#34d399";

  const quakesCount = globalData?.stats?.quakes24h ?? globalData?.quakes?.length ?? 0;
  const maxQuakeMag = globalData?.stats?.maxQuakeMag ?? 0;
  const activeNaturalCount =
    globalData?.stats?.activeNaturalEvents ?? globalData?.eonet?.length ?? 0;

  // Histórico em memória: uma análise nova a cada 40s enquanto a página estiver aberta.
  const analysis = useAnalysisHistory({
    intel,
    globalData,
    scopeLabel,
    scopeKey: selectedCountry?.iso2 || "global"
  });

  function handleExportReport() {
    if (!analysis.cards.length || isExporting) return;
    setIsExporting(true);

    let cleared = false;
    const reset = () => {
      if (cleared) return;
      cleared = true;
      setIsExporting(false);
    };

    window.addEventListener("afterprint", reset, { once: true });
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        try {
          window.print();
        } finally {
          window.setTimeout(reset, 30000);
        }
      });
    });
  }

  function handlePickSearchCountry(country) {
    const coords = STRATEGIC_COUNTRY_COORDS[country.iso2] || null;
    onSelectCountry({
      ...country,
      ...(coords ? { lon: coords[0], lat: coords[1] } : {})
    });
    setSearchQuery("");
    setIsSearchFocused(false);
  }

  return (
    <motion.main
      className="world-layout"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* Visually clear H1 + Command Telemetry Strip */}
      <section className="world-command-bar" aria-label={t("world.analysis.aria")}>
        <div className="world-command-heading">
          <div className="world-heading-row">
            <h1>Realtime World Analysis</h1>
            <div className="world-heading-actions">
              {selectedCountry && (
                <button
                  type="button"
                  className="world-back-global-btn"
                  onClick={onClearCountry}
                >
                  <ArrowLeft size={14} aria-hidden="true" />
                  <span>{t("world.analysis.backGlobal")}</span>
                </button>
              )}
              <button
                type="button"
                className="world-save-report-btn"
                onClick={handleExportReport}
                disabled={!analysis.cards.length}
                title={t("world.analysis.saveTitle")}
              >
                <Download size={14} aria-hidden="true" />
                <span>{t("world.analysis.save")}</span>
              </button>
            </div>
          </div>
          <p>{t("world.analysis.intro")}</p>
        </div>

        <div className="world-kpi-strip">
          <div className="world-kpi-tile">
            <span>{t("world.kpi.tension")}</span>
            <strong style={{ color: tensionTone }}>
              {isLoadingCountry && !countryData ? "..." : `${tensionValue}/100`}
            </strong>
            <small>{intel?.statusLabel || t("world.kpi.syncingTelemetry")}</small>
          </div>

          <div className="world-kpi-tile">
            <span>{t("world.kpi.scope")}</span>
            <strong>
              {selectedCountry
                ? `${selectedCountry.flag} ${selectedCountryName}`
                : t("world.kpi.planetEarth")}
            </strong>
            <small>
              {selectedCountry ? getCountryRegion(selectedCountry, lang) : t("world.kpi.territories")}
            </small>
          </div>

          <div className="world-kpi-tile">
            <span>{t("world.kpi.quakes")}</span>
            <strong>{t("world.kpi.events", { count: quakesCount })}</strong>
            <small>{t("world.kpi.peak", { mag: maxQuakeMag ? maxQuakeMag.toFixed(1) : "--" })}</small>
          </div>

          <div className="world-kpi-tile">
            <span>{t("world.kpi.natural")}</span>
            <strong>{t("world.kpi.alerts", { count: activeNaturalCount })}</strong>
            <small>{t("world.kpi.naturalSub")}</small>
          </div>
        </div>
      </section>

      <LiveIngestRail
        articles={intel?.articles || []}
        stats={globalData?.stats}
        updatedAt={intel?.updatedAt || globalData?.updatedAt}
      />

      {/* Filter Pills + Country Search Bar */}
      <section className="world-toolbar" aria-label={t("world.toolbar.aria")}>
        <div className="world-filter-pills" role="tablist" aria-label={t("world.toolbar.filterAria")}>
          {DOMAIN_FILTER_IDS.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={domainFilter === id}
              className={`world-filter-pill ${domainFilter === id ? "active" : ""}`}
              onClick={() => setDomainFilter(id)}
            >
              {t(`world.filter.${id}`)}
            </button>
          ))}
        </div>

        <div className="world-country-search">
          <div className="world-search-input-wrap">
            <Search size={15} className="world-search-icon" aria-hidden="true" />
            <input
              id="world-country-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => window.setTimeout(() => setIsSearchFocused(false), 160)}
              placeholder={t("world.search.placeholder")}
              aria-label={t("world.search.aria")}
              autoComplete="off"
            />
            {searchQuery && (
              <button
                type="button"
                className="world-search-clear"
                onClick={() => setSearchQuery("")}
                aria-label={t("world.search.clear")}
              >
                <X size={14} />
              </button>
            )}
          </div>

          {isSearchFocused && searchResults.length > 0 && (
            <div className="world-search-dropdown" role="listbox" aria-label={t("world.search.results")}>
              {searchResults.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="option"
                  className="world-search-option"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handlePickSearchCountry(c);
                  }}
                >
                  <span className="world-search-flag">{c.flag}</span>
                  <span className="world-search-name">{getCountryName(c, lang)}</span>
                  <small>{getCountryRegion(c, lang)}</small>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {error && (
        <div className="world-error-banner" role="alert">
          <span>{error}</span>
        </div>
      )}

      {/* Primary Split Stage: 3D Interactive Globe + Live Situational Intelligence Feed */}
      <section className="world-stage-grid">
        <InteractiveGlobe
          selectedCountry={selectedCountry}
          onSelectCountry={onSelectCountry}
          hotspots={globalData?.hotspots || []}
          quakes={globalData?.quakes || []}
          eonet={globalData?.eonet || []}
          activeDomainFilter={domainFilter}
        />

        <aside className="world-intel-console" aria-live="polite">
          <div className="intel-console-header">
            <div className="intel-console-title-group">
              <span className="world-card-kicker">
                {selectedCountry
                  ? t("world.dossier.kicker", { iso: selectedCountry.iso3 })
                  : t("world.briefing.kicker")}
              </span>
              <h2>
                {selectedCountry
                  ? `${selectedCountry.flag} ${selectedCountryName}`
                  : t("world.synthesis.title")}
              </h2>
            </div>

            {selectedCountry ? (
              <button
                type="button"
                className="intel-reset-chip"
                onClick={onClearCountry}
                title={t("world.reset.title")}
              >
                <Globe2 size={13} aria-hidden="true" />
                <span>Global</span>
              </button>
            ) : (
              <span className="intel-live-badge">
                <Activity size={13} aria-hidden="true" />
                <span>LIVE</span>
              </span>
            )}
          </div>

          {(isLoadingCountry && selectedCountry && !countryData) ||
          (isLoadingGlobal && !globalData) ? (
            <div className="intel-loading-box">
              <Loader2 size={22} className="spin-icon" aria-hidden="true" />
              <p>
                {t("world.loading.prefix")}
                <strong>{scopeLabel}</strong>
                {t("world.loading.suffix")}
              </p>
            </div>
          ) : (
            <>
              <IntelBriefTerminal
                card={analysis.card}
                scopeLabel={scopeLabel}
                history={analysis}
              />

              {/* Nearby seismic/natural alert banner for country */}
              {selectedCountry &&
                ((countryData?.nearbyQuakes?.length || 0) > 0 ||
                  (countryData?.nearbyNatural?.length || 0) > 0) && (
                  <div className="intel-hazard-strip">
                    <Flame size={14} aria-hidden="true" />
                    <span>
                      {t("world.hazards.prefix")}
                      {countryData.nearbyQuakes?.length > 0 &&
                        t("world.hazards.quakes", { count: countryData.nearbyQuakes.length })}
                      {countryData.nearbyNatural?.length > 0 &&
                        t("world.hazards.naturals", {
                          count: countryData.nearbyNatural.length
                        })}
                    </span>
                  </div>
                )}

              <div className="intel-feed-header">
                <div className="intel-feed-label">
                  <Newspaper size={14} aria-hidden="true" />
                  <span>{t("world.feed.title", { count: filteredArticles.length })}</span>
                </div>
                {domainFilter !== "all" && (
                  <button
                    type="button"
                    className="intel-clear-filter-btn"
                    onClick={() => setDomainFilter("all")}
                  >
                    {t("world.feed.showAll")}
                  </button>
                )}
              </div>

              <div className="intel-news-list">
                {filteredArticles.length === 0 ? (
                  <div className="intel-empty-feed">
                    {t("world.feed.empty")}
                  </div>
                ) : (
                  filteredArticles.slice(0, 12).map((item, idx) => {
                    const badgeKey = item.domain in DOMAIN_BADGE ? item.domain : "society";
                    const badge = DOMAIN_BADGE[badgeKey];
                    return (
                      <a
                        key={`${item.url}-${idx}`}
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="intel-news-card"
                      >
                        <div className="intel-news-meta">
                          <span className="intel-news-domain" style={{ color: badge.color }}>
                            {t(`world.domain.${badgeKey}`)}
                          </span>
                          <span className="intel-news-source">{item.source}</span>
                          <span className="intel-news-time">
                            {formatRelativeTime(item.publishedAt, t)}
                          </span>
                        </div>
                        <div className="intel-news-title-row">
                          <strong>{item.title}</strong>
                          <ExternalLink size={13} className="intel-news-ext" aria-hidden="true" />
                        </div>
                      </a>
                    );
                  })
                )}
              </div>
            </>
          )}
        </aside>
      </section>

      <SignalAcquisitionSuite
        hotspots={globalData?.hotspots || []}
        quakes={globalData?.quakes || []}
        eonet={globalData?.eonet || []}
        articles={intel?.articles || []}
        breakdown={intel?.breakdown || []}
        tensionIndex={intel?.tensionIndex ?? 62}
        updatedAt={intel?.updatedAt || globalData?.updatedAt}
      />

      <WorldMonidPanel
        monid={intel?.monid || globalData?.monid}
        scopeLabel={scopeLabel}
      />

      {/* Charts & Strategic Predictions Deck */}
      <section className="world-analytics-grid" aria-label={t("world.analytics.aria")}>
        <IntelRadarChart
          dimensions={analysis.card?.dimensions || intel?.dimensions}
          scopeLabel={scopeLabel}
        />

        <TelemetryAnalyticsCard
          mode={selectedCountry ? "country" : "global"}
          breakdown={intel?.breakdown || []}
          quakes={globalData?.quakes || []}
          macro={countryData?.macro || null}
          countryName={selectedCountryName}
        />
      </section>

      <PredictionsDeck
        predictions={analysis.card?.predictions || intel?.predictions || []}
        scopeLabel={scopeLabel}
        aiModel={analysis.card?.aiModel || intel?.aiModel}
        history={analysis}
      />

      <WorldHowMade />

      {isExporting && (
        <WorldReport
          cards={analysis.cards}
          scopeLabel={scopeLabel}
          generatedAt={Date.now()}
          stats={globalData?.stats}
        />
      )}
    </motion.main>
  );
}

export default WorldAnalysisView;
