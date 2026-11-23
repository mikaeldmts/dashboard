import { useEffect, useState } from "react";

const STATS_REFRESH_MS = 25_000;

/** Contadores públicos em tempo real (usuários, assinantes, online). */
export function useSiteStats() {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    let active = true;
    let timer = null;

    const load = async () => {
      try {
        const response = await fetch("/api/account?action=stats", {
          headers: { Accept: "application/json" },
          cache: "no-store"
        });
        if (!response.ok) throw new Error(`stats ${response.status}`);
        const data = await response.json();
        if (active) setStats(data);
      } catch {
        // Contadores são complementares: falha não bloqueia a página.
      } finally {
        if (active) timer = window.setTimeout(load, STATS_REFRESH_MS);
      }
    };

    load();
    return () => {
      active = false;
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  return stats;
}
