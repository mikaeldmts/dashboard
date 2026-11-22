import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FLIGHT_REFRESH_MS, HEADLINES_REFRESH_MS } from "../lib/flights.js";

const EMPTY_SNAPSHOT = {
  aircraft: [],
  restrictions: [],
  restrictionSources: [],
  references: [],
  status: "idle",
  fetchedAt: null,
  totalTracked: 0,
  returned: 0,
  truncated: false,
  source: null,
  warning: null,
  cacheAgeSeconds: null
};

/**
 * Snapshot de tráfego aéreo real (OpenSky) + restrições publicadas.
 *
 * - Uma requisição a cada 60s (o backend mantém cache de 55s e respeita o
 *   orçamento de créditos da OpenSky).
 * - Pausa quando a aba está oculta; ao voltar, atualiza se o retrato estiver
 *   com mais de 30s.
 * - Em falha, preserva o último retrato confirmado e marca como "stale".
 */
export function useFlights({ enabled = true, pollMs = FLIGHT_REFRESH_MS } = {}) {
  const [snapshot, setSnapshot] = useState(EMPTY_SNAPSHOT);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedIcao, setSelectedIcao] = useState(null);
  const [tick, setTick] = useState(0);

  const abortRef = useRef(null);
  const inFlightRef = useRef(false);
  const fetchedAtRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  const load = useCallback(async ({ force = false } = {}) => {
    // Aborta a requisição anterior em vez de ignorar a nova: em StrictMode o
    // efeito roda duas vezes e a primeira chamada é cancelada na limpeza.
    inFlightRef.current = true;
    setIsLoading(true);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch(`/api/flights?mode=all${force ? "&refresh=1" : ""}`, {
        signal: controller.signal,
        headers: { Accept: "application/json" }
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload?.error) {
        throw new Error(payload?.error || `Falha ao sincronizar voos (${response.status})`);
      }

      if (!mountedRef.current) return null;
      fetchedAtRef.current = payload.fetchedAt || Date.now();
      setSnapshot((prev) => ({
        aircraft: Array.isArray(payload.aircraft) ? payload.aircraft : prev.aircraft,
        restrictions: payload.restrictions?.items || prev.restrictions,
        restrictionSources: payload.restrictions?.sources || prev.restrictionSources,
        references: payload.restrictions?.references || prev.references,
        status: payload.status || "live",
        fetchedAt: payload.fetchedAt || prev.fetchedAt,
        totalTracked: payload.totalTracked ?? prev.totalTracked,
        returned: payload.returned ?? prev.returned,
        truncated: Boolean(payload.truncated),
        source: payload.source || prev.source,
        warning: payload.warning || payload.restrictions?.warning || null,
        cacheAgeSeconds: payload.cacheAgeSeconds ?? null
      }));
      setError(null);
      return payload;
    } catch (err) {
      if (err?.name === "AbortError") return null;
      if (!mountedRef.current) return null;
      setError(err?.message || "Não foi possível sincronizar os dados de voo.");
      setSnapshot((prev) =>
        prev.fetchedAt
          ? { ...prev, status: "stale", warning: "Falha ao atualizar. Exibindo o último retrato confirmado." }
          : { ...prev, status: "unavailable" }
      );
      return null;
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;

    load();

    const interval = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      load();
    }, Math.max(20_000, pollMs));

    const ageTicker = window.setInterval(() => setTick((value) => value + 1), 20_000);

    const onVisibility = () => {
      if (document.hidden) return;
      if (Date.now() - fetchedAtRef.current > 30_000) load();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(interval);
      window.clearInterval(ageTicker);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled, load, pollMs]);

  const aircraft = snapshot.aircraft;

  const selectedAircraft = useMemo(
    () => aircraft.find((item) => item.icao24 === selectedIcao) || null,
    [aircraft, selectedIcao]
  );

  const isStale = Boolean(
    snapshot.fetchedAt && tick >= 0 && Date.now() - snapshot.fetchedAt > pollMs * 2.5
  );

  return {
    ...snapshot,
    aircraft,
    error,
    isLoading,
    isStale,
    selectedIcao,
    selectedAircraft,
    selectAircraft: setSelectedIcao,
    clearSelection: () => setSelectedIcao(null),
    refresh: () => load({ force: true })
  };
}

/** Manchetes reais de geopolítica/aviação usadas no painel do Flight Radar. */
export function useFlightHeadlines({ enabled = true } = {}) {
  const [state, setState] = useState({ articles: [], updatedAt: null, status: "idle", error: null });

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    let controller = new AbortController();

    const load = async () => {
      controller.abort();
      controller = new AbortController();
      try {
        const response = await fetch("/api/world-intel?mode=headlines", {
          signal: controller.signal,
          headers: { Accept: "application/json" }
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload?.error || `Erro ${response.status}`);
        if (cancelled) return;
        setState({
          articles: Array.isArray(payload.articles) ? payload.articles : [],
          updatedAt: payload.updatedAt || null,
          status: payload.status || "live",
          error: null
        });
      } catch (err) {
        if (err?.name === "AbortError" || cancelled) return;
        setState((prev) => ({ ...prev, error: err?.message || "Manchetes indisponíveis agora." }));
      }
    };

    load();
    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      load();
    }, HEADLINES_REFRESH_MS);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [enabled]);

  return state;
}
