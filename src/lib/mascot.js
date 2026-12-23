/* Leak e Muza: robôs-redondos em SVG inline.
   Leak é o robô ciano com antena e orelha redonda à esquerda; Muza é o robô
   dourado com coroa, orelha à direita e braços metálicos. O desenho segue a
   arte de referência: traço escuro grosso, sombreado chapado, olhos severos
   em meia-lua e pés em cápsula. Os estados só mexem nas peças. */

export const AGENTS = {
  leak: { name: 'Leak', color: '#34d399' },
  muza: { name: 'Muza', color: '#fbbf24' },
}

let mascotUid = 0

const VIEW_W = 128
const VIEW_H = 164

const PALETTES = {
  leak: {
    line: '#041a20',
    seam: '#168a9b',
    lineSoft: '#0b3a45',
    shell0: '#3acfd0', shell1: '#1e9fb0', shell2: '#0d6b82',
    face0: '#6fe9df', face1: '#3ad6cf', face2: '#27bcc2',
    cap0: '#7ceee4', cap1: '#48d6d0',
    ear0: '#54e3da', ear1: '#28b8c1',
    core0: '#b9f8f2', core1: '#5fe1da',
    limb0: '#64e5dd', limb1: '#2cbac2',
    pupil0: '#7aefe6', pupil1: '#48dcd5',
    foot0: '#64e3db', foot1: '#33c2c8',
    footBack0: '#3fd0d3', footBack1: '#1a90a5',
    toe0: '#9cf4eb', toe1: '#48ddd6',
    glow: '#8ff5ec',
    highlight: '#ffffff',
  },
  muza: {
    line: '#1b0f03',
    seam: '#c2760f',
    lineSoft: '#4a2a06',
    shell0: '#f6ac28', shell1: '#e0901c', shell2: '#bd700f',
    face0: '#ffd55c', face1: '#fdbc33', face2: '#f4a51c',
    cap0: '#ffe27a', cap1: '#fbb92e',
    ear0: '#fcc63f', ear1: '#ef9f1e',
    core0: '#fff0b0', core1: '#fbc63c',
    limb0: '#fdcb4a', limb1: '#ee9c1b',
    pupil0: '#ffdc62', pupil1: '#fcc23a',
    foot0: '#fdc845', foot1: '#f2a623',
    footBack0: '#efa01e', footBack1: '#c87a0f',
    toe0: '#ffe17d', toe1: '#f9b62c',
    glow: '#ffe27a',
    highlight: '#fff6d6',
    metal0: '#cdcbc8', metal1: '#737170',
    crown0: '#fdc63e', crown1: '#e3951c',
    ball0: '#ffe17a', ball1: '#f6b025',
  },
}

function mascotStar(cx, cy, r) {
  const k = Math.round(r * 0.3 * 100) / 100
  return `M${cx} ${cy - r} L${cx + k} ${cy - k} L${cx + r} ${cy} L${cx + k} ${cy + k} L${cx} ${cy + r} L${cx - k} ${cy + k} L${cx - r} ${cy} L${cx - k} ${cy - k} Z`
}

/* Olhos em meia-lua: a tampa é um semicírculo escuro cortado pela diagonal
   (canto de fora alto, canto de dentro baixo) e a pupila é outra meia-lua
   clara encaixada dentro dela. */
function eyeSet(list, c, p) {
  const lids = list.map((e) =>
    `<g transform="translate(${e.cx} ${e.cy}) rotate(${e.deg})"><path d="M ${-e.r} 0 A ${e.r} ${e.r} 0 0 0 ${e.r} 0 Z" fill="${c.line}"/></g>`
  ).join('')
  const pupils = list.map((e) => {
    const pr = +(e.r * 0.42).toFixed(2)
    const po = +(e.r * 0.27).toFixed(2)
    return `<g transform="translate(${e.cx} ${e.cy}) rotate(${e.deg})"><path d="M ${-pr} ${po} A ${pr} ${pr} 0 0 0 ${pr} ${po} Z" fill="url(#${p}-pupil)"/></g>`
  }).join('')
  return `<g class="ot-bot-eyes">${lids}<g class="ot-bot-pupils">${pupils}</g></g>`
}

function defs(c, p, clipX, clipY, clipRX, clipRY) {
  return `<defs>
    <radialGradient id="${p}-shell" cx="32%" cy="22%" r="92%">
      <stop offset="0%" stop-color="${c.shell0}"/>
      <stop offset="52%" stop-color="${c.shell1}"/>
      <stop offset="100%" stop-color="${c.shell2}"/>
    </radialGradient>
    <radialGradient id="${p}-face" cx="30%" cy="20%" r="95%">
      <stop offset="0%" stop-color="${c.face0}"/>
      <stop offset="50%" stop-color="${c.face1}"/>
      <stop offset="100%" stop-color="${c.face2}"/>
    </radialGradient>
    <linearGradient id="${p}-cap" x1="0.1" y1="0" x2="0.7" y2="1">
      <stop offset="0%" stop-color="${c.cap0}"/>
      <stop offset="100%" stop-color="${c.cap1}"/>
    </linearGradient>
    <linearGradient id="${p}-ear" x1="0.15" y1="0" x2="0.85" y2="1">
      <stop offset="0%" stop-color="${c.ear0}"/>
      <stop offset="100%" stop-color="${c.ear1}"/>
    </linearGradient>
    <radialGradient id="${p}-core" cx="38%" cy="30%" r="80%">
      <stop offset="0%" stop-color="${c.core0}"/>
      <stop offset="100%" stop-color="${c.core1}"/>
    </radialGradient>
    <linearGradient id="${p}-limb" x1="0" y1="0" x2="0.2" y2="1">
      <stop offset="0%" stop-color="${c.limb0}"/>
      <stop offset="100%" stop-color="${c.limb1}"/>
    </linearGradient>
    <linearGradient id="${p}-pupil" x1="0" y1="0" x2="0.2" y2="1">
      <stop offset="0%" stop-color="${c.pupil0}"/>
      <stop offset="100%" stop-color="${c.pupil1}"/>
    </linearGradient>
    <linearGradient id="${p}-foot" x1="0.25" y1="0" x2="0.75" y2="1">
      <stop offset="0%" stop-color="${c.foot0}"/>
      <stop offset="100%" stop-color="${c.foot1}"/>
    </linearGradient>
    <linearGradient id="${p}-footback" x1="0" y1="0" x2="0.3" y2="1">
      <stop offset="0%" stop-color="${c.footBack0}"/>
      <stop offset="100%" stop-color="${c.footBack1}"/>
    </linearGradient>
    <linearGradient id="${p}-toe" x1="0.2" y1="0" x2="0.8" y2="1">
      <stop offset="0%" stop-color="${c.toe0}"/>
      <stop offset="100%" stop-color="${c.toe1}"/>
    </linearGradient>
    <linearGradient id="${p}-metal" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${c.metal0 || '#cdcbc8'}"/>
      <stop offset="100%" stop-color="${c.metal1 || '#737170'}"/>
    </linearGradient>
    <linearGradient id="${p}-crown" x1="0" y1="0" x2="1" y2="0.3">
      <stop offset="0%" stop-color="${c.crown0 || c.limb0}"/>
      <stop offset="100%" stop-color="${c.crown1 || c.limb1}"/>
    </linearGradient>
    <radialGradient id="${p}-ball" cx="36%" cy="28%" r="80%">
      <stop offset="0%" stop-color="${c.ball0 || c.limb0}"/>
      <stop offset="100%" stop-color="${c.ball1 || c.limb1}"/>
    </radialGradient>
    <clipPath id="${p}-clip"><ellipse cx="${clipX}" cy="${clipY}" rx="${clipRX}" ry="${clipRY}"/></clipPath>
  </defs>`
}

function fx(c, p, kind) {
  const m = kind === 'muza'
  const spark = m ? [[50, 141, 2.3], [95, 143, 2.1], [73, 135, 1.9]] : [[50, 137, 2.3], [98, 139, 2.1], [74, 131, 1.9]]
  const stars = m ? [[12, 58, 5.8], [117, 54, 5.2], [24, 22, 4.8], [112, 20, 4.4]] : [[12, 60, 5.8], [116, 56, 5.2], [26, 24, 4.8], [102, 22, 4.4]]
  return `<g class="ot-bot-fx">
      ${spark.map((s, i) => `<circle class="ot-bot-spark ot-bot-spark-${i + 1}" cx="${s[0]}" cy="${s[1]}" r="${s[2]}" fill="${c.glow}"/>`).join('')}
      ${stars.map((s, i) => `<path class="ot-bot-star ot-bot-star-${i + 1}" d="${mascotStar(s[0], s[1], s[2])}" fill="${c.glow}"/>`).join('')}
    </g>`
}

/* ---------- Leak ---------- */

function leakArt(p) {
  const c = PALETTES.leak
  const eyes = eyeSet([
    { cx: 68.75, cy: 81.3, deg: 20.9, r: 16.9 },
    { cx: 108.15, cy: 80.3, deg: -38.3, r: 11.35 },
  ], c, p)

  return `${defs(c, p, 70, 98, 56, 62)}
    <ellipse class="ot-bot-shadow" cx="65" cy="160" rx="46" ry="4.8" fill="#000" opacity="0.35"/>
    <ellipse class="ot-bot-ring" cx="65" cy="159" rx="50" ry="6.2" fill="none" stroke="${c.glow}" stroke-width="1.4" stroke-dasharray="5 7"/>
    <g class="ot-bot-body">
      <ellipse class="ot-bot-shell" cx="70" cy="98" rx="56" ry="62" fill="url(#${p}-shell)" stroke="${c.line}" stroke-width="2.6"/>

      <g clip-path="url(#${p}-clip)">
        <ellipse cx="68.5" cy="91.5" rx="48.5" ry="55.5" fill="url(#${p}-face)" stroke="${c.seam}" stroke-width="2.2"/>
        <path d="M 15 102 C 20 126 40 148 68 156 C 44 153 25 136 18 108 Z" fill="${c.shell2}" opacity="0.32"/>
        <path d="M 115 112 C 124 128 113 149 92 157 C 108 145 118 129 115 112 Z" fill="${c.shell2}" opacity="0.35"/>
        <path d="M 26 82 C 30 64 44 49 62 43 C 50 53 40 66 35 84 Z" fill="${c.highlight}" opacity="0.12"/>
        <path d="M 22 110 C 31 123 43 132 57 137" fill="none" stroke="${c.seam}" stroke-width="2" stroke-linecap="round" opacity="0.6"/>
        <path d="M 112 112 C 108 124 100 132 89 137" fill="none" stroke="${c.seam}" stroke-width="2" stroke-linecap="round" opacity="0.6"/>
      </g>
      <ellipse cx="32.5" cy="57" rx="2.4" ry="3.6" fill="${c.highlight}" opacity="0.25" transform="rotate(28 32.5 57)"/>

      <path d="M 43 50 C 45 40 56 35.5 70 35.5 C 86 35.5 99.5 44 103 58 C 96 65 87 64 79 60 C 68 54 56 48 43 50 Z" fill="url(#${p}-cap)" stroke="${c.seam}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M 50 47 C 55 41 63 38.6 71 38.4" fill="none" stroke="${c.highlight}" stroke-width="2" stroke-linecap="round" opacity="0.4"/>

      <g class="ot-bot-antenna">
        <circle class="ot-bot-ball-halo" cx="44" cy="11.2" r="11" fill="none" stroke="${c.glow}" stroke-width="1.6"/>
        <circle class="ot-bot-ping ot-bot-ping-1" cx="44" cy="11.2" r="11" fill="none" stroke="${c.glow}" stroke-width="1.8"/>
        <circle class="ot-bot-ping ot-bot-ping-2" cx="44" cy="11.2" r="11" fill="none" stroke="${c.glow}" stroke-width="1.8"/>
        <path d="M 55 25.5 L 47 18.2 L 50.6 14.2 L 61.6 23.2 Z" fill="${c.limb0}" stroke="${c.line}" stroke-width="2.2" stroke-linejoin="round"/>
        <ellipse cx="59.8" cy="37" rx="10.8" ry="4.6" fill="${c.cap1}" stroke="${c.line}" stroke-width="2.4"/>
        <path d="M 52.6 24.2 L 62.6 24.2 C 64.6 28 67.6 31 69.4 35.8 A 10.8 4.6 0 0 1 49.2 36.1 C 50.8 31 51.8 28 52.6 24.2 Z" fill="url(#${p}-cap)" stroke="${c.line}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M 55 27 L 55.8 32.5" fill="none" stroke="${c.highlight}" stroke-width="1.5" stroke-linecap="round" opacity="0.45"/>
        <circle cx="44" cy="11.2" r="7.2" fill="url(#${p}-limb)" stroke="${c.line}" stroke-width="2.4"/>
        <ellipse cx="41.8" cy="8.8" rx="1.9" ry="1.1" fill="${c.highlight}" opacity="0.75" transform="rotate(-30 41.8 8.8)"/>
      </g>

      <g class="ot-bot-ear">
        <ellipse cx="17.8" cy="92.8" rx="14" ry="20" fill="url(#${p}-ear)" stroke="${c.line}" stroke-width="2.6"/>
        <path d="M 6.6 100.5 A 14 20 0 0 0 21 111.6" fill="none" stroke="${c.shell2}" stroke-width="3.6" stroke-linecap="round" opacity="0.5"/>
        <ellipse cx="17.8" cy="92.6" rx="8.8" ry="12.8" fill="${c.ear1}" stroke="${c.line}" stroke-width="2.2"/>
        <ellipse class="ot-bot-ear-led" cx="17.8" cy="92" rx="4.7" ry="8.3" fill="url(#${p}-core)" stroke="${c.line}" stroke-width="1.8"/>
        <path d="M 14 87 C 15 85.6 16.4 84.8 18 84.6" fill="none" stroke="${c.highlight}" stroke-width="1.5" stroke-linecap="round" opacity="0.6"/>
      </g>

      ${eyes}
      <g class="ot-bot-eyes-happy">
        <path d="M 53 88 Q 64 76 78 85" fill="none" stroke="${c.line}" stroke-width="4.4" stroke-linecap="round"/>
        <path d="M 96 85 Q 107 76 117 83" fill="none" stroke="${c.line}" stroke-width="4" stroke-linecap="round"/>
      </g>

      <g class="ot-bot-arm ot-bot-arm-l">
        <ellipse cx="32.5" cy="122.5" rx="6.6" ry="8" fill="none" stroke="${c.line}" stroke-width="7.4"/>
        <ellipse cx="32.5" cy="122.5" rx="6.6" ry="8" fill="none" stroke="${c.limb0}" stroke-width="3.4"/>
        <path d="M 35 127.5 L 43 132.5" fill="none" stroke="${c.line}" stroke-width="11" stroke-linecap="round"/>
        <path d="M 35 127.5 L 43 132.5" fill="none" stroke="url(#${p}-limb)" stroke-width="6.4" stroke-linecap="round"/>
        <circle cx="46.5" cy="135.2" r="6.2" fill="url(#${p}-limb)" stroke="${c.line}" stroke-width="2.4"/>
        <circle cx="46.5" cy="135.2" r="2.5" fill="${c.limb1}" opacity="0.7"/>
        <path d="M 44.5 138.5 L 51 142" fill="none" stroke="${c.line}" stroke-width="10.4" stroke-linecap="round"/>
        <path d="M 44.5 138.5 L 51 142" fill="none" stroke="url(#${p}-limb)" stroke-width="5.8" stroke-linecap="round"/>
        <circle cx="53" cy="143.4" r="6.4" fill="url(#${p}-limb)" stroke="${c.line}" stroke-width="2.4"/>
        <circle cx="53" cy="143.4" r="2.3" fill="${c.limb1}" opacity="0.65"/>
        <path d="M 50.5 139.6 C 52 138.5 54 138.3 55.6 139" fill="none" stroke="${c.highlight}" stroke-width="1.5" stroke-linecap="round" opacity="0.55"/>
      </g>
      <g class="ot-bot-arm ot-bot-arm-r">
        <ellipse cx="118.6" cy="120.8" rx="5.2" ry="6.8" fill="none" stroke="${c.line}" stroke-width="6.8"/>
        <ellipse cx="118.6" cy="120.8" rx="5.2" ry="6.8" fill="none" stroke="${c.limb0}" stroke-width="3"/>
        <path d="M 117 125.5 L 112 131.5" fill="none" stroke="${c.line}" stroke-width="10.2" stroke-linecap="round"/>
        <path d="M 117 125.5 L 112 131.5" fill="none" stroke="url(#${p}-limb)" stroke-width="5.8" stroke-linecap="round"/>
        <circle cx="110.5" cy="133.5" r="5.6" fill="url(#${p}-limb)" stroke="${c.line}" stroke-width="2.3"/>
        <circle cx="110.5" cy="133.5" r="2.1" fill="${c.limb1}" opacity="0.65"/>
        <circle cx="105.5" cy="138" r="6" fill="url(#${p}-limb)" stroke="${c.line}" stroke-width="2.4"/>
        <path d="M 103.4 134.6 C 104.8 133.4 106.6 133.2 108 134" fill="none" stroke="${c.highlight}" stroke-width="1.5" stroke-linecap="round" opacity="0.5"/>
      </g>

      <g class="ot-bot-foot ot-bot-foot-l">
        <g transform="rotate(-5 61.4 144.8)">
          <ellipse cx="60.2" cy="140.2" rx="12.6" ry="13.2" fill="url(#${p}-footback)" stroke="${c.line}" stroke-width="2.8"/>
          <ellipse cx="61.6" cy="146.2" rx="13.2" ry="13.6" fill="url(#${p}-foot)" stroke="${c.line}" stroke-width="2.8"/>
          <ellipse cx="64.4" cy="146.8" rx="7.6" ry="10.2" fill="url(#${p}-toe)" stroke="${c.line}" stroke-width="2.2"/>
          <path d="M 53 138 C 54.8 134 57.6 131.4 61 130.6" fill="none" stroke="${c.highlight}" stroke-width="1.8" stroke-linecap="round" opacity="0.42"/>
        </g>
      </g>
      <g class="ot-bot-foot ot-bot-foot-r">
        <g transform="rotate(7 108.2 147.4)">
          <ellipse cx="107" cy="142.6" rx="13" ry="13.6" fill="url(#${p}-footback)" stroke="${c.line}" stroke-width="2.8"/>
          <ellipse cx="108.4" cy="148.6" rx="14" ry="14.2" fill="url(#${p}-foot)" stroke="${c.line}" stroke-width="2.8"/>
          <ellipse cx="111" cy="149.2" rx="8" ry="10.6" fill="url(#${p}-toe)" stroke="${c.line}" stroke-width="2.2"/>
          <path d="M 99.6 140.4 C 101.4 136.2 104.2 133.4 107.6 132.6" fill="none" stroke="${c.highlight}" stroke-width="1.8" stroke-linecap="round" opacity="0.42"/>
        </g>
      </g>

      ${fx(c, p, 'leak')}
    </g>`
}

/* ---------- Muza ---------- */

function ribbedTube(x1, y1, x2, y2, w, c, p, ribs = 2) {
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len
  const ny = dx / len
  let out = `<path d="M ${x1} ${y1} L ${x2} ${y2}" fill="none" stroke="${c.line}" stroke-width="${(w + 2.8).toFixed(2)}" stroke-linecap="round"/>`
  out += `<path d="M ${x1} ${y1} L ${x2} ${y2}" fill="none" stroke="url(#${p}-metal)" stroke-width="${w}" stroke-linecap="round"/>`
  out += `<path d="M ${(x1 - nx * w * 0.22).toFixed(2)} ${(y1 - ny * w * 0.22).toFixed(2)} L ${(x2 - nx * w * 0.22).toFixed(2)} ${(y2 - ny * w * 0.22).toFixed(2)}" fill="none" stroke="#ffffff" stroke-width="${(w * 0.16).toFixed(2)}" stroke-linecap="round" opacity="0.42"/>`
  for (let i = 1; i <= ribs; i++) {
    const t = i / (ribs + 1)
    const px = x1 + dx * t
    const py = y1 + dy * t
    out += `<path d="M ${(px - nx * w * 0.4).toFixed(2)} ${(py - ny * w * 0.4).toFixed(2)} L ${(px + nx * w * 0.4).toFixed(2)} ${(py + ny * w * 0.4).toFixed(2)}" fill="none" stroke="${c.line}" stroke-width="1.5" stroke-linecap="round" opacity="0.75"/>`
  }
  return out
}

function crownBall(cx, cy, r, c, p) {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${p}-ball)" stroke="${c.line}" stroke-width="2.2"/>
    <ellipse cx="${(cx - r * 0.3).toFixed(2)}" cy="${(cy - r * 0.34).toFixed(2)}" rx="${(r * 0.28).toFixed(2)}" ry="${(r * 0.18).toFixed(2)}" fill="${c.highlight}" opacity="0.8" transform="rotate(-28 ${cx} ${cy})"/>`
}

function muzaArt(p) {
  const c = PALETTES.muza
  const eyes = eyeSet([
    { cx: 23.8, cy: 81.6, deg: 29, r: 12.35 },
    { cx: 64.45, cy: 82.35, deg: -19.9, r: 16.9 },
  ], c, p)

  return `${defs(c, p, 63.2, 100.2, 60.4, 58.6)}
    <ellipse class="ot-bot-shadow" cx="50" cy="160" rx="48" ry="4.8" fill="#000" opacity="0.35"/>
    <ellipse class="ot-bot-ring" cx="50" cy="159" rx="52" ry="6.2" fill="none" stroke="${c.glow}" stroke-width="1.4" stroke-dasharray="5 7"/>
    <g class="ot-bot-body">
      <ellipse class="ot-bot-shell" cx="63.2" cy="100.2" rx="60.4" ry="58.6" fill="url(#${p}-shell)" stroke="${c.line}" stroke-width="2.6"/>

      <g clip-path="url(#${p}-clip)">
        <ellipse cx="61.2" cy="95.2" rx="54" ry="54.5" fill="url(#${p}-face)" stroke="${c.seam}" stroke-width="2.2" opacity="0.75"/>
        <path d="M 14 100 C 18 126 38 148 66 156 C 42 152 24 134 17 106 Z" fill="${c.shell2}" opacity="0.3"/>
        <path d="M 108 66 C 126 86 128 118 108 144 C 120 122 122 94 108 66 Z" fill="${c.shell2}" opacity="0.4"/>
        <path d="M 96 140 C 110 130 118 116 118 100 C 122 122 112 148 88 157 Z" fill="${c.shell2}" opacity="0.3"/>
        <path d="M 24 78 C 30 60 46 48 66 45 C 52 54 41 66 36 84 Z" fill="${c.highlight}" opacity="0.14"/>
        <path d="M 18 46 C 26 52 38 62 54 62 C 68 62 76 51 84 50 C 92 52 96 60 99 69" fill="none" stroke="${c.seam}" stroke-width="2.2" stroke-linecap="round" opacity="0.85"/>
        <path d="M 10 104 C 16 118 23 130 31 138" fill="none" stroke="${c.seam}" stroke-width="2" stroke-linecap="round" opacity="0.6"/>
        <path d="M 96 118 C 90 129 83 139 75 147" fill="none" stroke="${c.seam}" stroke-width="2" stroke-linecap="round" opacity="0.6"/>
      </g>
      <ellipse cx="30" cy="60" rx="2.6" ry="4" fill="${c.highlight}" opacity="0.34" transform="rotate(28 30 60)"/>

      <g class="ot-bot-antenna ot-bot-crown">
        <circle class="ot-bot-ball-halo" cx="87.4" cy="11.6" r="10" fill="none" stroke="${c.glow}" stroke-width="1.6"/>
        <circle class="ot-bot-ping ot-bot-ping-1" cx="87.4" cy="11.6" r="10" fill="none" stroke="${c.glow}" stroke-width="1.8"/>
        <circle class="ot-bot-ping ot-bot-ping-2" cx="87.4" cy="11.6" r="10" fill="none" stroke="${c.glow}" stroke-width="1.8"/>

        <path d="M 55.6 24.4 L 57 19 L 60.4 20.2 L 59.8 25.4 Z" fill="url(#${p}-metal)" stroke="${c.line}" stroke-width="1.8" stroke-linejoin="round"/>
        ${crownBall(53.8, 18.2, 4.9, c, p)}
        <path d="M 55 39.2 L 58 23.4 L 61.8 24.4 L 62.8 40.2 Z" fill="url(#${p}-crown)" stroke="${c.line}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M 57 36 L 58 30" fill="none" stroke="${c.highlight}" stroke-width="1.3" stroke-linecap="round" opacity="0.5"/>

        <path d="M 79.4 38.8 L 94 32.8 L 95.8 36.8 L 82 44.6 Z" fill="url(#${p}-crown)" stroke="${c.line}" stroke-width="2.2" stroke-linejoin="round"/>
        ${crownBall(98.9, 32.4, 5, c, p)}

        <path d="M 74.6 22.8 L 79.8 15 L 84.4 18.2 L 81.4 24.8 Z" fill="url(#${p}-metal)" stroke="${c.line}" stroke-width="1.8" stroke-linejoin="round"/>
        ${crownBall(87.4, 11.5, 5.9, c, p)}
        <path d="M 63.4 39.8 L 72.8 21 L 81 23.6 L 78.8 41.8 Z" fill="url(#${p}-crown)" stroke="${c.line}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M 74.2 23.2 L 81 23.6 L 78.8 41.8 L 73.4 41.2 Z" fill="${c.crown1}" opacity="0.4"/>
        <path d="M 66 37.4 L 72.6 24.2" fill="none" stroke="${c.highlight}" stroke-width="1.5" stroke-linecap="round" opacity="0.5"/>

        <path d="M 55.8 37.9 C 62 39.2 74 41.2 83.2 41.9 C 84.6 44 84.6 46.8 83.6 49 C 74 47.6 63 45.6 55 43.2 C 53.6 41.4 54 39.2 55.8 37.9 Z" fill="${c.crown1}" stroke="${c.line}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M 58 39.4 C 64 40.6 72 42 80 42.9 L 80 46.9 C 72 45.8 64 44.4 57.6 43 Z" fill="${c.crown0}"/>
        <path d="M 59 39.8 C 65 40.9 72 42.1 78 42.9" fill="none" stroke="${c.highlight}" stroke-width="1.4" stroke-linecap="round" opacity="0.55"/>
        <circle class="ot-bot-gem" cx="68.4" cy="44.2" r="1.6" fill="${c.pupil0}" opacity="0.85"/>
      </g>

      <g class="ot-bot-ear">
        <ellipse cx="112.6" cy="89.6" rx="13.8" ry="19.4" fill="url(#${p}-ear)" stroke="${c.line}" stroke-width="2.6"/>
        <path d="M 103 97 A 13.8 19.4 0 0 0 115 108.4" fill="none" stroke="${c.shell2}" stroke-width="3.6" stroke-linecap="round" opacity="0.5"/>
        <ellipse cx="112.6" cy="89.4" rx="8.6" ry="12.6" fill="${c.ear0}" stroke="${c.seam}" stroke-width="2.6"/>
        <ellipse cx="112.6" cy="89.4" rx="5.2" ry="8.2" fill="#e3951c" stroke="#a9600c" stroke-width="1.8"/>
        <ellipse class="ot-bot-ear-led" cx="112.4" cy="88.6" rx="2.4" ry="4" fill="${c.core0}"/>
        <path d="M 107 82 C 108.4 79.8 110.4 78.2 112.6 77.8" fill="none" stroke="${c.highlight}" stroke-width="1.6" stroke-linecap="round" opacity="0.55"/>
      </g>

      ${eyes}
      <g class="ot-bot-eyes-happy">
        <path d="M 13 88 Q 24 77 38 86" fill="none" stroke="${c.line}" stroke-width="4.2" stroke-linecap="round"/>
        <path d="M 50 88 Q 65 75 81 84" fill="none" stroke="${c.line}" stroke-width="4.4" stroke-linecap="round"/>
      </g>

      <g class="ot-bot-arm ot-bot-arm-l">
        <ellipse cx="10.2" cy="114.6" rx="5.4" ry="6.8" fill="none" stroke="${c.line}" stroke-width="7.2"/>
        <ellipse cx="10.2" cy="114.6" rx="5.4" ry="6.8" fill="none" stroke="url(#${p}-metal)" stroke-width="3.6"/>
        ${ribbedTube(10.8, 118.4, 14.2, 128.2, 8.8, c, p, 2)}
        <circle cx="14.6" cy="129.8" r="5.6" fill="url(#${p}-metal)" stroke="${c.line}" stroke-width="2.3"/>
        <ellipse cx="17.4" cy="136" rx="6.4" ry="8.2" fill="url(#${p}-limb)" stroke="${c.line}" stroke-width="2.4"/>
        <ellipse cx="17.4" cy="136" rx="2.8" ry="4" fill="${c.limb1}" opacity="0.55"/>
      </g>
      <g class="ot-bot-arm ot-bot-arm-r">
        <ellipse cx="91.4" cy="115.4" rx="5.8" ry="7.4" fill="none" stroke="${c.line}" stroke-width="7.6"/>
        <ellipse cx="91.4" cy="115.4" rx="5.8" ry="7.4" fill="none" stroke="url(#${p}-metal)" stroke-width="3.8"/>
        ${ribbedTube(90.4, 119.4, 84.6, 130.6, 9.2, c, p, 2)}
        <circle cx="83.8" cy="132.4" r="5.8" fill="url(#${p}-metal)" stroke="${c.line}" stroke-width="2.3"/>
        <ellipse cx="80.4" cy="138" rx="6.6" ry="7.8" fill="url(#${p}-limb)" stroke="${c.line}" stroke-width="2.4"/>
        <ellipse cx="80.4" cy="138" rx="2.8" ry="3.6" fill="${c.limb1}" opacity="0.55"/>
      </g>

      <g class="ot-bot-foot ot-bot-foot-l">
        <g transform="rotate(-8 17 145)">
          <ellipse cx="15.6" cy="139.4" rx="12" ry="12.8" fill="url(#${p}-footback)" stroke="${c.line}" stroke-width="2.8"/>
          <ellipse cx="17" cy="145.8" rx="13.2" ry="14.2" fill="url(#${p}-foot)" stroke="${c.line}" stroke-width="2.8"/>
          <ellipse cx="19.8" cy="146.6" rx="8" ry="10.8" fill="url(#${p}-toe)" stroke="${c.line}" stroke-width="2.2"/>
          <path d="M 8.4 138 C 10 134 12.6 131.4 15.8 130.6" fill="none" stroke="${c.highlight}" stroke-width="1.8" stroke-linecap="round" opacity="0.5"/>
        </g>
      </g>
      <g class="ot-bot-foot ot-bot-foot-r">
        <g transform="rotate(8 68.8 148)">
          <ellipse cx="67.4" cy="142.4" rx="12.6" ry="13.4" fill="url(#${p}-footback)" stroke="${c.line}" stroke-width="2.8"/>
          <ellipse cx="68.8" cy="148.2" rx="13.8" ry="14.8" fill="url(#${p}-foot)" stroke="${c.line}" stroke-width="2.8"/>
          <ellipse cx="71.6" cy="149.2" rx="8.2" ry="11" fill="url(#${p}-toe)" stroke="${c.line}" stroke-width="2.2"/>
          <path d="M 60.4 140 C 62.2 136 65 133 68.2 132.2" fill="none" stroke="${c.highlight}" stroke-width="1.8" stroke-linecap="round" opacity="0.5"/>
        </g>
      </g>

      ${fx(c, p, 'muza')}
    </g>`
}

/* Desenho do robô; `p` prefixa os ids dos gradientes para vários mascotes
   conviverem na mesma página sem compartilhar defs. */
export function mascotArt(kind, p) {
  return kind === 'muza' ? muzaArt(p) : leakArt(p)
}

/* SVG inline do mascote para qualquer tamanho e estado. */
export function agentMascotSVG(agentKey = 'leak', state = 'idle', size = 24) {
  const key = AGENTS[agentKey] ? agentKey : 'leak'
  const uid = `otm${++mascotUid}`
  const art = mascotArt(key, uid)
  return `<svg class="ot-bot ot-bot-${key}" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${VIEW_W} ${VIEW_H}" preserveAspectRatio="xMidYMid meet" data-state="${state}" role="img" aria-label="${AGENTS[key].name}">${art}</svg>`
}

/* Invólucro com o brilho e o estado ativo usados em cabeçalhos e marcas. */
export function mascotSVG(size = 24, agentKey = 'leak', state = 'idle') {
  const key = AGENTS[agentKey] ? agentKey : 'leak'
  const active = state === 'thinking' || state === 'working' || state === 'waiting' || state === 'done'
  return `<span class="ot-mascot ot-mascot-${key}${active ? ' thinking' : ''}" data-state="${state}" aria-hidden="true">${agentMascotSVG(key, state, size)}</span>`
}
