import { useCallback, useEffect, useRef, useState } from "react";
import {
  ANALYSIS_INTERVAL_MS,
  MAX_ANALYSIS_CARDS,
  composeAnalysisCard
} from "../lib/worldAnalysis.js";
import { useI18n } from "../lib/i18n.jsx";

/**
 * Histórico em memória das análises do World.
 *
 * A cada 40s uma leitura nova entra no topo do carrossel. Quem está lendo
 * uma análise antiga continua nela: o índice é deslocado junto com a lista.
 * Nada é persistido — recarregar a página zera os cards.
 */
export function useAnalysisHistory({
  intel,
  globalData,
  scopeLabel = "Pulso Global",
  scopeKey = "global",
  intervalMs = ANALYSIS_INTERVAL_MS,
  maxCards = MAX_ANALYSIS_CARDS
} = {}) {
  const { lang } = useI18n();
  const [cards, setCards] = useState([]);
  const [index, setIndex] = useState(0);
  const [follow, setFollow] = useState(true);
  const [nextAt, setNextAt] = useState(() => Date.now() + intervalMs);

  const snapshotRef = useRef({});
  snapshotRef.current = { intel, globalData, scopeLabel, lang };
  const followRef = useRef(true);
  followRef.current = follow;
  const cardsRef = useRef(cards);
  cardsRef.current = cards;
  const cycleRef = useRef(0);
  const lastBuildRef = useRef(0);

  const build = useCallback(() => {
    const snapshot = snapshotRef.current;
    if (!snapshot?.intel) return false;
    const now = Date.now();
    if (now - lastBuildRef.current < 4000) return false;

    cycleRef.current += 1;
    const card = composeAnalysisCard({
      intel: snapshot.intel,
      globalData: snapshot.globalData,
      scopeLabel: snapshot.scopeLabel,
      cycle: cycleRef.current,
      intervalMs,
      now,
      lang: snapshot.lang
    });
    if (!card) return false;

    lastBuildRef.current = now;
    setCards((prev) => [card, ...prev].slice(0, maxCards));
    setIndex((prev) =>
      followRef.current ? 0 : Math.min(prev + 1, Math.max(0, maxCards - 1))
    );
    setNextAt(now + intervalMs);
    return true;
  }, [intervalMs, maxCards]);

  // Escopo novo (país ↔ global) reinicia o histórico.
  useEffect(() => {
    cycleRef.current = 0;
    lastBuildRef.current = 0;
    setCards([]);
    setIndex(0);
    followRef.current = true;
    setFollow(true);
    setNextAt(Date.now() + intervalMs);
  }, [scopeKey, intervalMs]);

  // Primeira análise assim que o payload chega.
  useEffect(() => {
    if (!intel) return;
    if (cardsRef.current.length === 0) build();
  }, [intel, build]);

  // Reanálise contínua enquanto a página estiver sendo vista.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) {
        setNextAt(Date.now() + intervalMs);
        return;
      }
      const created = build();
      if (!created) setNextAt(Date.now() + intervalMs);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [build, intervalMs, scopeKey]);

  const total = cards.length;
  const safeIndex = Math.min(index, Math.max(0, total - 1));

  const goPrev = useCallback(() => {
    followRef.current = false;
    setFollow(false);
    setIndex((prev) => Math.min(prev + 1, Math.max(0, cardsRef.current.length - 1)));
  }, []);

  const goNext = useCallback(() => {
    setIndex((prev) => {
      const next = Math.max(0, prev - 1);
      if (next === 0) {
        followRef.current = true;
        setFollow(true);
      }
      return next;
    });
  }, []);

  const goTo = useCallback((target) => {
    const bounded = Math.max(
      0,
      Math.min(target, Math.max(0, cardsRef.current.length - 1))
    );
    followRef.current = bounded === 0;
    setFollow(bounded === 0);
    setIndex(bounded);
  }, []);

  const goLive = useCallback(() => {
    followRef.current = true;
    setFollow(true);
    setIndex(0);
  }, []);

  const pause = useCallback(() => {
    followRef.current = false;
    setFollow(false);
  }, []);

  return {
    cards,
    card: cards[safeIndex] || null,
    index: safeIndex,
    total,
    follow,
    nextAt,
    goPrev,
    goNext,
    goTo,
    goLive,
    pause
  };
}

export default useAnalysisHistory;
