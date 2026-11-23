import { Readable } from "node:stream";
import { getSearchParams, methodNotAllowed, sendError } from "../_lib/http.js";

// Entrega arquivos do Blob store privado (vídeos e capas do My Streaming).
// O store é privado: a URL do blob não abre no navegador. Esta rota lê o
// arquivo no servidor com a credencial do projeto e devolve o conteúdo,
// preservando Range para o player conseguir buscar/avançar no vídeo.
const ALLOWED_METHODS = ["GET", "HEAD"];
const ALLOWED_PREFIX = "streaming/";
const PASSTHROUGH_HEADERS = [
  "content-type",
  "content-length",
  "content-range",
  "accept-ranges",
  "etag",
  "last-modified"
];

/**
 * Lê as credenciais do store. O BLOB_READ_WRITE_TOKEN tem o formato
 * vercel_blob_rw_<storeId>_<segredo>, então o store id sai dele; BLOB_STORE_ID
 * fica como alternativa.
 */
function resolveStore() {
  const token = String(process.env.BLOB_READ_WRITE_TOKEN || "").trim();
  const envStoreId = String(process.env.BLOB_STORE_ID || "")
    .trim()
    .replace(/^store_/, "");

  if (!token) return null;

  const storeId = token.split("_")[3] || envStoreId;
  return storeId ? { token, storeId } : null;
}

function isValidPathname(pathname) {
  if (!pathname || !pathname.startsWith(ALLOWED_PREFIX)) return false;
  if (pathname.includes("..") || pathname.includes("//")) return false;
  if (!/^streaming\/(videos|images)\/[\w.\-/]+$/.test(pathname)) return false;
  return true;
}

export default async function handler(req, res) {
  if (!ALLOWED_METHODS.includes(req.method)) return methodNotAllowed(res, ALLOWED_METHODS);

  const pathname = String(getSearchParams(req).get("path") || "").replace(/^\/+/, "");
  if (!isValidPathname(pathname)) {
    return sendError(res, 400, "Caminho de mídia inválido.");
  }

  const store = resolveStore();
  if (!store) {
    return sendError(res, 503, "Armazenamento de arquivos não configurado.", {
      code: "BLOB_NOT_CONFIGURED"
    });
  }

  const encodedPath = pathname.split("/").map(encodeURIComponent).join("/");
  const url = `https://${store.storeId}.private.blob.vercel-storage.com/${encodedPath}`;
  const range = req.headers?.range;

  let upstream;
  try {
    upstream = await fetch(url, {
      method: req.method === "HEAD" ? "HEAD" : "GET",
      headers: {
        ...(store.token ? { authorization: `Bearer ${store.token}` } : {}),
        ...(range ? { range: String(range) } : {})
      }
    });
  } catch (error) {
    console.error("[media] falha ao buscar o blob:", error);
    return sendError(res, 502, "Não foi possível carregar a mídia.");
  }

  if (upstream.status === 404) {
    return sendError(res, 404, "Mídia não encontrada.");
  }
  if (upstream.status !== 200 && upstream.status !== 206) {
    console.error("[media] blob respondeu", upstream.status, pathname);
    return sendError(res, 502, "Não foi possível carregar a mídia.");
  }

  res.statusCode = upstream.status;
  for (const header of PASSTHROUGH_HEADERS) {
    const value = upstream.headers.get(header);
    if (value) res.setHeader(header, value);
  }
  // O pathname inclui sufixo aleatório e nunca muda: pode cachear forte.
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method === "HEAD" || !upstream.body) {
    return res.end();
  }

  Readable.fromWeb(upstream.body)
    .on("error", (error) => {
      console.error("[media] erro ao transmitir a mídia:", error);
      res.destroy(error);
    })
    .pipe(res);
}
