import { rewrite } from "@vercel/edge";
import { STATIC_HTML_VIEWS } from "./src/lib/staticViews.js";

const STATIC_VIEW_SET = new Set(STATIC_HTML_VIEWS);

// Rewrites de /?view=how (e das outras views) para /how.html, que já traz
// título, descrição, OG e canonical próprios para o preview de link.
// O vercel.json não resolve "/" porque index.html existe no filesystem; o
// middleware roda antes e troca o HTML sem mudar a URL no navegador.
export default function middleware(request) {
  const url = new URL(request.url);
  const view = url.searchParams.get("view");
  if (url.pathname === "/" && view && STATIC_VIEW_SET.has(view)) {
    return rewrite(new URL(`/${view}.html`, url));
  }
  return undefined;
}

export const config = { matcher: ["/"] };
