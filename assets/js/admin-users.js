// Painel admin: usuários, assinaturas e configurações comerciais.
import { checkAuth, doLogout } from "./auth.js";

const REFRESH_MS = 30_000;

let adminUser = null;
let refreshTimer = null;

function $(id) {
  return document.getElementById(id);
}

function showAlert(message, variant = "") {
  const el = $("global-alert");
  if (!el) return;
  el.textContent = message;
  el.className = `admin-alert${variant ? ` ${variant}` : ""}`;
  if (!message) el.classList.add("hidden");
}

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = String(value);
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatMoney(cents) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    (Number(cents) || 0) / 100
  );
}

async function api(path, options = {}) {
  const token = await adminUser.getIdToken();
  const response = await fetch(path, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || `Falha na requisição (${response.status})`);
  }
  return data;
}

/* ------------------------------- Render ------------------------------- */
function planInfo(user) {
  if (user.role === "admin") return { label: "ADMIN", tone: "premium", detail: "acesso total" };
  if (user.suspended) return { label: "SUSPENSO", tone: "suspended", detail: "bloqueado" };
  const entitlement = user.entitlement || {};
  if (entitlement.source === "subscription") {
    return {
      label: "ASSINANTE",
      tone: "premium",
      detail: user.subscription?.nextPaymentDate
        ? `próxima cobrança ${formatDate(user.subscription.nextPaymentDate)}`
        : "assinatura ativa"
    };
  }
  if (entitlement.source === "manual") {
    return {
      label: "MANUAL",
      tone: "premium",
      detail: entitlement.until ? `até ${formatDate(entitlement.until)}` : "sem prazo"
    };
  }
  if (entitlement.source === "trial") {
    return { label: "TRIAL", tone: "trial", detail: `até ${formatDate(entitlement.until)}` };
  }
  return { label: "FREE", tone: "", detail: "sem assinatura" };
}

function renderUserRow(user) {
  const plan = planInfo(user);
  const tr = document.createElement("tr");

  const account = document.createElement("td");
  const cell = document.createElement("div");
  cell.className = "user-cell";
  const strong = document.createElement("strong");
  strong.textContent = user.displayName || "Sem nome";
  const email = document.createElement("span");
  email.textContent = user.email;
  cell.appendChild(strong);
  cell.appendChild(email);
  if (user.hasObtrelloToken) {
    const flag = document.createElement("em");
    flag.className = "user-link-flag";
    flag.textContent = "link Obtrello ativo";
    cell.appendChild(flag);
  }
  account.appendChild(cell);

  const planCell = document.createElement("td");
  const planWrap = document.createElement("div");
  planWrap.className = "plan-cell";
  const badge = document.createElement("span");
  badge.className = `plan-badge${plan.tone ? ` ${plan.tone}` : ""}`;
  badge.textContent = plan.label;
  const detail = document.createElement("small");
  detail.textContent = plan.detail;
  planWrap.appendChild(badge);
  planWrap.appendChild(detail);
  planCell.appendChild(planWrap);

  const created = document.createElement("td");
  created.textContent = formatDate(user.createdAt);

  const seen = document.createElement("td");
  seen.textContent = formatDate(user.lastSeenAt);

  const actionsCell = document.createElement("td");
  actionsCell.className = "col-actions";
  const actions = document.createElement("div");
  actions.className = "user-actions";

  const actionDefs = [];

  if (user.entitlement?.active && user.role !== "admin") {
    actionDefs.push({ label: "Revogar", action: "revoke", tone: "danger" });
  } else if (user.role !== "admin") {
    actionDefs.push({ label: "+30 dias", action: "grant", tone: "success" });
  }

  if (!user.suspended) {
    actionDefs.push({ label: "Suspender", action: "suspend", tone: "danger" });
  } else {
    actionDefs.push({ label: "Reativar", action: "unsuspend", tone: "success" });
  }

  if (user.hasObtrelloToken) {
    actionDefs.push({ label: "Revogar link", action: "revoke-link" });
  }

  for (const def of actionDefs) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `user-action${def.tone ? ` ${def.tone}` : ""}`;
    button.textContent = def.label;
    button.addEventListener("click", () => runAction(user, def));
    actions.appendChild(button);
  }

  actionsCell.appendChild(actions);

  tr.appendChild(account);
  tr.appendChild(planCell);
  tr.appendChild(created);
  tr.appendChild(seen);
  tr.appendChild(actionsCell);
  return tr;
}

function renderUsers(users) {
  const body = $("users-body");
  if (!body) return;
  body.innerHTML = "";

  if (!users.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 5;
    td.className = "users-empty";
    td.textContent = "Nenhuma conta encontrada.";
    tr.appendChild(td);
    body.appendChild(tr);
    return;
  }

  for (const user of users) body.appendChild(renderUserRow(user));
}

function applyMetrics(metrics) {
  setText("metric-users", metrics.totalUsers);
  setText("metric-users-note", `${metrics.newUsers7d} novas nos últimos 7 dias`);
  setText("metric-premium", metrics.premium);
  setText("metric-premium-note", `${metrics.trials} em teste grátis`);
  setText("metric-mrr", formatMoney(metrics.mrrCents));
  setText("metric-online", metrics.online);
  setText("metric-trials", metrics.trials);
  setText("metric-new", metrics.newUsers7d);
  setText("metric-boards", metrics.obtrelloBoards);
  setText("metric-boards-note", `${metrics.obtrelloCards} cartões no Obtrello`);
  setText("metric-suspended", metrics.suspended);
}

function applySettings(settings) {
  const price = $("price-input");
  const trialEnabled = $("trial-enabled");
  const trialDays = $("trial-days");
  if (price) price.value = (settings.priceCents / 100).toFixed(2);
  if (trialEnabled) trialEnabled.checked = Boolean(settings.trialEnabled);
  if (trialDays) trialDays.value = settings.trialDays;
}

/* ------------------------------- Load --------------------------------- */
let currentQuery = "";
let searchTimer = null;

async function load({ silent = false } = {}) {
  try {
    const data = await api(
      `/api/admin-users?resource=overview${currentQuery ? `&q=${encodeURIComponent(currentQuery)}` : ""}`
    );
    applyMetrics(data.metrics);
    if (!silent) applySettings(data.settings);
    renderUsers(data.users);
    if (!silent) showAlert("");
  } catch (error) {
    showAlert(
      error.message ||
        "Não foi possível carregar os usuários. Verifique DATABASE_URL e as permissões de admin.",
      "error"
    );
  }
}

/* ------------------------------ Actions -------------------------------- */
const ACTION_LABELS = {
  grant: "Liberar acesso manual",
  revoke: "Revogar assinatura",
  suspend: "Suspender conta",
  unsuspend: "Reativar conta",
  "revoke-link": "Revogar link do Obtrello"
};

async function runAction(user, def) {
  const who = user.email || user.id;
  if (!window.confirm(`${ACTION_LABELS[def.action] || def.action} — ${who}?`)) return;

  try {
    const body = { userId: user.id, action: def.action };
    if (def.action === "grant") body.days = 30;
    await api("/api/admin-users?resource=user", { method: "POST", body: JSON.stringify(body) });
    showAlert(`${ACTION_LABELS[def.action]} aplicado em ${who}.`, "success");
    await load({ silent: true });
  } catch (error) {
    showAlert(error.message || "Não foi possível concluir a ação.", "error");
  }
}

async function saveSettings(event) {
  event.preventDefault();
  const button = $("save-settings");
  const status = $("settings-status");
  const priceValue = Number.parseFloat($("price-input").value);

  if (!Number.isFinite(priceValue) || priceValue < 1 || priceValue > 1000) {
    if (status) {
      status.textContent = "Informe um valor entre R$ 1,00 e R$ 1.000,00.";
      status.className = "settings-status error";
    }
    return;
  }

  const body = {
    priceCents: Math.round(priceValue * 100),
    trialEnabled: $("trial-enabled").checked,
    trialDays: Number.parseInt($("trial-days").value, 10) || 0
  };

  button.disabled = true;
  if (status) {
    status.textContent = "Salvando...";
    status.className = "settings-status";
  }

  try {
    const data = await api("/api/admin-users?resource=settings", {
      method: "POST",
      body: JSON.stringify(body)
    });
    applySettings(data.settings);
    if (status) {
      status.textContent = "Configurações salvas.";
      status.className = "settings-status success";
    }
    await load({ silent: true });
  } catch (error) {
    if (status) {
      status.textContent = error.message || "Não foi possível salvar.";
      status.className = "settings-status error";
    }
  } finally {
    button.disabled = false;
  }
}

/* -------------------------------- Init --------------------------------- */
window.addEventListener("load", async () => {
  try {
    adminUser = await checkAuth();
    const emailEl = $("user-email");
    if (emailEl) emailEl.textContent = adminUser.email || "administrador";
  } catch (error) {
    console.error("Erro na autenticação:", error);
    return;
  }

  $("webhook-url").textContent = `${window.location.origin}/api/mp/webhook`;

  await load();
  refreshTimer = window.setInterval(() => load({ silent: true }), REFRESH_MS);

  $("refresh-users").addEventListener("click", () => load());
  $("settings-form").addEventListener("submit", saveSettings);

  $("copy-webhook").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("webhook-url").textContent);
      showAlert("URL do webhook copiada.", "success");
    } catch {
      showAlert("Copie a URL manualmente.", "error");
    }
  });

  $("users-search").addEventListener("input", (event) => {
    const value = event.target.value.trim();
    if (searchTimer) window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      currentQuery = value;
      load({ silent: true });
    }, 300);
  });

  $("logout-btn").addEventListener("click", async () => {
    if (!window.confirm("Sair do painel administrativo?")) return;
    if (refreshTimer) window.clearInterval(refreshTimer);
    try {
      await doLogout();
    } catch (error) {
      console.error("Erro ao sair:", error);
    }
  });
});
