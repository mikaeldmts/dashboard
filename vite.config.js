import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Rotas de API servidas pelo Vite em desenvolvimento (mesma assinatura das
// funções serverless da Vercel em /api).
const API_ROUTES = {
  "/api/mp/webhook": "./api/mp/webhook.js",
  "/api/mp": "./api/mp.js",
  "/api/account": "./api/account.js",
  "/api/obtrello": "./api/obtrello.js",
  "/api/admin-users": "./api/admin-users.js",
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
  "GH_PROFILE_PAT",
  "GITHUB_API_KEY",
  "DATABASE_URL",
  "POSTGRES_URL",
  "DATABASE_URL_UNPOOLED",
  "POSTGRES_URL_NON_POOLING",
  "BLOB_READ_WRITE_TOKEN",
  "BLOB_STORE_ID",
  "BLOB_WEBHOOK_PUBLIC_KEY",
  "ADMIN_EMAILS",
  "FIREBASE_PROJECT_ID",
  "MERCADOPAGO_ACCESS_TOKEN",
  "MERCADOPAGO_WEBHOOK_SECRET",
  "MERCADOPAGO_PUBLIC_KEY",
  "APP_URL"
];

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, "");
  for (const key of SERVER_ENV_KEYS) {
    if (env[key] && !process.env[key]) {
      process.env[key] = env[key];
    }
  }

  return {
    plugins: [react(), localVercelApiPlugin()],
    server: ALLOWED_HOSTS.length ? { allowedHosts: ALLOWED_HOSTS } : undefined,
    build: {
      outDir: "dist",
      rollupOptions: {
        input: {
          main: resolve(__dirname, "index.html"),
          login: resolve(__dirname, "login.html"),
          adminChat: resolve(__dirname, "admin-chat.html"),
          adminUsers: resolve(__dirname, "admin-users.html"),
          adminStreaming: resolve(__dirname, "admin-streaming.html")
        },
        output: {
          manualChunks(id) {
            if (!id.includes("node_modules")) return undefined;
            if (id.includes("firebase") || id.includes("@firebase")) return "vendor-firebase";
            if (id.includes("@tsparticles")) return "vendor-particles";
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
