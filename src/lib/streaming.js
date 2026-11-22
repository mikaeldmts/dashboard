// Helpers compartilhados da biblioteca "My Streaming".
// Este módulo é puro (sem DOM e sem APIs de Node) porque é usado tanto pelo
// frontend (Vite) quanto pelas funções serverless em /api.

export const POST_TYPES = {
  video_link: {
    id: "video_link",
    label: "Vídeo por link",
    short: "Vídeo",
    description: "YouTube, Vimeo, Dailymotion ou arquivo de vídeo hospedado fora do banco."
  },
  video_upload: {
    id: "video_upload",
    label: "Vídeo por upload",
    short: "Upload",
    description: "Arquivo de vídeo enviado para o armazenamento de objetos."
  },
  text: {
    id: "text",
    label: "Texto / Aula",
    short: "Texto",
    description: "Aula escrita, artigo ou material complementar com formatação."
  }
};

export const POST_TYPE_IDS = Object.keys(POST_TYPES);

export const POST_STATUS = {
  draft: "Rascunho",
  published: "Publicado"
};

// Upload limits are enforced both here (client hints) and on the server.
export const UPLOAD_LIMITS = {
  video: 500 * 1024 * 1024,
  image: 8 * 1024 * 1024,
  document: 25 * 1024 * 1024
};

export const VIDEO_MIME_TYPES = ["video/mp4", "video/webm", "video/ogg", "video/quicktime", "video/x-m4v"];
export const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];
export const DOCUMENT_MIME_TYPES = ["application/pdf"];

export const ALLOWED_UPLOAD_MIME_TYPES = [
  ...VIDEO_MIME_TYPES,
  ...IMAGE_MIME_TYPES,
  ...DOCUMENT_MIME_TYPES
];

export function slugify(value, fallback = "conteudo") {
  const base = String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70);
  return base || fallback;
}

function safeUrl(raw, allowedProtocols = ["https:", "http:"]) {
  const value = String(raw || "").trim();
  if (!value) return null;
  if (/^\/[^/]/.test(value)) return value; // caminho interno
  try {
    const url = new URL(value);
    if (!allowedProtocols.includes(url.protocol)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function isSafeHttpUrl(raw) {
  return Boolean(safeUrl(raw, ["https:", "http:"]));
}

/**
 * Identifica o provedor de vídeo e devolve os dados de incorporação.
 * Links não reconhecidos continuam válidos como link externo (kind: "link").
 */
export function normalizeVideoUrl(raw) {
  const watchUrl = safeUrl(raw, ["https:", "http:"]);
  if (!watchUrl) {
    return { ok: false, error: "Informe uma URL http(s) válida." };
  }

  if (/\.(mp4|webm|ogg|ogv|mov|m4v)(\?|#|$)/i.test(watchUrl)) {
    return {
      ok: true,
      kind: "file",
      provider: "arquivo",
      embedUrl: watchUrl,
      watchUrl,
      thumbnailUrl: null
    };
  }

  const youtube = watchUrl.match(
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/i
  );
  if (youtube) {
    const id = youtube[1];
    return {
      ok: true,
      kind: "embed",
      provider: "youtube",
      embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`,
      watchUrl: `https://www.youtube.com/watch?v=${id}`,
      thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
    };
  }

  const vimeo = watchUrl.match(/vimeo\.com\/(?:video\/)?(\d{5,})/i);
  if (vimeo) {
    const id = vimeo[1];
    return {
      ok: true,
      kind: "embed",
      provider: "vimeo",
      embedUrl: `https://player.vimeo.com/video/${id}`,
      watchUrl: `https://vimeo.com/${id}`,
      thumbnailUrl: null
    };
  }

  const dailymotion = watchUrl.match(/(?:dailymotion\.com\/video\/|dai\.ly\/)([A-Za-z0-9]+)/i);
  if (dailymotion) {
    const id = dailymotion[1];
    return {
      ok: true,
      kind: "embed",
      provider: "dailymotion",
      embedUrl: `https://www.dailymotion.com/embed/video/${id}`,
      watchUrl: `https://www.dailymotion.com/video/${id}`,
      thumbnailUrl: `https://www.dailymotion.com/thumbnail/video/${id}`
    };
  }

  const twitch = watchUrl.match(/twitch\.tv\/videos\/(\d+)/i);
  if (twitch) {
    return {
      ok: true,
      kind: "embed",
      provider: "twitch",
      embedUrl: `https://player.twitch.tv/?video=${twitch[1]}&parent=${encodeURIComponent(
        typeof window !== "undefined" ? window.location.hostname : "localhost"
      )}`,
      watchUrl,
      thumbnailUrl: null
    };
  }

  return {
    ok: true,
    kind: "link",
    provider: "externo",
    embedUrl: null,
    watchUrl,
    thumbnailUrl: null
  };
}

/* ------------------------------------------------------------------ HTML ---- */

const ALLOWED_TAGS = new Set([
  "p",
  "div",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "code",
  "pre",
  "blockquote",
  "ul",
  "ol",
  "li",
  "h2",
  "h3",
  "h4",
  "a",
  "img",
  "figure",
  "figcaption",
  "hr",
  "span"
]);

const VOID_TAGS = new Set(["br", "hr", "img"]);
const DROP_WITH_CONTENT = /<(script|style|iframe|object|embed|form|textarea|select|button|svg|math|template|noscript)\b[\s\S]*?<\/\1\s*>/gi;
const DROP_SELF_CLOSING = /<(script|style|iframe|object|embed|form|textarea|select|button|svg|math|template|noscript|link|meta|base|input)\b[^>]*\/?>/gi;

function escapeText(value) {
  return value.replace(/&(?![a-zA-Z#][a-zA-Z0-9]{1,8};)/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function sanitizeAttributes(tag, rawAttributes) {
  const attributes = [];
  const regex = /([a-zA-Z0-9-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let match;

  while ((match = regex.exec(rawAttributes)) !== null) {
    const name = match[1].toLowerCase();
    const value = match[3] ?? match[4] ?? match[5] ?? "";

    if (tag === "a") {
      if (name === "href") {
        const href = safeUrl(value, ["https:", "http:", "mailto:"]);
        if (href) attributes.push(["href", href]);
      } else if (name === "title") {
        attributes.push(["title", value.slice(0, 200)]);
      } else if (name === "target" && (value === "_blank" || value === "_self")) {
        attributes.push(["target", value]);
      }
    } else if (tag === "img") {
      if (name === "src") {
        const src = safeUrl(value, ["https:", "http:"]);
        if (src) attributes.push(["src", src]);
      } else if (name === "alt") {
        attributes.push(["alt", value.slice(0, 300)]);
      } else if (name === "title") {
        attributes.push(["title", value.slice(0, 200)]);
      } else if ((name === "width" || name === "height") && /^\d{1,5}$/.test(value.trim())) {
        attributes.push([name, value.trim()]);
      }
    }
  }

  if (tag === "a" && attributes.some(([name]) => name === "href")) {
    attributes.push(["rel", "noopener noreferrer"]);
  }

  return attributes
    .map(([name, value]) => `${name}="${String(value).replace(/"/g, "&quot;").replace(/</g, "&lt;")}"`)
    .join(" ");
}

/** Sanitiza HTML rico mantendo apenas tags/atributos seguros (sem scripts, estilos ou eventos). */
export function sanitizeContentHtml(html) {
  let source = String(html || "");
  if (!source.trim()) return "";

  source = source.replace(/<!--[\s\S]*?-->/g, "");
  source = source.replace(DROP_WITH_CONTENT, "");
  source = source.replace(DROP_SELF_CLOSING, "");

  let output = "";
  const openStack = [];
  let index = 0;
  const tagRegex = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let match;

  while ((match = tagRegex.exec(source)) !== null) {
    output += escapeText(source.slice(index, match.index));
    index = tagRegex.lastIndex;

    const isClosing = match[1] === "/";
    const tag = match[2].toLowerCase();
    const rawAttributes = match[3] || "";

    if (!ALLOWED_TAGS.has(tag)) continue;

    if (isClosing) {
      const lastOpenIndex = openStack.lastIndexOf(tag);
      if (lastOpenIndex === -1) continue;
      while (openStack.length > lastOpenIndex) {
        const closingTag = openStack.pop();
        output += `</${closingTag}>`;
      }
      continue;
    }

    const selfClosing = VOID_TAGS.has(tag) || /\/\s*$/.test(rawAttributes);
    const safeAttributes = sanitizeAttributes(tag, rawAttributes);

    output += safeAttributes ? `<${tag} ${safeAttributes}>` : `<${tag}>`;
    if (!selfClosing) openStack.push(tag);
  }

  output += escapeText(source.slice(index));

  while (openStack.length) {
    output += `</${openStack.pop()}>`;
  }

  return output
    .replace(/<p>\s*<\/p>/g, "")
    .replace(/<div>\s*<\/div>/g, "")
    .trim();
}

export function stripHtml(html) {
  return String(html || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();
}

export function buildExcerpt(html, maxLength = 180) {
  const text = stripHtml(html);
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength).replace(/\s+\S*$/, "")}…`;
}

export function estimateReadingMinutes(html) {
  const words = stripHtml(html).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

export function normalizePostType(value) {
  return POST_TYPE_IDS.includes(value) ? value : null;
}

/** Post normalizado para o board público (sem campos internos). */
export function toPublicPost(row) {
  if (!row) return null;
  const isText = row.tipo === "text";
  return {
    id: row.id,
    slug: row.slug,
    title: row.titulo,
    subtitle: row.subtitulo || "",
    type: row.tipo,
    category: row.categoria_nome
      ? { id: row.categoria_id, name: row.categoria_nome, slug: row.categoria_slug }
      : null,
    description: row.descricao || "",
    coverUrl: row.capa_url || null,
    videoUrl: row.video_url || null,
    embedUrl: row.embed_url || null,
    provider: row.provider || null,
    mediaUrl: row.media_url || null,
    contentHtml: isText ? row.conteudo_html || "" : "",
    publishedAt: row.publicado_em || row.criado_em || null,
    readingMinutes: isText ? estimateReadingMinutes(row.conteudo_html) : null,
    excerpt: isText ? buildExcerpt(row.conteudo_html, 200) : row.descricao || ""
  };
}
