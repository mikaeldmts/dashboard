import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { resolve, dirname } from "node:path";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolveViewMeta, STATIC_HTML_VIEWS } from "./src/lib/viewMeta.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

function escapeAttr(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function replaceMetaTag(html, attr, key, value) {
  const re = new RegExp(`<meta[^>]*${attr}="${key}"[^>]*>`, "i");
  const tag = `<meta ${attr}="${key}" content="${escapeAttr(value)}" />`;
  if (re.test(html)) return html.replace(re, tag);
  return html.replace("</head>", `    ${tag}\n  </head>`);
}

// Serve meta própria por ?view= no link compartilhado: gera um HTML por view
// (o middleware.js reescreve /?view=how para /how.html) e o cliente atualiza
// title/description/canonical ao trocar de idioma ou de view.
function viewMetaHtmlPlugin() {
  return {
    name: "view-meta-html",
    apply: "build",
    closeBundle() {
      const distIndex = resolve(__dirname, "dist/index.html");
      if (!existsSync(distIndex)) return;
      const base = readFileSync(distIndex, "utf8");
      for (const view of STATIC_HTML_VIEWS) {
        const meta = resolveViewMeta(view, "pt");
        let html = base.replace(/<html[^>]*>/, '<html lang="pt-BR">');
        html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeAttr(meta.title)}</title>`);
        html = replaceMetaTag(html, "name", "description", meta.description);
        html = replaceMetaTag(html, "property", "og:title", meta.title);
        html = replaceMetaTag(html, "property", "og:description", meta.description);
        html = replaceMetaTag(html, "property", "og:url", meta.url);
        html = replaceMetaTag(html, "property", "og:locale", meta.locale);
        html = replaceMetaTag(html, "property", "og:locale:alternate", meta.alternateLocale);
        html = replaceMetaTag(html, "name", "twitter:title", meta.title);
        html = replaceMetaTag(html, "name", "twitter:description", meta.description);
        html = html.replace(
          /<link[^>]*rel="canonical"[^>]*>/,
          `<link rel="canonical" href="${escapeAttr(meta.url)}" />`
        );
        writeFileSync(resolve(__dirname, `dist/${view}.html`), html);
      }
    }
  };
}

// Rotas de API servidas pelo Vite em desenvolvimento (mesma assinatura das
// funções serverless da Vercel em /api).
const API_ROUTES = {
  "/api/leak": "./api/leak.js",
  "/api/overthinker": "./api/overthinker.js",
  "/api/world-intel": "./api/world-intel.js",
  "/api/github": "./api/github.js",
  "/api/streaming": "./api/streaming.js",
  "/api/media": "./api/media.js",
  "/api/chat": "./api/chat.js",
  "/api/admin-streaming": "./api/admin-streaming.js",
  "/api/admin-console": "./api/admin-console.js"
};

function localVercelApiPlugin() {
  return {
    name: "local-vercel-api",
    configureServer(server) {
      for (const [route, modulePath] of Object.entries(API_ROUTES)) {
        server.middlewares.use(route, async (req, res) => {
          try {
            const handlerUrl = pathToFileURL(resolve(__dirname, modulePath)).href;
            const { default: handler } = await import(handlerUrl);
            await handler(req, res);
          } catch (error) {
            console.error(`[api] falha em ${route}:`, error);
            if (!res.headersSent) {
              res.statusCode = 500;
              res.setHeader("Content-Type", "application/json; charset=utf-8");
            }
            res.end(JSON.stringify({ error: "Erro interno na API local." }));
          }
        });
      }
    }
  };
}

// Hosts extras do dev server (ex.: preview em nuvem), sempre via ambiente.
const ALLOWED_HOSTS = String(process.env.__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS || "")
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean);

const SERVER_ENV_KEYS = [
  "GROQ_API_KEY",
  "MYAGENT_API_KEY",
  "MYAGENT_API_URL",
  "MONID_API_KEY",
  "GH_PROFILE_PAT",
  "GITHUB_API_KEY",
  "DATABASE_URL",
  "POSTGRES_URL",
  "DATABASE_URL_UNPOOLED",
  "POSTGRES_URL_NON_POOLING",
  "BLOB_READ_WRITE_TOKEN",
  "BLOB_STORE_ID",
  "BLOB_WEBHOOK_PUBLIC_KEY",
  "EMAIL_LOGIN_ADMIN",
  "PASSWORD_ADMIN",
  "SESSION_SECRET",
  "MUZA_API_KEY"
];

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, "");
  for (const key of SERVER_ENV_KEYS) {
    if (env[key] && !process.env[key]) {
      process.env[key] = env[key];
    }
  }

  return {
    plugins: [react(), localVercelApiPlugin(), viewMetaHtmlPlugin()],
    server: ALLOWED_HOSTS.length ? { allowedHosts: ALLOWED_HOSTS } : undefined,
    build: {
      outDir: "dist",
      rollupOptions: {
        input: {
          main: resolve(__dirname, "index.html"),
          login: resolve(__dirname, "login.html"),
          adminChat: resolve(__dirname, "admin-chat.html"),
          adminStreaming: resolve(__dirname, "admin-streaming.html"),
          adminWelcome: resolve(__dirname, "admin-welcome.html")
        },
        output: {
          manualChunks(id) {
            if (!id.includes("node_modules")) return undefined;
            if (id.includes("firebase") || id.includes("@firebase")) return "vendor-firebase";
            // @tsparticles/react contém "react" no caminho. Se cair no chunk
            // do React, a abertura volta a pré-carregar as partículas.
            if (id.includes("@tsparticles")) return undefined;
            if (id.includes("framer-motion") || id.includes("motion-")) return "vendor-motion";
            if (id.includes("d3-") || id.includes("topojson") || id.includes("world-atlas")) return "vendor-globe";
            if (id.includes("@vercel/blob")) return "vendor-blob";
            if (id.includes("react")) return "vendor-react";
            return undefined;
          }
        }
      }
    },
    test: {
      environment: "jsdom",
      setupFiles: ["./tests/setup.js"],
      globals: false
    }
  };
});
