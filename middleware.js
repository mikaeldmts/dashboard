import { rewrite } from "@vercel/edge";
import { staticHtmlPath } from "./src/lib/staticViews.js";

// Rewrites de /?view=how (e das outras views) para o HTML estático com
// título, descrição, OG e canonical da view. Sem ?lang=en o preview fica
// em português; ?lang=en (ou en-US) aponta para /how.en.html.
// O vercel.json não resolve "/" porque index.html existe no filesystem; o
// middleware roda antes e troca o HTML sem mudar a URL no navegador.
export default function middleware(request) {
  const url = new URL(request.url);
  if (url.pathname !== "/") return undefined;
  const file = staticHtmlPath(url.searchParams.get("view"), url.searchParams.get("lang"));
  if (!file) return undefined;
  return rewrite(new URL(`/${file}`, url));
}

export const config = { matcher: ["/"] };
