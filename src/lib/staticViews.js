// Views que têm HTML estático próprio (meta para preview de link) e rewrite
// no edge (middleware.js) de /?view=<view> para /<view>.html.
// Português é o padrão do preview. Inglês só quando o link pede ?lang=en.
export const STATIC_HTML_VIEWS = [
  "welcome",
  "how",
  "proposal",
  "about",
  "contact",
  "projects",
  "streaming",
  "github",
  "world"
];

export function previewLang(lang) {
  return String(lang || "").toLowerCase().startsWith("en") ? "en" : "pt";
}

/** Arquivo estático do preview, ou null se a view não tem HTML próprio. */
export function staticHtmlPath(view, lang) {
  if (!view || !STATIC_HTML_VIEWS.includes(view)) return null;
  return previewLang(lang) === "en" ? `${view}.en.html` : `${view}.html`;
}
