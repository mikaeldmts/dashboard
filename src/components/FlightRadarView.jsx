import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Compass,
  ExternalLink,
  Gauge,
  Globe2,
  Layers,
  Loader2,
  MapPin,
  Plane,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  X
} from "lucide-react";
import { FlightMap } from "./FlightMap.jsx";
import { OverthinkerFlightsPanel } from "./OverthinkerChat.jsx";
import { useFlightHeadlines } from "../hooks/useFlights.js";
import {
  ALTITUDE_LEGEND,
  REGIONS,
  aircraftLabel,
  filterAircraft,
  flightStatusMeta,
  formatAltitude,
  formatClock,
  formatCoordinate,
  formatHeading,
  formatRelativeAge,
  formatSpeed,
  formatVerticalRate,
  regionLabel,
  regionOf,
  restrictionStyle,
  topCountries,
  topCountriesInList
} from "../lib/flights.js";

function restrictionSourceLink(item) {
  if (!item.source?.url) return null;
  return (
    <a
      className="flight-source-link"
      href={item.source.url}
      target="_blank"
      rel="noopener noreferrer"
    >
      {item.source.name}
      <ExternalLink size={11} aria-hidden="true" />
    </a>
  );
}

function AircraftDetail({ aircraft, onClose }) {
  if (!aircraft) {
    return (
      <div className="flight-aircraft-empty">
        <Plane size={22} aria-hidden="true" />
        <strong>Nenhuma aeronave selecionada</strong>
        <p>Clique em um marcador no mapa para abrir a telemetria da aeronave.</p>
        <p className="flight-aircraft-hint">
          As posições vêm da rede colaborativa OpenSky e podem ter lacunas de cobertura,
          dependendo da região.
        </p>
      </div>
    );
  }

  const rows = [
    { label: "ICAO 24-bit", value: aircraft.icao24.toUpperCase() },
    { label: "País de registro", value: aircraft.country || "não informado" },
    { label: "Altitude", value: formatAltitude(aircraft.altitude) },
    { label: "Velocidade", value: formatSpeed(aircraft.velocity) },
    { label: "Rumo", value: formatHeading(aircraft.heading) },
    { label: "Razão vertical", value: formatVerticalRate(aircraft.verticalRate) },
    { label: "Posição", value: formatCoordinate(aircraft.lat, aircraft.lon) },
    { label: "Squawk", value: aircraft.squawk || "—" },
    { label: "Região", value: regionLabel(regionOf(aircraft.lat, aircraft.lon)) },
    { label: "Último contato", value: `${formatClock(aircraft.lastContact)} · ${formatRelativeAge(aircraft.lastContact)}` }
  ];

  return (
    <div className="flight-aircraft-panel">
      <header className="flight-aircraft-head">
        <div>
          <span className="flight-panel-kicker">
            {aircraft.onGround ? "EM SOLO" : "EM VOO"} · TELEMETRIA RECEBIDA
          </span>
          <h2>{aircraftLabel(aircraft)}</h2>
        </div>
        <button
          type="button"
          className="flight-icon-btn"
          onClick={onClose}
          aria-label="Fechar detalhes da aeronave"
        >
          <X size={15} aria-hidden="true" />
        </button>
      </header>

      <div className="flight-aircraft-badges">
        <span className={`flight-badge ${aircraft.onGround ? "is-ground" : "is-air"}`}>
          {aircraft.onGround ? "No solo" : "Em voo"}
        </span>
        {aircraft.altitude != null && (
          <span className="flight-badge is-alt">{formatAltitude(aircraft.altitude)}</span>
        )}
        {aircraft.velocity != null && (
          <span className="flight-badge is-speed">{formatSpeed(aircraft.velocity)}</span>
        )}
      </div>

      <dl className="flight-telemetry-grid">
        {rows.map((row) => (
          <div key={row.label} className="flight-telemetry-row">
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>

      <p className="flight-aircraft-note">
        Origem e destino só aparecem quando a fonte publica esses dados; a OpenSky não os
        entrega nesta consulta, então não são estimados aqui.
      </p>
    </div>
  );
}

export function FlightRadarView({ flights }) {
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState("all");
  const [region, setRegion] = useState("all");
  const [showAircraft, setShowAircraft] = useState(true);
  const [showRestrictions, setShowRestrictions] = useState(true);

  const headlines = useFlightHeadlines({ enabled: true });

  const countries = useMemo(() => topCountriesInList(flights.aircraft), [flights.aircraft]);

  const visibleAircraft = useMemo(
    () => filterAircraft(flights.aircraft, { query, country, region }),
    [flights.aircraft, query, country, region]
  );

  const visibleRestrictions = useMemo(() => {
    if (country === "all" && region === "all") return flights.restrictions;
    return flights.restrictions.filter((item) => {
      if (region !== "all") {
        if (!item.center) return false;
        if (regionOf(item.center[1], item.center[0]) !== region) return false;
      }
      if (country !== "all" && item.country !== country) return false;
      return true;
    });
  }, [flights.restrictions, country, region]);

  const statusMeta = flightStatusMeta(
    flights.status === "idle" && flights.isLoading ? "loading" : flights.status
  );
  const updatedLabel = flights.fetchedAt ? formatRelativeAge(flights.fetchedAt) : "aguardando";
  const isDegraded = flights.status === "stale" || flights.status === "partial" || flights.isStale;

  const topFlightCountries = useMemo(() => topCountries(flights.aircraft, 6), [flights.aircraft]);

  const snapshotForOverthinker = useMemo(
    () => ({
      aircraft: visibleAircraft,
      restrictions: visibleRestrictions,
      headlines: headlines.articles,
      status: flights.status,
      fetchedAt: flights.fetchedAt,
      totalTracked: flights.totalTracked
    }),
    [visibleAircraft, visibleRestrictions, headlines.articles, flights.status, flights.fetchedAt, flights.totalTracked]
  );

  return (
    <motion.main
      className="flight-layout"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
    >
      <section className="flight-command-bar" aria-label="Resumo do tráfego aéreo">
        <div className="flight-command-heading">
          <span className="world-card-kicker">AIRSPACE INTELLIGENCE · OPEN DATA</span>
          <h1>Flight Radar Geopolítico</h1>
          <p>
            Posições reais de aeronaves da rede OpenSky cruzadas com SIGMETs do Aviation
            Weather Center e restrições aeroportuárias publicadas pela FAA. Nenhuma aeronave
            é simulada.
          </p>
        </div>

        <div className="flight-kpi-strip">
          <div className="flight-kpi-tile">
            <span>AERONAVES MONITORADAS</span>
            <strong>{flights.aircraft.length.toLocaleString("pt-BR")}</strong>
            <small>
              {flights.totalTracked
                ? `${flights.totalTracked.toLocaleString("pt-BR")} na fonte`
                : "aguardando fonte"}
            </small>
          </div>
          <div className="flight-kpi-tile">
            <span>RESTRIÇÕES PUBLICADAS</span>
            <strong>{flights.restrictions.length}</strong>
            <small>SIGMETs e status FAA</small>
          </div>
          <div className="flight-kpi-tile">
            <span>ÚLTIMA ATUALIZAÇÃO</span>
            <strong>{updatedLabel}</strong>
            <small>{flights.fetchedAt ? formatClock(flights.fetchedAt) : "sem retrato"}</small>
          </div>
          <div className="flight-kpi-tile">
            <span>ESTADO DA FONTE</span>
            <strong className={`flight-status-value ${statusMeta.tone}`}>{statusMeta.label}</strong>
            <small>
              {flights.source?.authenticated
                ? "OpenSky autenticada"
                : flights.source
                  ? "OpenSky anônima"
                  : "sem resposta"}
            </small>
          </div>
        </div>
      </section>

      <section className="flight-toolbar" aria-label="Filtros do Flight Radar">
        <div className="flight-toolbar-group flight-search-group">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar callsign, ICAO24 ou país..."
            aria-label="Buscar aeronave por callsign, ICAO24 ou país"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Limpar busca">
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </div>

        <label className="flight-toolbar-group flight-select-group">
          <MapPin size={14} aria-hidden="true" />
          <span>País</span>
          <select value={country} onChange={(event) => setCountry(event.target.value)}>
            <option value="all">Todos ({countries.length})</option>
            {countries.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>

        <label className="flight-toolbar-group flight-select-group">
          <Globe2 size={14} aria-hidden="true" />
          <span>Região</span>
          <select value={region} onChange={(event) => setRegion(event.target.value)}>
            {REGIONS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>

        <div className="flight-toolbar-group flight-toggle-group">
          <button
            type="button"
            className={`flight-toggle ${showAircraft ? "active" : ""}`}
            onClick={() => setShowAircraft((value) => !value)}
            aria-pressed={showAircraft}
          >
            <Plane size={13} aria-hidden="true" />
            Aeronaves
          </button>
          <button
            type="button"
            className={`flight-toggle ${showRestrictions ? "active" : ""}`}
            onClick={() => setShowRestrictions((value) => !value)}
            aria-pressed={showRestrictions}
          >
            <Layers size={13} aria-hidden="true" />
            Restrições
          </button>
        </div>

        <div className="flight-toolbar-group flight-toolbar-actions">
          <span className="flight-result-count">
            {visibleAircraft.length.toLocaleString("pt-BR")} aeronaves · {visibleRestrictions.length} restrições
          </span>
          <button
            type="button"
            className="flight-refresh-btn"
            onClick={flights.refresh}
            disabled={flights.isLoading}
          >
            {flights.isLoading ? (
              <Loader2 size={14} className="spin-icon" aria-hidden="true" />
            ) : (
              <RefreshCw size={14} aria-hidden="true" />
            )}
            Atualizar
          </button>
        </div>
      </section>

      {(flights.warning || flights.error) && (
        <div className="flight-warning-banner" role="alert">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>{flights.error || flights.warning}</span>
          {isDegraded && <span className="flight-warning-tag">dados desatualizados</span>}
        </div>
      )}

      <section className="flight-stage">
        <div className="flight-map-column">
          <FlightMap
            aircraft={visibleAircraft}
            restrictions={visibleRestrictions}
            selectedIcao={flights.selectedIcao}
            onSelect={flights.selectAircraft}
            showAircraft={showAircraft}
            showRestrictions={showRestrictions}
          />

          <div className="flight-map-legend" aria-label="Legenda do mapa">
            <div className="flight-legend-block">
              <span className="flight-legend-title">
                <Plane size={12} aria-hidden="true" /> Altitude
              </span>
              <div className="flight-legend-items">
                {ALTITUDE_LEGEND.map((item) => (
                  <span key={item.label} className="flight-legend-item">
                    <i style={{ background: item.color }} aria-hidden="true" />
                    {item.label}
                  </span>
                ))}
              </div>
            </div>
            <div className="flight-legend-block">
              <span className="flight-legend-title">
                <ShieldAlert size={12} aria-hidden="true" /> Restrições
              </span>
              <div className="flight-legend-items">
                {Object.entries({
                  "sigmet-intl": "SIGMET intl.",
                  "sigmet-us": "SIGMET EUA",
                  "airport-closure": "Restr. aeroporto",
                  "ground-stop": "Ground stop",
                  "ground-delay": "Ground delay"
                }).map(([key, label]) => (
                  <span key={key} className="flight-legend-item">
                    <i style={{ background: restrictionStyle(key).color }} aria-hidden="true" />
                    {label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {flights.isLoading && flights.aircraft.length === 0 && (
            <div className="flight-map-loading">
              <Loader2 size={20} className="spin-icon" aria-hidden="true" />
              <span>Conectando à OpenSky Network e às fontes de restrição...</span>
            </div>
          )}

          {!flights.isLoading && flights.aircraft.length === 0 && (
            <div className="flight-map-loading is-error">
              <AlertTriangle size={20} aria-hidden="true" />
              <span>
                Nenhuma posição recebida agora. Isto indica indisponibilidade da fonte — não
                fechamento do espaço aéreo.
              </span>
            </div>
          )}
        </div>

        <aside className="flight-side-panel" aria-live="polite">
          <AircraftDetail aircraft={flights.selectedAircraft} onClose={flights.clearSelection} />

          <div className="flight-side-block">
            <div className="flight-side-block-head">
              <span className="flight-panel-kicker">
                <Activity size={12} aria-hidden="true" /> MAIOR VOLUME POR PAÍS
              </span>
              <span>{visibleAircraft.length} no filtro</span>
            </div>
            <ul className="flight-country-list">
              {topFlightCountries.map((item) => (
                <li key={item.name}>
                  <button
                    type="button"
                    className={`flight-country-row ${country === item.name ? "active" : ""}`}
                    onClick={() => setCountry(country === item.name ? "all" : item.name)}
                  >
                    <span>{item.name}</span>
                    <strong>{item.count}</strong>
                  </button>
                </li>
              ))}
              {topFlightCountries.length === 0 && (
                <li className="flight-country-empty">Sem países no filtro atual.</li>
              )}
            </ul>
          </div>

          <div className="flight-side-block">
            <div className="flight-side-block-head">
              <span className="flight-panel-kicker">
                <ShieldAlert size={12} aria-hidden="true" /> RESTRIÇÕES EM DESTAQUE
              </span>
              <span>{visibleRestrictions.length} publicadas</span>
            </div>
            <ul className="flight-restriction-list is-compact">
              {visibleRestrictions.slice(0, 5).map((item) => {
                const style = restrictionStyle(item.category);
                return (
                  <li key={item.id}>
                    <span className="flight-restriction-dot" style={{ background: style.color }} aria-hidden="true" />
                    <div>
                      <strong>{item.title}</strong>
                      <small>
                        {item.region}
                        {item.validTo ? ` · válido até ${formatClock(item.validTo)}` : ""}
                      </small>
                    </div>
                  </li>
                );
              })}
              {visibleRestrictions.length === 0 && (
                <li className="flight-country-empty">
                  Nenhuma restrição publicada para o filtro atual.
                </li>
              )}
            </ul>
          </div>
        </aside>
      </section>

      <section className="flight-intel-grid">
        <div className="flight-panel">
          <header className="flight-panel-head">
            <div>
              <span className="flight-panel-kicker">SINAIS GEOPOLÍTICOS RECENTES</span>
              <h2>Acontecimentos e aviação</h2>
            </div>
            <Radio size={16} aria-hidden="true" />
          </header>
          <p className="flight-panel-note">
            Manchetes reais de agências internacionais (RSS) filtradas por geopolítica e aviação.
            São pistas para investigação — não confirmação de restrição aérea.
          </p>
          <ul className="flight-headline-list">
            {headlines.articles.slice(0, 8).map((article, index) => (
              <li key={`${article.url}-${index}`}>
                <a href={article.url} target="_blank" rel="noopener noreferrer">
                  <span className="flight-headline-source">
                    {article.source}
                    <ArrowUpRight size={11} aria-hidden="true" />
                  </span>
                  <strong>{article.title}</strong>
                  <small>{formatRelativeAge(new Date(article.publishedAt).getTime())}</small>
                </a>
              </li>
            ))}
            {headlines.articles.length === 0 && (
              <li className="flight-country-empty">
                {headlines.error || "Nenhuma manchete recente disponível agora."}
              </li>
            )}
          </ul>
        </div>

        <div className="flight-panel">
          <header className="flight-panel-head">
            <div>
              <span className="flight-panel-kicker">ÁREAS E AEROPORTOS AFETADOS</span>
              <h2>Restrições de espaço aéreo</h2>
            </div>
            <ShieldAlert size={16} aria-hidden="true" />
          </header>
          <p className="flight-panel-note">
            Cada item traz a fonte oficial e o link original. As áreas com polígono aparecem
            desenhadas no mapa.
          </p>
          <ul className="flight-restriction-list">
            {visibleRestrictions.slice(0, 24).map((item) => {
              const style = restrictionStyle(item.category);
              return (
                <li key={item.id}>
                  <span className="flight-restriction-dot" style={{ background: style.color }} aria-hidden="true" />
                  <div className="flight-restriction-body">
                    <div className="flight-restriction-top">
                      <strong>{item.title}</strong>
                      <span className="flight-restriction-tag" style={{ color: style.color }}>
                        {style.label}
                      </span>
                    </div>
                    <small className="flight-restriction-region">
                      {item.region}
                      {item.country ? ` · ${item.country}` : ""}
                      {item.levels ? ` · ${item.levels}` : ""}
                    </small>
                    <p>{item.description}</p>
                    <div className="flight-restriction-meta">
                      <span>
                        Publicado: {item.publishedAt ? formatClock(new Date(item.publishedAt).getTime()) : "—"}
                      </span>
                      <span>
                        Validade: {item.validFrom ? formatClock(item.validFrom) : "—"} →{" "}
                        {item.validTo ? formatClock(item.validTo) : "—"}
                      </span>
                      {restrictionSourceLink(item)}
                    </div>
                  </div>
                </li>
              );
            })}
            {visibleRestrictions.length === 0 && (
              <li className="flight-country-empty">
                As fontes oficiais não retornaram restrições para este filtro agora.
              </li>
            )}
          </ul>
        </div>
      </section>

      <section className="flight-sources" aria-label="Fontes e referências">
        <div>
          <span className="flight-panel-kicker">
            <Gauge size={12} aria-hidden="true" /> METODOLOGIA
          </span>
          <p>
            Posições: {flights.source?.name || "OpenSky Network"} (ADS-B colaborativo, cache de
            ~55s). Restrições: Aviation Weather Center (SIGMET) e FAA NAS Status. A ausência de
            aeronaves em uma área <strong>não</strong> significa fechamento do espaço aéreo —
            cobertura de receptores é irregular. Dados adiados ou indisponíveis são sinalizados
            acima.
          </p>
        </div>
        <div className="flight-source-links">
          {(flights.references.length
            ? flights.references
            : [
                { name: "OpenSky Network", url: "https://opensky-network.org/" },
                { name: "Aviation Weather Center", url: "https://aviationweather.gov/gfa/" },
                { name: "FAA NAS Status", url: "https://nasstatus.faa.gov/" }
              ]
          ).map((reference) => (
            <a key={reference.url} href={reference.url} target="_blank" rel="noopener noreferrer">
              {reference.name}
              <ExternalLink size={11} aria-hidden="true" />
            </a>
          ))}
        </div>
      </section>

      <section className="flight-overthinker-section" aria-label="Overthinker — analista de espaço aéreo">
        <div className="flight-panel-head">
          <div>
            <span className="flight-panel-kicker">
              <Compass size={12} aria-hidden="true" /> ASSISTENTE SEMPRE ATIVO
            </span>
            <h2>Overthinker · Airspace Intel</h2>
          </div>
          <span className="flight-live-badge">
            <i aria-hidden="true" />
            sessão aberta
          </span>
        </div>
        <OverthinkerFlightsPanel
          snapshot={snapshotForOverthinker}
          statusText={`${statusMeta.label} · ${updatedLabel}`}
        />
      </section>
    </motion.main>
  );
}

export default FlightRadarView;
