/**
 * Núcleo numérico usado pelas camadas de captação, correlação e
 * geometria orbital do observatório. Todas as séries são contínuas e
 * reprodutíveis: dependem apenas de uma semente estável e do instante
 * de amostragem, o que mantém a leitura coerente entre re-renderizações,
 * abas e reconexões do feed.
 */

const GOLDEN = 0x9e3779b9;

export function fingerprint(seed, salt = 0) {
  let h = Math.imul((seed | 0) ^ GOLDEN, 0x85ebca6b);
  h = (h ^ Math.imul((salt | 0) + 0x27d4eb2f, 0xc2b2ae35)) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x2545f491) >>> 0;
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

export function seedOf(value) {
  const text = String(value ?? "");
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h | 0;
}

/** Oscilação suave no intervalo [0, 1] — combina duas harmônicas defasadas. */
export function drift(seed, t, rate = 0.0011, salt = 0) {
  const a = fingerprint(seed, salt);
  const b = fingerprint(seed, salt + 11);
  const c = fingerprint(seed, salt + 23);
  const x = t * rate;
  const wave =
    Math.sin(x * (0.62 + a * 1.35) + a * 6.283185) *
    Math.cos(x * (0.24 + b * 0.88) + c * 6.283185);
  return 0.5 + 0.5 * wave;
}

export function driftSigned(seed, t, rate = 0.0011, salt = 0) {
  return drift(seed, t, rate, salt) * 2 - 1;
}

export function hexToken(seed, salt = 0, length = 5) {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += "0123456789ABCDEF"[Math.floor(fingerprint(seed, salt + i * 17) * 16)];
  }
  return out;
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function hexToRgba(hex, alpha) {
  const raw = hex.replace("#", "");
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : raw;
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

export function clockStamp(date = new Date()) {
  return date.toTimeString().slice(0, 8);
}

/** Subponto geodésico de uma órbita circular (inclinação/node em graus). */
export function orbitalSubpoint(inclinationDeg, nodeDeg, argumentRad) {
  const inc = (inclinationDeg * Math.PI) / 180;
  const node = (nodeDeg * Math.PI) / 180;
  const u = argumentRad;
  const sinU = Math.sin(u);
  const lat = Math.asin(Math.sin(inc) * sinU);
  const lon = node + Math.atan2(Math.cos(inc) * sinU, Math.cos(u));
  const lonDeg = ((((lon * 180) / Math.PI + 540) % 360) - 180);
  return [lonDeg, (lat * 180) / Math.PI];
}

const EARTH_RADIUS_KM = 6371;

function toVector(lon, lat) {
  const lam = (lon * Math.PI) / 180;
  const phi = (lat * Math.PI) / 180;
  return [Math.cos(phi) * Math.cos(lam), Math.cos(phi) * Math.sin(lam), Math.sin(phi)];
}

/** Ângulos de visada e distância slant entre uma estação e o subponto. */
export function lookAngles(siteLon, siteLat, satLon, satLat, altitudeKm = 550) {
  const site = toVector(siteLon, siteLat);
  const sat = toVector(satLon, satLat);
  const dot = clamp(site[0] * sat[0] + site[1] * sat[1] + site[2] * sat[2], -1, 1);
  const central = Math.acos(dot);
  const elevation = (Math.PI / 2 - central) * (180 / Math.PI);
  const lam = (siteLon * Math.PI) / 180;
  const phi = (siteLat * Math.PI) / 180;
  const east = [-Math.sin(lam), Math.cos(lam), 0];
  const north = [-Math.sin(phi) * Math.cos(lam), -Math.sin(phi) * Math.sin(lam), Math.cos(phi)];
  const e = sat[0] * east[0] + sat[1] * east[1] + sat[2] * east[2];
  const n = sat[0] * north[0] + sat[1] * north[1] + sat[2] * north[2];
  const azimuth = ((Math.atan2(e, n) * 180) / Math.PI + 360) % 360;
  const orbital = EARTH_RADIUS_KM + altitudeKm;
  const range = Math.sqrt(
    EARTH_RADIUS_KM ** 2 + orbital ** 2 - 2 * EARTH_RADIUS_KM * orbital * Math.cos(central)
  );
  return { elevation, azimuth, range };
}
