/**
 * Perfil de desempenho e agendamento de quadros.
 *
 * A página do World acumula vários laços de animação (globo, cascata
 * espectral, plot orbital, sparkline de captação) que desenham a 60 fps
 * mesmo quando estão fora da tela. Em aparelhos modestos isso aparece
 * como travamento ao rolar e ao tocar no globo. Estes utilitários dizem
 * "quanto" desenhar e "quando" desenhar — nada é removido visualmente,
 * só passa a custar menos.
 */

const MOBILE_QUERY = "(max-width: 900px)";
const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function media(query) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(query).matches;
}

let profileCache = null;

/**
 * Perfil estável do dispositivo (detectado uma vez por sessão).
 * `lowPower` cobre celulares, tablets e máquinas com pouca RAM/núcleos.
 */
export function getPerfProfile() {
  if (profileCache) return profileCache;

  const nav = typeof navigator === "undefined" ? {} : navigator;
  const cores = Number(nav.hardwareConcurrency) || 4;
  const memory = Number(nav.deviceMemory) || 4;
  const smallScreen = media(MOBILE_QUERY);
  const reducedMotion = media(REDUCED_QUERY);
  const lowPower = reducedMotion || smallScreen || cores <= 4 || memory <= 4;

  const dprCap = lowPower
    ? smallScreen
      ? 1.2
      : 1.5
    : smallScreen
      ? 1.6
      : 2;

  profileCache = {
    lowPower,
    reducedMotion,
    smallScreen,
    cores,
    memory,
    dprCap,
    // 30 fps com giro lento e transições longas continua parecendo fluido.
    globeFps: lowPower ? 30 : 60,
    canvasFps: lowPower ? 24 : 40,
    sparkFps: lowPower ? 20 : 30,
    orbitSteps: lowPower ? 96 : 180
  };
  return profileCache;
}

/**
 * Agenda `callback(now, dt)` em `fps`, parando enquanto:
 *  - a aba estiver oculta (`document.hidden`);
 *  - o elemento observado estiver fora da viewport (com histerese de
 *    `rootMargin` para não ligar/desligar na borda).
 */
export function startFrameLoop(
  callback,
  { element = null, fps = 60, rootMargin = "180px" } = {}
) {
  if (typeof window === "undefined") return () => {};

  const frameMs = 1000 / Math.max(1, fps);
  let raf = 0;
  let stopped = false;
  let last = 0;
  let inView = !element || typeof IntersectionObserver !== "function";
  let observer = null;

  if (!inView) {
    observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        if (visible && !inView) last = 0; // redesenha no primeiro quadro de volta
        inView = visible;
      },
      { rootMargin }
    );
    observer.observe(element);
  }

  const frame = (now) => {
    if (stopped) return;
    raf = window.requestAnimationFrame(frame);
    if (!inView) return;
    if (typeof document !== "undefined" && document.hidden) return;
    if (last && now - last < frameMs - 1.5) return;
    const dt = last ? Math.min(80, now - last) : frameMs;
    last = now;
    callback(now, dt);
  };

  raf = window.requestAnimationFrame(frame);

  return () => {
    stopped = true;
    window.cancelAnimationFrame(raf);
    if (observer) observer.disconnect();
  };
}

/**
 * Mede um elemento sem chamar `getBoundingClientRect` a cada quadro
 * (essa leitura força recálculo de layout e é um dos maiores custos em
 * celular). O tamanho é atualizado por ResizeObserver.
 */
export function createSizeTracker(element, fallback = { width: 0, height: 0 }) {
  let width = fallback.width;
  let height = fallback.height;
  let observer = null;

  const measure = () => {
    if (!element) return;
    const rect = element.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
  };

  measure();

  if (element && typeof ResizeObserver === "function") {
    observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      width = entry.contentRect.width;
      height = entry.contentRect.height;
    });
    observer.observe(element);
  } else if (typeof window !== "undefined") {
    window.addEventListener("resize", measure);
  }

  return {
    read() {
      return { width, height };
    },
    stop() {
      if (observer) observer.disconnect();
      else if (typeof window !== "undefined") window.removeEventListener("resize", measure);
    }
  };
}
