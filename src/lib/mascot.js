/* Leak e Muza: linhas vivas em SVG inline.
   Não há bonequinhos: cada agente é UMA linha fina e fluida na cor dele.
   Leak é verde/esmeralda; Muza é amarela/âmbar.

   O desenho é um SVG com a linha, o brilho dela e uma faísca curta de luz
   (vazia em repouso); o movimento é gerado em tempo real por um motor
   próprio, leve, com requestAnimationFrame (mesmo motor conceitual do myagent):
   - a forma vem da soma de três ondas de frequências diferentes, com fases
     que derivam devagar e componentes que viajam em sentidos opostos;
   - um ruído suave (valor interpolado) muda amplitude, velocidade e brilho,
     e abre micro-pausas ocasionais, como respiração de verdade;
   - cada agente tem ritmo próprio: Leak é mais ágil e contido, Muza é mais
     lenta e ampla;
   - cada estado de atividade tem um desenho próprio:
       idle       respiração calma;
       waiting    quase idle, com um respiro ocasional mais fundo, atento;
       thinking   linha contida que varre de um lado ao outro com um pulso de
                  luz irregular, tensão que cresce devagar e um nó que se
                  forma e se desfaz, como uma ideia tomando forma;
       speaking   forma de onda de voz em sílabas; durante a digitação a
                  energia segue os caracteres que surgem, com micro-pausas em
                  espaços e pontuação e trechos mais fortes e mais calmos ao
                  longo da resposta;
       executing  duas trilhas finas que se separam e se reencontram, com
                  pacotes curtos de luz viajando num sentido só; a intensidade
                  sobe devagar com o tempo de atividade, sem ficar frenética;
   - a troca de estado é uma mistura contínua de pesos, sem corte seco;
   - o motor pausa quando a aba fica oculta e quando a linha sai da tela, e
     não roda com prefers-reduced-motion (a linha fica estática).

   O estado chega pelo atributo `data-state` do próprio SVG (idle, waiting,
   thinking/working, speaking, executing), escrito por quem renderiza a
   interface. */

export const AGENTS = {
  leak: { name: "Leak", color: "#34d399" },
  muza: { name: "Muza", color: "#fbbf24" }
};

let lineUid = 0;

const VIEW_W = 120;
const VIEW_H = 36;
const MID_Y = VIEW_H / 2;
const STEP = 2;
const TAU = Math.PI * 2;
export const FRAME_MS = 32;

/* Temperamento de cada agente: o mesmo motor, ritmos diferentes. */
const TUNING = {
  leak: {
    seed: 1.37,
    tempo: 1,
    breatheHz: 0.19,
    amp: 2.35,
    cycles: [1.75, 2.65, 4.15],
    weights: [0.56, 0.28, 0.16],
    speechCycles: [5.8, 8.6, 12.4],
    speechWeights: [0.42, 0.34, 0.24],
    speechRate: 1.05,
    phase: 0.65
  },
  muza: {
    seed: 4.91,
    tempo: 0.68,
    breatheHz: 0.125,
    amp: 3.25,
    cycles: [1.3, 2.05, 3.2],
    weights: [0.58, 0.27, 0.15],
    speechCycles: [4.3, 6.9, 10.1],
    speechWeights: [0.46, 0.32, 0.22],
    speechRate: 0.8,
    phase: 2.45
  }
};

/* Estados do motor e tempos da mistura entre eles (segundos). */
const STATES = ["idle", "waiting", "thinking", "speaking", "executing"];
const STATE_IN = 0.34;
const STATE_OUT = 0.6;

/* ---------- Ruído e curvas ---------- */

function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/* Ruído de valor suave em [-1, 1]: contínuo, sem saltos. */
function signedNoise(x) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return (hash(i) * (1 - u) + hash(i + 1) * u) * 2 - 1;
}

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function fract(v) {
  return v - Math.floor(v);
}

/* Curva suave por pontos médios entre os índices a e b: nunca estoura a
   amplitude e dá a leitura fluida da linha em qualquer tamanho. */
function buildPath(ys, a = 0, b = ys.length - 1) {
  let d = `M${a * STEP} ${ys[a].toFixed(1)}`;
  for (let i = a + 1; i < b; i++) {
    const mx = i * STEP + STEP / 2;
    const my = (ys[i] + ys[i + 1]) / 2;
    d += ` Q${i * STEP} ${ys[i].toFixed(1)} ${mx} ${my.toFixed(1)}`;
  }
  if (b > a) d += ` L${b * STEP} ${ys[b].toFixed(1)}`;
  return d;
}

/* Onda calma no instante zero: usada como desenho inicial (sem JS ou com
   movimento reduzido), e o motor parte dela. */
function calmShape(key) {
  const P = TUNING[key];
  const ys = [];
  for (let x = 0; x <= VIEW_W; x += STEP) {
    let y = 0;
    for (let i = 0; i < 3; i++) {
      y += P.weights[i] * Math.sin(TAU * P.cycles[i] * (x / VIEW_W) + P.phase * (i + 1));
    }
    ys.push(MID_Y + y * P.amp * 0.9);
  }
  return buildPath(ys);
}

export const STATIC_D = {
  leak: calmShape("leak"),
  muza: calmShape("muza")
};

export function lineState(state) {
  if (state === "speaking" || state === "voice") return "speaking";
  if (state === "executing" || state === "tools" || state === "tool") return "executing";
  if (state === "waiting") return "waiting";
  if (state === "thinking" || state === "working") return "thinking";
  return "idle";
}

/* ---------- Tipagem ativa (sincroniza a fala com o chat) ---------- */

const typingFeed = { leak: "", muza: "" };

export function setAgentTyping(agent, text) {
  const key = AGENTS[agent] ? agent : "leak";
  typingFeed[key] = String(text || "");
}

export function getAgentTyping(agent) {
  const key = AGENTS[agent] ? agent : "leak";
  return typingFeed[key];
}

/* ---------- SVG estático (fallback e testes) ---------- */

export function agentMascotSVG(agentKey = "leak", state = "idle", size = 24) {
  const key = AGENTS[agentKey] ? agentKey : "leak";
  const uid = `otl${++lineUid}`;
  const current = lineState(state);
  const height = Math.max(12, Math.round(Number(size) || 24));
  const width = Math.round(height * 1.9);
  const d = STATIC_D[key];
  return `<svg id="${uid}" class="ot-line ot-line-${key}" xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${VIEW_W} ${VIEW_H}" preserveAspectRatio="none" data-agent="${key}" data-state="${current}" role="img" aria-label="${AGENTS[key].name}">
      <path class="ot-line-glow" d="${d}" fill="none" stroke="currentColor" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.14" vector-effect="non-scaling-stroke"/>
      <path class="ot-line-spark" d="" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0" vector-effect="non-scaling-stroke"/>
      <path class="ot-line-stroke" d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.94" vector-effect="non-scaling-stroke"/>
    </svg>`;
}

/* Invólucro usado em marcas estáticas. */
export function mascotSVG(size = 24, agentKey = "leak", state = "idle") {
  const key = AGENTS[agentKey] ? agentKey : "leak";
  const current = lineState(state);
  return `<span class="ot-mascot ot-mascot-${key}" data-agent="${key}" data-state="${current}" aria-hidden="true">${agentMascotSVG(key, state, size)}</span>`;
}

/* ---------- Motor de movimento orgânico ---------- */

export function createLineInstance(key) {
  const resolved = AGENTS[key] ? key : "leak";
  return {
    key: resolved,
    w: { idle: 1, waiting: 0, thinking: 0, speaking: 0, executing: 0 },
    syllable: null,
    syllCount: 0,
    typingLen: 0,
    charEnergy: 0,
    pauseUntil: 0,
    typingOn: false,
    thinkT: 0,
    execT: 0,
    lastD: "",
    lastGlowD: "",
    lastSparkD: "",
    lastSparkOp: "",
    glow: null,
    spark: null,
    stroke: null
  };
}

/* Sílaba: intervalo curto de fala com altura e duração próprias; de vez em
   quando entra uma pausa maior, como quem respira entre frases. Usada quando
   não há digitação acontecendo (janela curta de fala da resposta pronta). */
function makeSyllable(inst, P, from) {
  const base = P.seed * 11.3;
  const r = (n) => hash(base + inst.syllCount * 5.7 + n * 2.3);
  inst.syllCount += 1;
  let gap = 0.025 + r(1) * 0.06;
  if (r(2) > 0.85) gap += (0.22 + r(3) * 0.4) / P.speechRate;
  const dur = (0.15 + r(4) * 0.3) / P.speechRate;
  const amp = 0.5 + r(5) * 0.5;
  const start = from + gap;
  return { start, end: start + dur, dur, amp, tone: r(6) };
}

function speechEnvelope(inst, sp, P) {
  if (!inst.syllable) inst.syllable = makeSyllable(inst, P, sp);
  let s = inst.syllable;
  let guard = 0;
  while (sp >= s.end && guard < 12) {
    s = makeSyllable(inst, P, s.end);
    guard += 1;
  }
  inst.syllable = s;
  if (sp < s.start) return 0.11;
  const u = (sp - s.start) / s.dur;
  if (u >= 1) return 0.11;
  const attack = smoothstep(0, 0.16, u);
  const release = 1 - smoothstep(0.68, 1, u);
  const flutter = 0.84 + 0.16 * Math.sin(u * TAU * 1.5 + s.tone * 6.3);
  return Math.max(0.11, s.amp * attack * release * flutter);
}

/* Micro-pausa depois de um caractere: espaços e pontuação seguram a voz por
   um instante, como quem respira entre palavras e frases. */
function breakAfter(ch, r) {
  if (ch === "\n") return 0.22 + r * 0.1;
  if (ch === "." || ch === "!" || ch === "?" || ch === "…") return 0.2 + r * 0.14;
  if (ch === "," || ch === ";" || ch === ":") return 0.12 + r * 0.08;
  if (ch === " " || ch === "\t") return 0.07 + r * 0.07;
  return 0;
}

/* Força de cada caractere novo: letras valem quase cheio, espaços e
   pontuação valem menos (a voz abaixa ali). */
function chunkEnergy(text, from, to, seed) {
  let peak = 0;
  for (let i = from; i < to; i++) {
    const ch = text[i];
    const r = hash(seed * 37.1 + i * 1.73);
    let w;
    if (ch === " " || ch === "\t" || ch === "\n") w = 0.3;
    else if (".!?…,;:—–-".includes(ch)) w = 0.3;
    else if ("()[]\"'`*#/\\|<>{}".includes(ch)) w = 0.5;
    else w = 0.7 + r * 0.3;
    if (w > peak) peak = w;
  }
  return peak;
}

/* Envelope da fala. Com texto sendo digitado, segue os caracteres que
   aparecem (energia + micro-pausas). Sem texto (janela de fala da resposta
   pronta), usa as sílabas sorteadas. */
function speechEnv(inst, P, t, dt, sp, typedText) {
  const typingNow = typedText.length > 0;
  if (typingNow) {
    inst.typingOn = true;
    const len = typedText.length;
    if (len !== inst.typingLen) {
      if (len > inst.typingLen) {
        const from = Math.max(inst.typingLen, len - 24);
        const peak = chunkEnergy(typedText, from, len, P.seed);
        inst.charEnergy = Math.max(inst.charEnergy * 0.5, peak);
        const tail = typedText[len - 1];
        const pause = breakAfter(tail, hash(P.seed * 17.3 + len * 0.71));
        if (pause > 0) {
          inst.pauseUntil = Math.max(inst.pauseUntil, t + pause / P.speechRate);
          inst.charEnergy *= tail === " " || tail === "\t" || tail === "\n" ? 0.5 : 0.62;
        }
      } else {
        /* Texto novo (outra resposta): recomeça a energia. */
        inst.charEnergy = 0;
        inst.pauseUntil = 0;
      }
      inst.typingLen = len;
    }
    inst.charEnergy += (0 - inst.charEnergy) * (1 - Math.exp(-dt / 0.12));
    let env;
    if (t < inst.pauseUntil) {
      env = 0.08 + 0.03 * inst.charEnergy;
    } else {
      const tone =
        0.72 + 0.28 * Math.sin(sp * TAU * P.speechRate * 1.65 + P.phase * 2 + inst.charEnergy * 2.4);
      env = 0.08 + inst.charEnergy * 0.92 * tone;
    }
    return clamp(env, 0.08, 1);
  }
  if (inst.typingOn) {
    inst.typingOn = false;
    inst.typingLen = 0;
    inst.charEnergy = 0;
    inst.pauseUntil = 0;
  }
  return speechEnvelope(inst, sp, P);
}

/* Desenha um quadro da linha: recebe o estado alvo, o relógio do agente, o
   delta em segundos e o texto que está sendo digitado (se houver). */
export function drawLineFrame(inst, targetState, t, dt, typedText = "") {
  if (!inst || !inst.stroke || !inst.glow) return;
  const P = TUNING[inst.key];
  const seed = P.seed;
  const target = lineState(targetState);
  const w = inst.w;

  /* Mistura contínua entre estados: cada peso caminha para 0 ou 1. */
  let tot = 0;
  for (let i = 0; i < STATES.length; i++) {
    const s = STATES[i];
    const goal = s === target ? 1 : 0;
    const cur = w[s];
    if (cur !== goal) {
      const tau = goal > cur ? STATE_IN : STATE_OUT;
      let next = cur + (goal - cur) * (1 - Math.exp(-dt / tau));
      if (Math.abs(goal - next) < 0.003) next = goal;
      w[s] = next;
    }
    tot += w[s];
  }
  if (tot <= 0) {
    w.idle = 1;
    tot = 1;
  }
  const wIdle = w.idle / tot;
  const wWait = w.waiting / tot;
  const wThink = w.thinking / tot;
  const wSpeak = w.speaking / tot;
  const wExec = w.executing / tot;

  const sp = t * P.tempo;
  const ph = P.phase + 0.62 * signedNoise(sp * 0.12 + seed + 3.1);
  const slow = signedNoise(sp * 0.22 + seed * 1.7 + 11);
  const slower = signedNoise(sp * 0.085 + seed * 3.1 + 53);
  const breath = Math.sin(
    sp * TAU * P.breatheHz + P.phase + 0.72 * signedNoise(sp * 0.16 + seed * 2.1 + 7) + 0.45 * slow
  );
  const rest = smoothstep(0.48, 0.95, signedNoise(sp * 0.5 + seed * 2.3 + 71));
  const baseAmp = P.amp * (0.84 + 0.15 * slow + 0.1 * slower + 0.15 * breath);
  const calmAmp = baseAmp * (1 - 0.76 * rest);
  const drift = 0.75 * signedNoise(sp * 0.1 + seed + 29);

  /* Tempo dentro de cada atividade: a tensão de pensar e a intensidade de
     executar sobem devagar e param quando o estado sai. */
  if (target === "thinking") inst.thinkT = Math.min(30, inst.thinkT + dt);
  else if (wThink < 0.02) inst.thinkT = 0;
  if (target === "executing") inst.execT = Math.min(40, inst.execT + dt);
  else if (wExec < 0.02) inst.execT = 0;

  /* Fala e envelope. */
  const speakingOn = target === "speaking" || wSpeak > 0.004;
  let env = 0;
  let voiceAmp = 0;
  if (speakingOn) {
    env = speechEnv(inst, P, t, dt, sp, typedText);
    const segMood = 0.58 + 0.42 * (0.5 + 0.5 * signedNoise(sp * 0.26 + seed * 8.7 + 23));
    voiceAmp = P.amp * 2.7 * segMood * (0.86 + 0.14 * slow);
  } else {
    inst.syllable = null;
    inst.syllCount = 0;
    inst.typingLen = 0;
    inst.charEnergy = 0;
    inst.pauseUntil = 0;
    inst.typingOn = false;
  }

  /* Aguardando: respiro ocasional mais fundo, com o resto igual ao idle. */
  const inhaleCycle = sp * 0.17 + 0.55 * signedNoise(sp * 0.09 + seed * 2.1 + 9);
  const inhaleSwell = Math.pow(0.5 + 0.5 * Math.sin(TAU * inhaleCycle + seed), 3);
  const inhaleGate = smoothstep(-0.5, 0.0, signedNoise(sp * 0.22 + seed * 5.3 + 47));
  const inhale = inhaleSwell * inhaleGate;
  /* No respiro fundo a micro-pausa some e a onda cresce de verdade. */
  const waitAmp = baseAmp * (1 - 0.76 * rest * (1 - inhale)) * (1 + 0.65 * inhale);

  /* Pensando: varredura com pulso de luz e nó ocasional; tensão crescente.
     A amplitude não depende da micro-pausa do idle, para a tensão ficar
     legível enquanto o agente procura. */
  const tension = 1 - Math.exp(-inst.thinkT / 4.2);
  const thinkAmp = baseAmp * (0.56 + 0.36 * tension);
  const thinkFlow = 1 + 0.5 * tension;
  const scanGate =
    wThink > 0.002 ? smoothstep(-0.55, -0.1, signedNoise(sp * 0.45 + seed * 5.1 + 19)) : 0;
  const scanSweep =
    0.5 +
    0.5 *
      Math.sin(
        sp * 0.66 + 0.85 * Math.sin(sp * 0.23 + seed * 1.3) + 0.5 * signedNoise(sp * 0.29 + seed * 2.7 + 3)
      );
  const scanX = 7 + 106 * scanSweep;
  const knotPhase = fract(sp * 0.1 + 0.6 * signedNoise(sp * 0.06 + seed * 7.3 + 37));
  const knotGate = smoothstep(0, 0.14, knotPhase) * (1 - smoothstep(0.3, 0.42, knotPhase));
  const knotX = 20 + 80 * (0.5 + 0.5 * signedNoise(sp * 0.09 + seed * 3.3 + 5));
  const knotW = 6.5 + 1.5 * signedNoise(sp * 0.33 + seed + 2);

  /* Executando: trilhas que se separam e voltam, pacotes de luz num sentido
     só, intensidade que sobe devagar com o tempo. */
  const ramp = 1 - Math.exp(-inst.execT / 5.5);
  const execFlow = 1.25 + 0.5 * ramp;
  const execAmp = calmAmp * (0.72 + 0.16 * ramp);
  const splitPhase = fract(sp * 0.42 + 0.7 * signedNoise(sp * 0.17 + seed * 6.1 + 17));
  const splitGate =
    wExec > 0.002 ? smoothstep(0, 0.16, splitPhase) * (1 - smoothstep(0.62, 0.78, splitPhase)) : 0;
  const splitSep = wExec * (2.2 + 0.9 * slow + 0.9 * ramp) * splitGate;
  const splitCX = 60 + 26 * signedNoise(sp * 0.21 + seed * 2.9 + 7);
  const splitHL = (15 + 9 * signedNoise(sp * 0.27 + seed * 1.7 + 23)) * Math.min(1, splitGate * 1.2);
  const pktPhase = fract(sp * 0.21 + 0.1 + 0.12 * signedNoise(sp * 0.14 + seed * 3.1 + 57));
  const pktFade = smoothstep(0, 0.08, pktPhase) * (1 - smoothstep(0.92, 1, pktPhase));
  const pktX = 8 + 104 * pktPhase;
  const pktStrength = wExec * pktFade * (1 - 0.85 * Math.min(1, splitGate));

  const ys = [];
  for (let x = 0; x <= VIEW_W; x += STEP) {
    const u = x / VIEW_W;
    let wave = 0;
    let waveT = 0;
    let waveS = 0;
    let waveE = 0;
    for (let i = 0; i < 3; i++) {
      const dir = i === 1 ? 1 : -1;
      const baseArg = TAU * P.cycles[i] * u + ph * (i + 1);
      const travel = sp * dir * (0.85 + i * 0.5);
      wave += P.weights[i] * Math.sin(baseArg + travel);
      waveT += P.weights[i] * Math.sin(baseArg + travel * thinkFlow);
      waveE += P.weights[i] * Math.sin(baseArg + travel * execFlow);
      waveS += P.speechWeights[i] * Math.sin(
        TAU * P.speechCycles[i] * u + P.phase * (i + 1) + sp * P.speechRate * dir * (2.2 + i * 1.1)
      );
    }

    const yIdle = wave * calmAmp + drift;
    const yWait = wave * waitAmp + drift - 1.5 * inhale;

    let yThink = waveT * thinkAmp + drift * 0.6;
    const sdx = (x - scanX) / 11;
    if (scanGate > 0.01) {
      yThink += Math.exp(-sdx * sdx) * scanGate * thinkAmp * 0.55 * Math.sin(sdx * 2.1 + sp * 2.4 + seed * 2);
    }
    if (knotGate > 0.01) {
      const kk = (x - knotX) / knotW;
      const kexp = Math.exp(-kk * kk);
      /* Dobra em S: sobe de um lado e desce do outro, e se desfaz. */
      const knotShape = kk * kexp * 1.35 + 0.9 * Math.sin(kk * 1.9) * Math.exp(-kk * kk * 0.45);
      yThink += knotGate * knotShape * thinkAmp * (0.7 + 0.4 * tension) * 0.85;
    }

    let yExec = waveE * execAmp + drift * 0.65;
    if (wExec > 0.01) {
      yExec += 0.16 * execAmp * ramp * Math.sin(TAU * 5.2 * u - sp * (2.2 + 0.8 * ramp) + seed);
      const pdx = (x - pktX) / 7;
      yExec += Math.exp(-pdx * pdx) * pktStrength * execAmp * 0.32 * Math.sin(pdx * 2.2 + sp * 3.1 + seed);
    }

    let ySpeak = 0;
    if (wSpeak > 0.004 || target === "speaking") {
      const wobble = signedNoise(x * 0.14 + sp * 0.9 + seed * 4.1 + 17);
      ySpeak = waveS * (0.55 + 0.45 * wobble) * env * voiceAmp;
    }

    const mixed = wIdle * yIdle + wWait * yWait + wThink * yThink + wSpeak * ySpeak + wExec * yExec;
    ys.push(clamp(MID_Y + mixed, 3.2, 32.8));
  }

  const n = ys.length - 1;
  let strokeD = buildPath(ys, 0, n);

  /* Brilho extra: trechos repetidos na mesma linha deixam o pulso de luz
     (pensando) e os pacotes (executando) visíveis sem outro elemento. */
  const overlays = [];
  if (wThink > 0.02 && scanGate > 0.02) {
    const hw = 10 * scanGate * wThink * (0.7 + 0.3 * tension);
    if (hw > 1.2) {
      const ia = Math.max(0, Math.min(n, Math.round((scanX - hw) / STEP)));
      const ib = Math.max(0, Math.min(n, Math.round((scanX + hw) / STEP)));
      if (ib - ia >= 2) overlays.push(buildPath(ys, ia, ib));
    }
  }
  if (pktStrength > 0.03) {
    const hw = 6.5 * pktStrength;
    const ia = Math.max(0, Math.min(n, Math.round((pktX - hw) / STEP)));
    const ib = Math.max(0, Math.min(n, Math.round((pktX + hw) / STEP)));
    if (ib - ia >= 2) overlays.push(buildPath(ys, ia, ib));
  }

  /* Executando: a linha abre em duas trilhas finas e volta a se encontrar. */
  if (splitSep > 0.25) {
    const ia = Math.max(2, Math.min(n - 2, Math.round((splitCX - splitHL) / STEP)));
    const ib = Math.max(2, Math.min(n - 2, Math.round((splitCX + splitHL) / STEP)));
    if (ib - ia >= 4) {
      const upper = ys.slice();
      const lower = ys.slice();
      const flow = sp * (2.4 + 0.8 * ramp);
      for (let i = ia; i <= ib; i++) {
        const p = (i - ia) / (ib - ia);
        const arch = Math.sin(Math.PI * p);
        const sep = splitSep * arch;
        const up = sep + 0.28 * sep * arch * Math.sin(TAU * 1.4 * p - flow + seed);
        const lo = sep + 0.28 * sep * arch * Math.sin(TAU * 1.4 * p - flow * 0.8 + 1.7);
        upper[i] = clamp(ys[i] - up, 3.2, 32.8);
        lower[i] = clamp(ys[i] + lo, 3.2, 32.8);
      }
      strokeD = `${buildPath(ys, 0, ia)} ${buildPath(upper, ia, ib)} ${buildPath(lower, ia, ib)} ${buildPath(
        ys,
        ib,
        n
      )}`;
    }
  }

  let glowD = strokeD;
  if (overlays.length) {
    const extra = ` ${overlays.join(" ")}`;
    strokeD += extra;
    glowD += extra;
  }
  if (strokeD !== inst.lastD) {
    inst.lastD = strokeD;
    inst.stroke.setAttribute("d", strokeD);
  }
  if (glowD !== inst.lastGlowD) {
    inst.lastGlowD = glowD;
    inst.glow.setAttribute("d", glowD);
  }

  /* Faísca: trecho curto e mais largo acompanhando o pulso de luz de pensar
     e os pacotes de executar, para a luz viajando ficar bem legível. */
  let sparkD = "";
  let sparkOp = 0;
  if (wThink > 0.02 && scanGate > 0.02) {
    const hw = 8 * scanGate * wThink * (0.7 + 0.3 * tension);
    const ia = Math.max(0, Math.min(n, Math.round((scanX - hw) / STEP)));
    const ib = Math.max(0, Math.min(n, Math.round((scanX + hw) / STEP)));
    if (ib - ia >= 2) {
      sparkD = buildPath(ys, ia, ib);
      sparkOp = 0.5 * wThink * scanGate;
    }
  }
  if (pktStrength > 0.04 && splitSep <= 0.25) {
    const hw = 5 * pktStrength;
    const ia = Math.max(0, Math.min(n, Math.round((pktX - hw) / STEP)));
    const ib = Math.max(0, Math.min(n, Math.round((pktX + hw) / STEP)));
    if (ib - ia >= 2) {
      const pd = buildPath(ys, ia, ib);
      sparkD = sparkD ? `${sparkD} ${pd}` : pd;
      sparkOp = Math.max(sparkOp, 0.55 * pktStrength);
    }
  }
  if (inst.spark) {
    if (sparkD !== inst.lastSparkD) {
      inst.lastSparkD = sparkD;
      inst.spark.setAttribute("d", sparkD);
    }
    const op = sparkOp.toFixed(3);
    if (op !== inst.lastSparkOp) {
      inst.lastSparkOp = op;
      inst.spark.setAttribute("stroke-opacity", op);
    }
  }

  const breath01 = 0.5 + 0.5 * breath;
  const env01 = Math.min(1, env);
  const glow =
    0.1 +
    0.07 * breath01 +
    0.05 * (1 - rest) +
    wWait * 0.2 * inhale +
    wThink * (0.05 * tension + 0.05 * scanGate) +
    wSpeak * (0.06 + 0.08 * env01) +
    wExec * (0.04 + 0.045 * ramp + 0.035 * splitGate);
  const alpha = Math.min(
    1,
    0.88 +
      0.1 * breath01 +
      wSpeak * (0.02 + 0.025 * env01) +
      wThink * 0.035 * tension +
      wExec * 0.03 * ramp +
      wWait * 0.03 * inhale
  );
  inst.glow.setAttribute("stroke-opacity", glow.toFixed(3));
  inst.stroke.setAttribute("stroke-opacity", alpha.toFixed(3));
}

/* Volta a linha ao desenho calmo (sem motor ou com movimento reduzido). */
export function resetLineFrame(inst, key) {
  if (!inst) return;
  const resolved = AGENTS[key] ? key : inst.key;
  const d = STATIC_D[resolved];
  if (inst.stroke) {
    inst.stroke.setAttribute("d", d);
    inst.stroke.setAttribute("stroke-opacity", "0.94");
  }
  if (inst.glow) {
    inst.glow.setAttribute("d", d);
    inst.glow.setAttribute("stroke-opacity", "0.14");
  }
  if (inst.spark) {
    inst.spark.setAttribute("d", "");
    inst.spark.setAttribute("stroke-opacity", "0");
  }
  inst.lastD = d;
  inst.lastGlowD = d;
  inst.lastSparkD = "";
  inst.lastSparkOp = "0";
}

/* Expostos para diagnóstico, testes e sonda visual. */
export const LINE_TUNING = TUNING;
export const LINE_VIEW = { width: VIEW_W, height: VIEW_H };
