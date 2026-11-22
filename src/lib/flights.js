/**
 * Utilitários do Flight Radar Geopolítico.
 *
 * Nada aqui cria dados de voo: apenas formata e classifica o que veio da
 * OpenSky / Aviation Weather Center / FAA NAS Status pelo backend.
 */

export const FLIGHT_REFRESH_MS = 60_000;
export const HEADLINES_REFRESH_MS = 10 * 60 * 1000;

export const REGIONS = [
  { id: "all", label: "Todas as regiões" },
  { id: "north-america", label: "América do Norte" },
  { id: "central-america", label: "América Central e Caribe" },
  { id: "south-america", label: "América do Sul" },
  { id: "europe", label: "Europa" },
  { id: "africa", label: "África" },
  { id: "middle-east", label: "Oriente Médio" },
  { id: "south-asia", label: "Ásia Meridional" },
  { id: "east-asia", label: "Ásia Oriental" },
  { id: "oceania", label: "Oceania" },
  { id: "remote", label: "Ártico, oceanos e rotas remotas" }
];

export function regionOf(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return "remote";
  if (lat > 72) return "remote";
  if (lat >= 15 && lat <= 85 && lon >= -170 && lon <= -50) return "north-america";
  if (lat >= 5 && lat < 25 && lon >= -92 && lon <= -58) return "central-america";
  if (lat >= -60 && lat < 13 && lon >= -85 && lon <= -30) return "south-america";
  if (lat >= 34 && lat <= 72 && lon >= -25 && lon <= 45) return "europe";
  if (lat >= -40 && lat < 37 && lon >= -20 && lon <= 55) return "africa";
  if (lat >= 12 && lat <= 42 && lon > 34 && lon <= 65) return "middle-east";
  if (lat >= -12 && lat <= 40 && lon > 60 && lon <= 100) return "south-asia";
  if (lat >= -12 && lat <= 55 && lon > 100 && lon <= 155) return "east-asia";
  if (lat >= -50 && lat <= 0 && lon > 110) return "oceania";
  return "remote";
}

export function regionLabel(id) {
  return REGIONS.find((region) => region.id === id)?.label || "Outras áreas";
}

/** Faixas de altitude em pés → cor do marcador (mesma paleta da suíte). */
export function altitudeColor(altitudeMeters) {
  if (!Number.isFinite(altitudeMeters)) return "#9ca3af";
  const feet = altitudeMeters * 3.28084;
  if (feet < 3000) return "#fbbf24";
  if (feet < 10000) return "#34d399";
  if (feet < 20000) return "#60a5fa";
  if (feet < 30000) return "#e5e5e5";
  if (feet < 40000) return "#c084fc";
  return "#f87171";
}

export const ALTITUDE_LEGEND = [
  { label: "< 10.000 ft", color: "#fbbf24" },
  { label: "10–20.000 ft", color: "#34d399" },
  { label: "20–30.000 ft", color: "#60a5fa" },
  { label: "30–40.000 ft", color: "#e5e5e5" },
  { label: "> 40.000 ft", color: "#c084fc" }
];

export const RESTRICTION_STYLES = {
  "sigmet-intl": { label: "SIGMET internacional", color: "#f87171", fillOpacity: 0.16 },
  "sigmet-us": { label: "SIGMET EUA", color: "#fbbf24", fillOpacity: 0.16 },
  "ground-stop": { label: "Ground stop", color: "#fb7185", fillOpacity: 0.2 },
  "ground-delay": { label: "Ground delay", color: "#fbbf24", fillOpacity: 0.2 },
  "airport-closure": { label: "Restrição de aeroporto", color: "#f87171", fillOpacity: 0.2 }
};

export function restrictionStyle(category) {
  return RESTRICTION_STYLES[category] || { label: "Restrição", color: "#d4d4d4", fillOpacity: 0.16 };
}

export function formatAltitude(meters) {
  if (!Number.isFinite(meters)) return "—";
  const feet = Math.round(meters * 3.28084);
  return `${feet.toLocaleString("pt-BR")} ft · ${(meters / 1000).toFixed(1)} km`;
}

export function formatSpeed(metersPerSecond) {
  if (!Number.isFinite(metersPerSecond)) return "—";
  return `${Math.round(metersPerSecond * 3.6).toLocaleString("pt-BR")} km/h`;
}

export function formatVerticalRate(rate) {
  if (!Number.isFinite(rate)) return "—";
  if (Math.abs(rate) < 0.5) return "Nivelado";
  return `${rate > 0 ? "Subindo" : "Descendo"} ${Math.abs(rate * 196.85).toFixed(0)} ft/min`;
}

const CARDINALS = ["N", "NNE", "NE", "ENE", "L", "ESE", "SE", "SSE", "S", "SSO", "SO", "OSO", "O", "ONO", "NO", "NNO"];

export function formatHeading(degrees) {
  if (!Number.isFinite(degrees)) return "—";
  const index = Math.round((degrees % 360) / 22.5) % 16;
  return `${Math.round(degrees)}° ${CARDINALS[index]}`;
}

export function formatCoordinate(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return "—";
  const latLabel = `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? "N" : "S"}`;
  const lonLabel = `${Math.abs(lon).toFixed(2)}°${lon >= 0 ? "L" : "O"}`;
  return `${latLabel} · ${lonLabel}`;
}

export function formatClock(timestamp) {
  if (!Number.isFinite(timestamp)) return "—";
  return new Date(timestamp).toISOString().slice(11, 19) + " UTC";
}

export function formatRelativeAge(timestamp, now = Date.now()) {
  if (!Number.isFinite(timestamp)) return "sem registro";
  const diff = Math.max(0, now - timestamp);
  const seconds = Math.floor(diff / 1000);
  if (seconds < 5) return "agora";
  if (seconds < 60) return `há ${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours}h`;
  return `há ${Math.floor(hours / 24)}d`;
}

export function flightStatusMeta(status) {
  switch (status) {
    case "live":
      return { label: "AO VIVO", tone: "live", detail: "Posições confirmadas pelo provedor" };
    case "partial":
      return { label: "PARCIAL", tone: "stale", detail: "Parte das fontes respondeu agora" };
    case "stale":
      return { label: "ADIADO", tone: "stale", detail: "Último retrato confirmado" };
    case "unavailable":
      return { label: "INDISPONÍVEL", tone: "down", detail: "Fonte não respondeu" };
    case "loading":
      return { label: "SINCRONIZANDO", tone: "loading", detail: "Conectando às fontes" };
    default:
      return { label: "AGUARDANDO", tone: "loading", detail: "Sem dados ainda" };
  }
}

export function aircraftLabel(aircraft) {
  if (!aircraft) return "Aeronave";
  return aircraft.callsign || aircraft.icao24?.toUpperCase() || "Aeronave";
}

export function filterAircraft(aircraft, { query = "", country = "all", region = "all" } = {}) {
  const term = String(query || "").trim().toUpperCase();
  return aircraft.filter((item) => {
    if (country !== "all" && item.country !== country) return false;
    if (region !== "all" && regionOf(item.lat, item.lon) !== region) return false;
    if (!term) return true;
    return (
      item.callsign.includes(term) ||
      item.icao24.toUpperCase().includes(term) ||
      item.country.toUpperCase().includes(term)
    );
  });
}

export function topCountries(aircraft, limit = 6) {
  const counts = new Map();
  for (const item of aircraft) {
    if (!item.country) continue;
    counts.set(item.country, (counts.get(item.country) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export function topCountriesInList(aircraft) {
  const counts = new Map();
  for (const item of aircraft) {
    if (!item.country) continue;
    counts.set(item.country, (counts.get(item.country) || 0) + 1);
  }
  return [...counts.keys()].sort((a, b) => a.localeCompare(b, "pt-BR"));
}
