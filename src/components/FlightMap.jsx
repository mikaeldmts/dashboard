import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { altitudeColor, aircraftLabel, formatClock, formatRelativeAge, restrictionStyle } from "../lib/flights.js";

// Fundo escuro sem chave de API. A CARTO passou a exigir API key nos tiles
// raster (o mapa fica coberto pelo aviso "API KEY REQUIRED"), então usamos o
// Esri Gray Canvas, público e sem cadastro, mantendo o mesmo tom escuro.
const TILE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}";
const LABEL_TILE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}";
const TILE_ATTRIBUTION =
  'Tiles &copy; <a href="https://www.esri.com/">Esri</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function restrictionPopup(item) {
  const style = restrictionStyle(item.category);
  const validity =
    item.validFrom || item.validTo
      ? `<div class="flight-popup-row"><span>Validade</span><strong>${escapeHtml(
          `${item.validFrom ? formatClock(item.validFrom) : "—"} → ${item.validTo ? formatClock(item.validTo) : "—"}`
        )}</strong></div>`
      : "";
  return `
    <div class="flight-popup">
      <span class="flight-popup-kicker" style="color:${style.color}">${escapeHtml(style.label)}</span>
      <strong class="flight-popup-title">${escapeHtml(item.title)}</strong>
      <p class="flight-popup-text">${escapeHtml(item.description)}</p>
      <div class="flight-popup-row"><span>Região</span><strong>${escapeHtml(item.region || "—")}</strong></div>
      ${validity}
      <a class="flight-popup-link" href="${escapeHtml(item.source?.url || "#")}" target="_blank" rel="noopener noreferrer">
        Fonte: ${escapeHtml(item.source?.name || "—")}
      </a>
    </div>`;
}

function aircraftTooltip(item) {
  const altitude = Number.isFinite(item.altitude)
    ? `${Math.round(item.altitude * 3.28084).toLocaleString("pt-BR")} ft`
    : "altitude indisponível";
  return `<strong>${escapeHtml(aircraftLabel(item))}</strong><br/>${escapeHtml(item.country || "origem não informada")} · ${escapeHtml(altitude)}`;
}

/**
 * Mapa Leaflet com as posições reais recebidas da OpenSky.
 *
 * Os marcadores são atualizados no lugar (setLatLng/setStyle) em vez de serem
 * recriados a cada ciclo, e o desenho usa o renderer de canvas — necessário
 * para manter centenas de aeronaves fluidas no celular.
 */
export function FlightMap({
  aircraft = [],
  restrictions = [],
  selectedIcao = null,
  onSelect,
  showAircraft = true,
  showRestrictions = true
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const aircraftLayerRef = useRef(null);
  const restrictionLayerRef = useRef(null);
  const markersRef = useRef(new Map());
  const rendererRef = useRef(null);
  const onSelectRef = useRef(onSelect);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return undefined;

    const map = L.map(container, {
      center: [22, 5],
      zoom: 2,
      minZoom: 2,
      maxZoom: 9,
      zoomControl: false,
      worldCopyJump: true,
      attributionControl: true,
      preferCanvas: true
    });

    L.tileLayer(TILE_URL, {
      attribution: TILE_ATTRIBUTION,
      maxZoom: 16
    }).addTo(map);

    L.tileLayer(LABEL_TILE_URL, { maxZoom: 16 }).addTo(map);

    L.control.zoom({ position: "topright" }).addTo(map);

    rendererRef.current = L.canvas({ padding: 0.45 });
    aircraftLayerRef.current = L.layerGroup().addTo(map);
    restrictionLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    let resizeObserver = null;
    if (typeof ResizeObserver === "function") {
      resizeObserver = new ResizeObserver(() => map.invalidateSize({ animate: false }));
      resizeObserver.observe(container);
    }

    window.setTimeout(() => map.invalidateSize({ animate: false }), 240);

    return () => {
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      aircraftLayerRef.current = null;
      restrictionLayerRef.current = null;
      rendererRef.current = null;
      markersRef.current.clear();
    };
  }, []);

  // Camada de aeronaves
  useEffect(() => {
    const map = mapRef.current;
    const layer = aircraftLayerRef.current;
    if (!map || !layer) return;

    if (showAircraft) {
      if (!map.hasLayer(layer)) layer.addTo(map);
    } else if (map.hasLayer(layer)) {
      map.removeLayer(layer);
      return;
    }

    const markers = markersRef.current;
    const seen = new Set();

    for (const plane of aircraft) {
      seen.add(plane.icao24);
      const color = altitudeColor(plane.altitude);
      const isSelected = plane.icao24 === selectedIcao;
      let marker = markers.get(plane.icao24);

      if (!marker) {
        marker = L.circleMarker([plane.lat, plane.lon], {
          renderer: rendererRef.current,
          radius: 2.7,
          weight: 1,
          color,
          opacity: 0.8,
          fillColor: color,
          fillOpacity: 0.5
        });
        marker.bindTooltip(aircraftTooltip(plane), {
          direction: "top",
          offset: [0, -4],
          opacity: 0.94,
          className: "flight-leaflet-tooltip"
        });
        marker.on("click", () => onSelectRef.current?.(plane.icao24));
        marker.addTo(layer);
        markers.set(plane.icao24, marker);
      } else {
        marker.setLatLng([plane.lat, plane.lon]);
      }

      if (isSelected) {
        marker.setStyle({
          radius: 6,
          weight: 2,
          color: "#f5f5f5",
          opacity: 1,
          fillColor: "#f5f5f5",
          fillOpacity: 0.95
        });
        marker.bringToFront();
      } else {
        marker.setStyle({
          radius: 2.7,
          weight: 1,
          color,
          opacity: 0.8,
          fillColor: color,
          fillOpacity: 0.5
        });
      }
    }

    for (const [id, marker] of markers) {
      if (seen.has(id)) continue;
      marker.remove();
      markers.delete(id);
    }
  }, [aircraft, selectedIcao, showAircraft]);

  // Camada de restrições
  useEffect(() => {
    const map = mapRef.current;
    const layer = restrictionLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (!showRestrictions) return;

    for (const item of restrictions) {
      const style = restrictionStyle(item.category);

      if (Array.isArray(item.geometry) && item.geometry.length >= 3) {
        const polygon = L.polygon(
          item.geometry.map(([lon, lat]) => [lat, lon]),
          {
            color: style.color,
            weight: 1.4,
            opacity: 0.85,
            fillColor: style.color,
            fillOpacity: style.fillOpacity,
            dashArray: "5 5"
          }
        );
        polygon.bindPopup(restrictionPopup(item), { className: "flight-leaflet-popup", maxWidth: 320 });
        polygon.bindTooltip(`${style.label} · ${item.region || ""}`, {
          sticky: true,
          className: "flight-leaflet-tooltip"
        });
        layer.addLayer(polygon);
      } else if (item.center) {
        const [lon, lat] = item.center;
        const marker = L.circleMarker([lat, lon], {
          radius: 6,
          weight: 1.5,
          color: style.color,
          fillColor: style.color,
          fillOpacity: 0.32
        });
        marker.bindPopup(restrictionPopup(item), { className: "flight-leaflet-popup", maxWidth: 320 });
        marker.bindTooltip(`${style.label} · ${item.region || ""}`, {
          direction: "top",
          className: "flight-leaflet-tooltip"
        });
        layer.addLayer(marker);
      }
    }
  }, [restrictions, showRestrictions]);

  // Centraliza a aeronave escolhida em outro painel
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedIcao) return;
    const marker = markersRef.current.get(selectedIcao);
    if (!marker) return;
    const position = marker.getLatLng();
    if (!map.getBounds().pad(-0.15).contains(position)) {
      map.panTo(position, { animate: true, duration: 0.6 });
    }
  }, [selectedIcao]);

  return (
    <div className="flight-map-shell">
      <div ref={containerRef} className="flight-map-canvas" aria-label="Mapa mundial de tráfego aéreo ao vivo" />
      <div className="flight-map-stamp" aria-hidden="true">
        {aircraft.length} aeronaves · {restrictions.length} restrições · última posição{" "}
        {formatRelativeAge(aircraft[0]?.lastContact)}
      </div>
    </div>
  );
}

export default FlightMap;
