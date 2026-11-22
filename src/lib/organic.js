import { useEffect, useRef, useState } from "react";
import { fingerprint, seedOf } from "./telemetry.js";

/**
 * Ritmo orgânico das camadas de captação.
 *
 * As leituras do observatório não podem piscar todas no mesmo instante:
 * uma malha de sensores real chega com atrasos, rajadas e pausas. Estes
 * utilitários trocam o `setInterval` global (que colocava todo mundo em
 * lockstep) por agendamentos independentes, cada um com sua semente.
 */

/** Gerador pseudoaleatório determinístico por semente. */
export function createRandom(seed) {
  let counter = 0;
  return () => fingerprint(seed, counter++);
}

/**
 * Intervalo irregular em torno de `baseMs`: variação contínua mais uma
 * pausa ocasional mais longa, como um link de telemetria congestionado.
 */
export function organicDelay(baseMs, spread = 0.45, rand = Math.random) {
  const jitter = 1 + (rand() * 2 - 1) * spread;
  const pause = rand() > 0.88 ? 1 + rand() * spread * 2.6 : 1;
  return Math.max(96, Math.round(baseMs * jitter * pause));
}

/** Agenda `fn` em cadência irregular até que o retorno seja chamado. */
export function startOrganicLoop(
  fn,
  { baseMs = 900, spread = 0.45, seed = 0, delayFirst = 0 } = {}
) {
  const rand = createRandom(seedOf(seed));
  let timer = null;
  let stopped = false;

  const tick = () => {
    if (stopped) return;
    fn(Date.now());
    timer = window.setTimeout(tick, organicDelay(baseMs, spread, rand));
  };

  timer = window.setTimeout(
    tick,
    delayFirst > 0 ? delayFirst : organicDelay(baseMs, spread, rand)
  );

  return () => {
    stopped = true;
    if (timer) window.clearTimeout(timer);
  };
}

/** Hook do loop irregular (para leituras únicas, sem lista de linhas). */
export function useOrganicLoop(fn, { baseMs = 900, spread = 0.45, seed = 0, enabled = true } = {}) {
  const handlerRef = useRef(fn);
  handlerRef.current = fn;

  useEffect(() => {
    if (!enabled) return undefined;
    return startOrganicLoop((now) => handlerRef.current(now), { baseMs, spread, seed });
  }, [baseMs, spread, seed, enabled]);
}

/**
 * Mantém um valor por linha, e cada linha é atualizada no próprio ritmo.
 * Um temporizador acorda só quando a próxima linha vence (as barras
 * animam pela transição de CSS), então não há trabalho a 60/120 fps —
 * o que derrubava o celular. A aba oculta suspende as atualizações.
 */
export function useOrganicRows(
  count,
  { baseMs = 900, spread = 0.5, seed = 0, enabled = true } = {},
  compute
) {
  const computeRef = useRef(compute);
  computeRef.current = compute;

  const [rows, setRows] = useState(() =>
    Array.from({ length: count }, (_, index) => compute(index, Date.now()))
  );

  useEffect(() => {
    if (!enabled || count <= 0) return undefined;

    const rand = createRandom(seedOf(`rows|${seed}|${count}`));
    const live = Array.from({ length: count }, (_, index) =>
      computeRef.current(index, Date.now())
    );
    const nextAt = live.map(() => Date.now() + 120 + rand() * baseMs * 1.7);
    setRows(live);

    let timer = null;
    let stopped = false;

    const schedule = (delay) => {
      if (stopped) return;
      let wait = delay;
      if (wait == null) {
        const now = Date.now();
        wait = Infinity;
        for (let index = 0; index < count; index += 1) {
          wait = Math.min(wait, nextAt[index] - now);
        }
        wait = Math.max(90, wait);
      }
      timer = window.setTimeout(tick, wait);
    };

    const tick = () => {
      if (stopped) return;
      if (typeof document !== "undefined" && document.hidden) {
        schedule(1000);
        return;
      }
      const now = Date.now();
      let dirty = false;
      for (let index = 0; index < count; index += 1) {
        if (now < nextAt[index]) continue;
        live[index] = computeRef.current(index, now);
        nextAt[index] = now + organicDelay(baseMs, spread, rand);
        dirty = true;
      }
      if (dirty) setRows(live.slice());
      schedule();
    };

    schedule(120);

    return () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [count, baseMs, spread, seed, enabled]);

  return rows;
}

/** Valor único com atualização irregular. */
export function useOrganicValue(
  { baseMs = 900, spread = 0.45, seed = 0, enabled = true } = {},
  compute
) {
  const rows = useOrganicRows(1, { baseMs, spread, seed, enabled }, (_, now) =>
    compute(now)
  );
  return rows[0];
}
