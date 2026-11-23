import { sendError } from "./_lib/http.js";

import account from "./_handlers/account.js";
import adminConsole from "./_handlers/admin-console.js";
import adminStreaming from "./_handlers/admin-streaming.js";
import adminUsers from "./_handlers/admin-users.js";
import chat from "./_handlers/chat.js";
import github from "./_handlers/github.js";
import media from "./_handlers/media.js";
import mp from "./_handlers/mp.js";
import obtrello from "./_handlers/obtrello.js";
import overthinker from "./_handlers/overthinker.js";
import streaming from "./_handlers/streaming.js";
import webhook from "./_handlers/webhook.js";
import worldIntel from "./_handlers/world-intel.js";

// O plano Hobby da Vercel aceita no máximo 12 Serverless Functions por
// deployment. Por isso todas as rotas de /api são servidas por esta única
// função: as URLs públicas continuam idênticas (/api/account, /api/mp, ...).
const ROUTES = {
  account,
  "admin-console": adminConsole,
  "admin-streaming": adminStreaming,
  "admin-users": adminUsers,
  chat,
  github,
  media,
  mp,
  "mp/webhook": webhook,
  obtrello,
  overthinker,
  streaming,
  "world-intel": worldIntel
};

function resolveRouteKey(url) {
  const pathname = String(url || "/").split("?")[0].split("#")[0];
  let key = pathname.replace(/\/+$/, "");
  // Na Vercel o req.url chega completo (/api/account); no dev local o Vite
  // remove o prefixo do middleware, então aceitamos as duas formas.
  key = key.replace(/^\/api(?=\/|$)/, "");
  return key.replace(/^\/+/, "").replace(/\/+$/, "");
}

export default async function handler(req, res) {
  const route = ROUTES[resolveRouteKey(req.url)];

  if (!route) {
    return sendError(res, 404, "Rota de API não encontrada.");
  }

  return route(req, res);
}
