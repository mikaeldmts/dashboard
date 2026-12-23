// Painel admin — Boas-vindas.
// Admin escolhe quais projetos aparecem na seção "O que está no ar agora"
// da página de boas-vindas e em que ordem. Dados via /api/admin-console.
import { checkAuth, doLogout } from "./auth.js";
import { AdminApi } from "./chat.js";

const api = new AdminApi();
const els = {};
let projects = [];
let isSaving = false;

function cacheElements() {
  for (const id of [
    "user-email",
    "logout-btn",
    "welcome-visible-count",
    "welcome-proj-list",
    "welcome-admin-status",
    "welcome-save-btn"
  ]) {
    els[id] = document.getElementById(id);
  }
}

function setStatus(text, variant = "") {
  const el = els["welcome-admin-status"];
  if (!el) return;
  el.textContent = text;
  el.className = `welcome-admin-status${variant ? ` ${variant}` : ""}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function visibleCount() {
  return projects.filter((project) => project.visible).length;
}

function render() {
  const list = els["welcome-proj-list"];
  if (!list) return;

  els["welcome-visible-count"].textContent = `${visibleCount()} de ${projects.length} visíveis`;

  if (!projects.length) {
    list.innerHTML = '<div class="empty-state"><p>Nenhum projeto encontrado.</p></div>';
    return;
  }

  list.innerHTML = projects
    .map((project, index) => {
      const hidden = !project.visible;
      return `
        <article class="welcome-proj-item${hidden ? " is-hidden" : ""}" data-id="${escapeHtml(project.id)}">
          <span class="welcome-proj-order">${String(index + 1).padStart(2, "0")}</span>
          <div class="welcome-proj-body">
            <span class="welcome-proj-name">${escapeHtml(project.name)}</span>
            <a class="welcome-proj-url" href="${escapeHtml(project.url)}" target="_blank" rel="noreferrer">
              ${escapeHtml(project.host)}
            </a>
          </div>
          <div class="welcome-proj-controls">
            <button type="button" class="welcome-order-btn" data-action="up" aria-label="Mover ${escapeHtml(project.name)} para cima" ${index === 0 ? "disabled" : ""}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 15-6-6-6 6" /></svg>
            </button>
            <button type="button" class="welcome-order-btn" data-action="down" aria-label="Mover ${escapeHtml(project.name)} para baixo" ${index === projects.length - 1 ? "disabled" : ""}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
            </button>
            <label class="welcome-switch" title="Exibir na página de boas-vindas">
              <input type="checkbox" data-action="visible" ${project.visible ? "checked" : ""} aria-label="Exibir ${escapeHtml(project.name)}" />
              <span class="welcome-switch-track" aria-hidden="true"></span>
              <span class="welcome-switch-label">${project.visible ? "Exibindo" : "Oculto"}</span>
            </label>
          </div>
        </article>
      `;
    })
    .join("");
}

async function load() {
  setStatus("");
  try {
    const data = await api.request("/api/admin-console?resource=welcome");
    projects = Array.isArray(data.projects) ? data.projects : [];
    render();
  } catch (error) {
    els["welcome-proj-list"].innerHTML =
      '<div class="empty-state"><p>Não foi possível carregar os projetos.</p></div>';
    setStatus(error?.message || "Falha ao carregar os projetos.", "error");
  }
}

async function save() {
  if (isSaving) return;
  isSaving = true;
  const button = els["welcome-save-btn"];
  const previousLabel = button.textContent;
  button.disabled = true;
  button.textContent = "Salvando...";
  setStatus("");

  try {
    const payload = projects.map((project, index) => ({
      id: project.id,
      visible: Boolean(project.visible),
      position: index
    }));
    const data = await api.request("/api/admin-console?resource=welcome", {
      method: "PUT",
      body: { projects: payload }
    });
    projects = Array.isArray(data.projects) ? data.projects : projects;
    render();
    setStatus("Alterações salvas. A página de boas-vindas já mostra a nova seleção.", "success");
  } catch (error) {
    setStatus(error?.message || "Não foi possível salvar as alterações.", "error");
  } finally {
    isSaving = false;
    button.disabled = false;
    button.textContent = previousLabel;
  }
}

function wireEvents() {
  els["welcome-proj-list"].addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const id = button.closest("[data-id]")?.dataset.id;
    const index = projects.findIndex((project) => project.id === id);
    if (index < 0) return;

    if (button.dataset.action === "up" && index > 0) {
      [projects[index - 1], projects[index]] = [projects[index], projects[index - 1]];
    } else if (button.dataset.action === "down" && index < projects.length - 1) {
      [projects[index + 1], projects[index]] = [projects[index], projects[index + 1]];
    } else {
      return;
    }
    setStatus("Ordem alterada. Salve para aplicar.", "");
    render();
  });

  els["welcome-proj-list"].addEventListener("change", (event) => {
    const input = event.target.closest('input[data-action="visible"]');
    if (!input) return;
    const id = input.closest("[data-id]")?.dataset.id;
    const project = projects.find((item) => item.id === id);
    if (!project) return;
    project.visible = input.checked;
    setStatus("Seleção alterada. Salve para aplicar.", "");
    render();
  });

  els["welcome-save-btn"].addEventListener("click", () => save());

  els["logout-btn"].addEventListener("click", async () => {
    if (!confirm("Sair do painel administrativo?")) return;
    try {
      await doLogout();
    } catch (error) {
      console.error("Erro ao fazer logout:", error);
    }
  });
}

window.addEventListener("load", async () => {
  cacheElements();
  wireEvents();
  try {
    const adminUser = await checkAuth();
    els["user-email"].textContent = adminUser.email || "administrador";
  } catch (error) {
    console.warn("Sessão inválida:", error?.message || error);
    return;
  }
  await load();
});
