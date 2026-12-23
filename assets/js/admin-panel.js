// Painel admin: sessão por cookie, recados (chat_messages), threads do Leak
// (leak_threads/leak_messages) e métricas (Neon PostgreSQL via /api).
import { checkAuth, doLogout } from "./auth.js";
import { ChatManager } from "./chat.js";
import { fetchAdminMetrics } from "./metrics.js";

const CHATS_REFRESH_MS = 30_000;
const MESSAGES_REFRESH_MS = 15_000;
const METRICS_REFRESH_MS = 20_000;
const COMMANDS = new Set(["@muza", "@leak", "@mikael", "@encerrar"]);

let adminUser = null;
const chatManager = new ChatManager();

let currentSelection = null; // { type: "chat" | "thread", id }
let currentMessageId = null;
let chatsData = {};
let threadsData = {};
let statusTimer = null;

/* ============ HELPERS ============ */
function setMetric(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = String(value);
}

function setNote(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function markMetricUnavailable(cardId, noteId) {
  document.getElementById(cardId)?.classList.add("is-offline");
  const valueEl = document.getElementById(cardId)?.querySelector(".metric-value");
  if (valueEl) valueEl.textContent = "—";
  setNote(noteId, "Sem acesso às métricas no banco de dados");
}

function formatRelativeTime(ms) {
  if (!ms) return "agora";
  const diffMinutes = Math.round((Date.now() - ms) / 60000);
  if (diffMinutes < 1) return "agora mesmo";
  if (diffMinutes < 60) return `${diffMinutes} min atrás`;
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} h atrás`;
  const diffDays = Math.round(diffHours / 24);
  return `${diffDays} d atrás`;
}

function toDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatChatTime(value) {
  const date = toDate(value);
  if (!date) return "-";
  return date.toLocaleString("pt-BR", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatClock(value) {
  const date = toDate(value);
  if (!date) return "-";
  return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function formatDateTime(value) {
  const date = toDate(value);
  if (!date) return "-";
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function authorLabel(author) {
  if (author === "muza") return "Muza";
  if (author === "mikael") return "Mikael";
  if (author === "admin") return "Admin";
  if (author === "leak") return "Leak";
  if (author === "visitor") return "Visitante";
  return "";
}

function authorClass(author) {
  if (author === "muza") return "author-muza";
  if (author === "mikael") return "author-mikael";
  if (author === "admin") return "author-admin";
  if (author === "leak") return "author-leak";
  return "";
}

function statusLabel(status) {
  if (status === "pending_muza") return "pendente · Muza";
  if (status === "closed") return "encerrada";
  return "aberta · Leak";
}

function setInputStatus(text, variant = "") {
  const el = document.getElementById("input-status");
  if (!el) return;
  el.textContent = text;
  el.className = `input-status${variant ? ` ${variant}` : ""}`;
  if (statusTimer) clearTimeout(statusTimer);
  if (text) {
    statusTimer = setTimeout(() => {
      el.textContent = "";
      el.className = "input-status";
    }, 4000);
  }
}

function setModalStatus(text, variant = "") {
  const el = document.getElementById("modal-status");
  if (!el) return;
  el.textContent = text;
  el.className = `modal-status${variant ? ` ${variant}` : ""}`;
}

/* ============ INIT ============ */
window.addEventListener("load", async () => {
  try {
    adminUser = await checkAuth();
    document.getElementById("user-email").textContent = adminUser.email || "administrador";
  } catch (error) {
    console.warn("Sessão inválida:", error?.message || error);
    return;
  }

  loadConversations();
  loadMetrics();

  window.setInterval(loadConversations, CHATS_REFRESH_MS);
  window.setInterval(loadMetrics, METRICS_REFRESH_MS);
  window.setInterval(() => {
    if (!currentSelection) return;
    if (currentSelection.type === "chat") loadMessages(currentSelection.id);
    else loadThread(currentSelection.id);
  }, MESSAGES_REFRESH_MS);
});

/* ============ METRICS ============ */
async function loadMetrics() {
  try {
    const metrics = await fetchAdminMetrics(chatManager);

    setMetric("metric-online", metrics.online ?? 0);
    setNote(
      "metric-online-note",
      metrics.online === 0 ? "nenhum visitante ativo agora" : "visitantes ativos agora (últimos 90s)"
    );

    setMetric("metric-questions", metrics.questionsLast24h ?? 0);
    setNote(
      "metric-questions-note",
      (metrics.questions || []).length === 0
        ? "nenhuma pergunta registrada ainda"
        : "perguntas nas últimas 24 h"
    );

    renderQuestions(metrics.questions || []);
  } catch (error) {
    console.warn("Métricas indisponíveis:", error?.message || error);
    markMetricUnavailable("metric-online-card", "metric-online-note");
    markMetricUnavailable("metric-questions-card", "metric-questions-note");
    const list = document.getElementById("questions-list");
    if (list) {
      list.innerHTML =
        '<div class="empty-state"><p>Não foi possível ler as perguntas.<br />Verifique a conexão com o banco.</p></div>';
    }
  }
}

function renderQuestions(questions) {
  const list = document.getElementById("questions-list");
  if (!list) return;

  list.innerHTML = "";

  if (!questions.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.innerHTML = "<p>Nenhuma pergunta ao Leak ainda.</p>";
    list.appendChild(empty);
    return;
  }

  for (const question of questions.slice(0, 12)) {
    const item = document.createElement("div");
    item.className = "question-item";

    const text = document.createElement("p");
    text.className = "question-text";
    text.textContent = question.pergunta || "(pergunta vazia)";

    const meta = document.createElement("div");
    meta.className = "question-meta";

    const tag = document.createElement("span");
    tag.className = `question-tag${question.modo === "world" ? " world" : ""}`;
    tag.textContent = question.modo === "world" ? "World" : "GitHub";

    const time = document.createElement("span");
    time.className = "question-time";
    time.textContent = formatRelativeTime(question.criadoEmMs);

    meta.appendChild(tag);
    meta.appendChild(time);
    item.appendChild(text);
    item.appendChild(meta);
    list.appendChild(item);
  }
}

/* ============ CONVERSATIONS (recados + threads Leak/Muza) ============ */
async function loadConversations() {
  try {
    const [chats, threads] = await Promise.all([
      chatManager.loadChats(),
      chatManager.loadThreads().catch(() => [])
    ]);
    displayConversations(chats, threads);
  } catch (error) {
    console.warn("Conversas indisponíveis:", error?.message || error);
    const list = document.getElementById("chats-list");
    if (list) {
      list.innerHTML = "";
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.innerHTML = "<p>Não foi possível carregar as conversas.</p>";
      list.appendChild(empty);
    }
  }
}

function displayConversations(chats, threads) {
  const list = document.getElementById("chats-list");
  if (!list) return;

  const safeChats = Array.isArray(chats) ? chats : [];
  const safeThreads = Array.isArray(threads) ? threads : [];

  const pendingChats = safeChats.reduce(
    (sum, chat) => sum + Number(chat.mensagensNaoRespondidas || 0),
    0
  );
  const pendingThreads = safeThreads.filter((thread) => thread.status === "pending_muza").length;
  const pendingTotal = pendingChats + pendingThreads;

  setMetric("metric-chats", safeChats.length + safeThreads.length);
  setMetric("metric-pending", pendingTotal);
  setNote(
    "metric-chats-note",
    safeChats.length + safeThreads.length === 1
      ? "1 conversa registrada"
      : `${safeChats.length + safeThreads.length} conversas registradas`
  );
  setNote(
    "metric-pending-note",
    pendingTotal === 1 ? "1 pendente (recados + threads)" : `${pendingTotal} pendentes (recados + threads)`
  );

  list.innerHTML = "";
  chatsData = {};
  threadsData = {};

  if (!safeChats.length && !safeThreads.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.innerHTML = "<p>Nenhuma conversa encontrada</p>";
    list.appendChild(empty);
    return;
  }

  // --- Recados (chat_messages), agrupados por chat_id ---
  if (safeChats.length) {
    const header = document.createElement("div");
    header.className = "list-section-title";
    header.innerHTML = `<span>Recados</span><span class="list-section-count">${safeChats.length}</span>`;
    list.appendChild(header);

    safeChats.sort((a, b) => b.mensagensNaoRespondidas - a.mensagensNaoRespondidas);

    for (const chat of safeChats) {
      chatsData[chat.chatId] = chat;

      const item = document.createElement("div");
      const isActive = currentSelection?.type === "chat" && currentSelection.id === chat.chatId;
      item.className = `chat-item${isActive ? " active" : ""}${
        chat.mensagensNaoRespondidas > 0 ? " is-pending" : ""
      }`;
      item.dataset.chatId = chat.chatId;
      item.addEventListener("click", () => selectChat(chat.chatId));

      const top = document.createElement("div");
      top.className = "chat-item-top";

      const name = document.createElement("span");
      name.className = "chat-item-name";
      name.textContent = chat.nome ?? "";

      const badge = document.createElement("span");
      badge.className = `chat-badge ${chat.mensagensNaoRespondidas > 0 ? "unread" : "read"}`;
      badge.textContent = String(chat.mensagensNaoRespondidas ?? 0);

      top.appendChild(name);
      top.appendChild(badge);

      const preview = document.createElement("div");
      preview.className = "chat-item-preview";
      preview.textContent = chat.ultimaMensagem ?? "";

      const time = document.createElement("div");
      time.className = "chat-item-time";
      time.textContent = formatChatTime(chat.ultimaHora);
      if (chat.ultimoRespondidoPor) {
        const who = document.createElement("span");
        who.className = `author-chip ${authorClass(chat.ultimoRespondidoPor)}`;
        who.textContent = authorLabel(chat.ultimoRespondidoPor);
        time.appendChild(who);
      }

      item.appendChild(top);
      item.appendChild(preview);
      item.appendChild(time);
      list.appendChild(item);
    }
  }

  // --- Threads ao vivo do Leak/Muza, agrupadas por thread_id ---
  if (safeThreads.length) {
    const header = document.createElement("div");
    header.className = "list-section-title";
    header.innerHTML = `<span>Leak · Muza</span><span class="list-section-count">${safeThreads.length}</span>`;
    list.appendChild(header);

    for (const thread of safeThreads) {
      threadsData[thread.thread_id] = thread;

      const item = document.createElement("div");
      const isActive =
        currentSelection?.type === "thread" && currentSelection.id === thread.thread_id;
      const pending = thread.status === "pending_muza";
      item.className = `chat-item thread-item${isActive ? " active" : ""}${pending ? " is-pending" : ""}`;
      item.dataset.threadId = thread.thread_id;
      item.addEventListener("click", () => selectThread(thread.thread_id));

      const top = document.createElement("div");
      top.className = "chat-item-top";

      const name = document.createElement("span");
      name.className = "chat-item-name";
      name.textContent = thread.visitor_name || "Visitante";

      const badge = document.createElement("span");
      badge.className = `chat-badge ${pending ? "pending-muza" : thread.status === "closed" ? "read" : "open"}`;
      badge.textContent = pending ? "Muza" : thread.status === "closed" ? "fim" : "Leak";

      top.appendChild(name);
      top.appendChild(badge);

      const preview = document.createElement("div");
      preview.className = "chat-item-preview";
      preview.textContent = thread.ultima_mensagem ?? "(sem mensagens)";

      const time = document.createElement("div");
      time.className = "chat-item-time";
      time.textContent = `${statusLabel(thread.status)} · ${formatChatTime(thread.atualizado_em)}`;

      item.appendChild(top);
      item.appendChild(preview);
      item.appendChild(time);
      list.appendChild(item);
    }
  }
}

/* ============ SELECT CHAT / THREAD ============ */
function markActiveItem() {
  document.querySelectorAll(".chat-item").forEach((item) => {
    const isChat = item.dataset.chatId && currentSelection?.type === "chat";
    const isThread = item.dataset.threadId && currentSelection?.type === "thread";
    const active =
      (isChat && item.dataset.chatId === currentSelection.id) ||
      (isThread && item.dataset.threadId === currentSelection.id);
    item.classList.toggle("active", Boolean(active));
  });
}

function selectChat(chatId) {
  currentSelection = { type: "chat", id: chatId };
  markActiveItem();

  const chat = chatsData[chatId];
  if (!chat) return;

  document.getElementById("no-chat-selected").style.display = "none";
  document.getElementById("chat-view").style.display = "flex";
  const inputWrapper = document.querySelector(".input-wrapper");
  if (inputWrapper) inputWrapper.style.display = "";
  document.getElementById("chat-title").textContent = `Chat com ${chat.nome}`;
  document.getElementById("chat-info").textContent =
    `${chat.totalMensagens} mensagens · ${chat.mensagensNaoRespondidas} não respondidas`;

  loadMessages(chatId);
}

function selectThread(threadId) {
  currentSelection = { type: "thread", id: threadId };
  markActiveItem();

  const thread = threadsData[threadId];
  if (!thread) return;

  document.getElementById("no-chat-selected").style.display = "none";
  document.getElementById("chat-view").style.display = "flex";
  const inputWrapper = document.querySelector(".input-wrapper");
  if (inputWrapper) inputWrapper.style.display = "none";
  document.getElementById("chat-title").textContent = `Thread com ${thread.visitor_name || "Visitante"}`;
  document.getElementById("chat-info").textContent =
    `${statusLabel(thread.status)} · ${thread.total_mensagens ?? 0} mensagens${thread.needs_mikael ? " · Mikael chamado" : ""}`;

  loadThread(threadId);
}

/* ============ RECADOS (messages) ============ */
async function loadMessages(chatId) {
  try {
    const messages = await chatManager.loadMessages(chatId);
    if (currentSelection?.type !== "chat" || currentSelection.id !== chatId) return;
    displayMessages(messages);
  } catch (error) {
    console.warn("Mensagens indisponíveis:", error?.message || error);
    const area = document.getElementById("messages-area");
    if (area) {
      area.innerHTML = "";
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.innerHTML = "<p>Não foi possível carregar as mensagens.</p>";
      area.appendChild(empty);
    }
  }
}

function displayMessages(messages) {
  const area = document.getElementById("messages-area");
  if (!area) return;

  area.innerHTML = "";

  for (const msg of Array.isArray(messages) ? messages : []) {
    const group = document.createElement("div");
    group.className = `message-group${msg.resposta ? "" : " is-pending"}`;
    group.dataset.messageId = msg.id;
    group.dataset.pending = msg.resposta ? "false" : "true";

    const fromUser = document.createElement("div");
    fromUser.className = "message-item from-user";

    const bubbleUser = document.createElement("div");
    bubbleUser.className = "message-bubble";
    bubbleUser.textContent = msg.mensagem ?? "";

    const timeUser = document.createElement("div");
    timeUser.className = "message-time";
    timeUser.textContent = `${formatClock(msg.hora)} · Visitante`;

    fromUser.appendChild(bubbleUser);
    fromUser.appendChild(timeUser);
    group.appendChild(fromUser);

    if (msg.resposta) {
      const author = msg.respondidoPor || "admin";
      const fromAdmin = document.createElement("div");
      fromAdmin.className = `message-item from-admin ${authorClass(author)}`;

      const bubbleAdmin = document.createElement("div");
      bubbleAdmin.className = "message-bubble";
      bubbleAdmin.textContent = msg.resposta;

      const timeAdmin = document.createElement("div");
      timeAdmin.className = "message-time";
      const chip = document.createElement("span");
      chip.className = `author-chip ${authorClass(author)}`;
      chip.textContent = authorLabel(author);
      timeAdmin.appendChild(chip);
      timeAdmin.appendChild(
        document.createTextNode(` respondido · ${formatClock(msg.horaResposta)}`)
      );

      fromAdmin.appendChild(bubbleAdmin);
      fromAdmin.appendChild(timeAdmin);
      group.appendChild(fromAdmin);
    } else {
      if (msg.claimAtivo) {
        const claimNote = document.createElement("div");
        claimNote.className = "claim-note";
        claimNote.textContent = "Muza está com claim desta mensagem (respondendo...)";
        group.appendChild(claimNote);
      }

      const button = document.createElement("button");
      button.type = "button";
      button.className = "response-inline-btn";
      button.dataset.messageId = msg.id;
      button.innerHTML =
        '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 17 4 12l5-5"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>';
      button.appendChild(document.createTextNode("Responder"));
      button.addEventListener("click", () => openResponseModal(msg.id, msg.mensagem ?? ""));

      group.appendChild(button);
    }

    area.appendChild(group);
  }

  area.scrollTop = area.scrollHeight;
}

/* ============ THREADS (Leak + Muza) ============ */
async function loadThread(threadId) {
  try {
    const { thread, messages } = await chatManager.loadThread(threadId);
    if (currentSelection?.type !== "thread" || currentSelection.id !== threadId) return;
    if (thread) threadsData[threadId] = { ...threadsData[threadId], ...thread };
    displayThreadMessages(messages, threadsData[threadId] || null);
  } catch (error) {
    console.warn("Thread indisponível:", error?.message || error);
    const area = document.getElementById("messages-area");
    if (area) {
      area.innerHTML = "";
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.innerHTML = "<p>Não foi possível carregar a thread.</p>";
      area.appendChild(empty);
    }
  }
}

function displayThreadMessages(messages, thread) {
  const area = document.getElementById("messages-area");
  if (!area) return;
  area.innerHTML = "";

  if (!Array.isArray(messages) || !messages.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.innerHTML = "<p>Nenhuma mensagem nesta thread.</p>";
    area.appendChild(empty);
    return;
  }

  const summary = document.createElement("div");
  summary.className = `thread-summary${thread?.status === "pending_muza" ? " is-pending" : ""}`;
  summary.innerHTML =
    `<span class="thread-status-dot"></span>` +
    `<span>${statusLabel(thread?.status || "open")}</span>` +
    (thread?.needs_mikael ? '<span class="author-chip author-mikael">Mikael chamado</span>' : "");
  area.appendChild(summary);

  for (const item of messages) {
    const content = String(item.content || "").trim();
    if (!content) continue;
    const role = ["visitor", "leak", "muza", "mikael"].includes(item.role) ? item.role : "leak";

    if (COMMANDS.has(content)) {
      const cmd = document.createElement("div");
      cmd.className = `thread-command thread-command-${role}`;
      cmd.textContent = content;
      const prompt = document.createElement("span");
      prompt.className = "thread-command-prompt";
      prompt.textContent = `${role}@nb:~$ `;
      cmd.prepend(prompt);
      area.appendChild(cmd);
      continue;
    }

    const row = document.createElement("div");
    row.className = `message-item thread-message from-${role} ${authorClass(role)}`;

    const meta = document.createElement("div");
    meta.className = "thread-message-meta";
    const chip = document.createElement("span");
    chip.className = `author-chip ${authorClass(role)}`;
    chip.textContent = authorLabel(role);
    meta.appendChild(chip);
    const time = document.createElement("span");
    time.className = "thread-message-time";
    time.textContent = formatDateTime(item.criado_em);
    meta.appendChild(time);

    const bubble = document.createElement("div");
    bubble.className = "message-bubble";
    bubble.textContent = content;

    row.appendChild(meta);
    row.appendChild(bubble);
    area.appendChild(row);
  }

  area.scrollTop = area.scrollHeight;
}

/* ============ RESPONSE ============ */
function openResponseModal(msgId, original) {
  currentMessageId = msgId;
  document.getElementById("original-message").textContent = original;
  document.getElementById("modal-response").value = "";
  setModalStatus("");
  document.getElementById("response-modal").classList.add("active");
  document.getElementById("modal-response").focus({ preventScroll: true });
}

function closeResponseModal() {
  document.getElementById("response-modal").classList.remove("active");
  currentMessageId = null;
}

async function submitResponse() {
  const resp = document.getElementById("modal-response").value.trim();
  if (!resp) {
    setModalStatus("Digite uma resposta antes de enviar.", "error");
    return;
  }
  if (!currentMessageId) {
    setModalStatus("Mensagem não identificada. Reabra a conversa.", "error");
    return;
  }

  const submitBtn = document.getElementById("modal-submit");
  const previousLabel = submitBtn.textContent;
  submitBtn.disabled = true;
  submitBtn.textContent = "Enviando...";
  setModalStatus("");

  const result = await chatManager.respondMessage(currentMessageId, resp);

  submitBtn.disabled = false;
  submitBtn.textContent = previousLabel;

  if (result.success) {
    closeResponseModal();
    loadConversations();
    if (currentSelection?.type === "chat") loadMessages(currentSelection.id);
  } else {
    setModalStatus(`Erro: ${result.error}`, "error");
  }
}

function findFirstPendingMessageId() {
  const group = document.querySelector('.message-group[data-pending="true"]');
  return group?.dataset.messageId || null;
}

async function sendResponse() {
  if (currentSelection?.type !== "chat") {
    setInputStatus("Selecione um recado antes de responder.", "error");
    return;
  }

  const inputEl = document.getElementById("response-input");
  const resp = inputEl.value.trim();
  if (!resp) {
    setInputStatus("Digite uma resposta antes de enviar.", "error");
    return;
  }

  const targetId = findFirstPendingMessageId();
  if (!targetId) {
    setInputStatus("Nenhuma mensagem pendente neste chat.", "error");
    return;
  }

  const sendBtn = document.getElementById("send-btn");
  sendBtn.disabled = true;
  setInputStatus("Enviando...");

  const result = await chatManager.respondMessage(targetId, resp);

  sendBtn.disabled = false;

  if (result.success) {
    inputEl.value = "";
    document.getElementById("char-count").textContent = "0";
    setInputStatus("Resposta enviada.", "success");
    loadConversations();
    loadMessages(currentSelection.id);
  } else {
    setInputStatus(`Erro: ${result.error}`, "error");
  }
}

/* ============ CONTROLS ============ */
document.getElementById("refresh-chats").addEventListener("click", () => {
  loadConversations();
  loadMetrics();
});
document.getElementById("send-btn").addEventListener("click", () => sendResponse());
document.getElementById("modal-cancel").addEventListener("click", () => closeResponseModal());
document.getElementById("modal-close").addEventListener("click", () => closeResponseModal());
document.getElementById("modal-submit").addEventListener("click", () => submitResponse());

document.getElementById("logout-btn").addEventListener("click", async () => {
  if (!confirm("Sair do painel administrativo?")) return;
  try {
    await doLogout();
  } catch (error) {
    console.error("Erro ao fazer logout:", error);
  }
});

const responseInput = document.getElementById("response-input");
responseInput.addEventListener("input", (event) => {
  document.getElementById("char-count").textContent = event.target.value.length;
});

document.addEventListener("keydown", (event) => {
  const modalOpen = document.getElementById("response-modal").classList.contains("active");
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    if (modalOpen) {
      submitResponse();
    } else {
      sendResponse();
    }
  }
  if (event.key === "Escape" && modalOpen) {
    closeResponseModal();
  }
});

document.getElementById("response-modal").addEventListener("click", (event) => {
  if (event.target.id === "response-modal") closeResponseModal();
});
