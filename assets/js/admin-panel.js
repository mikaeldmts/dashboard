// Painel admin: autenticação, chats do Firestore e métricas em tempo real.
import { checkAuth, doLogout } from "./auth.js";
import ChatManager from "./chat.js";
import { subscribeOnlineUsers, subscribeOverthinkerQuestions } from "./metrics.js";

const chatManager = new ChatManager();
let currentChatId = null;
let currentMessageId = null;
let chatsData = {};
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
  setNote(noteId, "Sem acesso às métricas no Firestore");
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
    const user = await checkAuth();
    document.getElementById("user-email").textContent = user.email;
  } catch (error) {
    console.error("Erro na autenticação:", error);
  }

  window.loadChats();
  initMetrics();
});

/* ============ METRICS ============ */
function initMetrics() {
  subscribeOnlineUsers(
    (count) => {
      setMetric("metric-online", count);
      setNote(
        "metric-online-note",
        count === 0 ? "nenhum visitante ativo agora" : "visitantes ativos agora (últimos 90s)"
      );
    },
    (error) => {
      console.warn("Presença indisponível:", error?.code || error?.message || error);
      markMetricUnavailable("metric-online-card", "metric-online-note");
    }
  );

  subscribeOverthinkerQuestions(
    (questions) => {
      renderQuestions(questions);
      const last24h = Date.now() - 24 * 60 * 60 * 1000;
      const recentCount = questions.filter(
        (q) => q.criadoEmMs !== null && q.criadoEmMs >= last24h
      ).length;
      setMetric("metric-questions", recentCount);
      setNote(
        "metric-questions-note",
        questions.length === 0 ? "nenhuma pergunta registrada ainda" : "perguntas nas últimas 24 h"
      );
    },
    (error) => {
      console.warn(
        "Perguntas do Overthinker indisponíveis:",
        error?.code || error?.message || error
      );
      markMetricUnavailable("metric-questions-card", "metric-questions-note");
      const list = document.getElementById("questions-list");
      if (list) {
        list.innerHTML =
          '<div class="empty-state"><p>Não foi possível ler as perguntas.<br />Verifique as regras do Firestore.</p></div>';
      }
    }
  );
}

function renderQuestions(questions) {
  const list = document.getElementById("questions-list");
  if (!list) return;

  list.innerHTML = "";

  if (!questions.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.innerHTML = "<p>Nenhuma pergunta ao Overthinker ainda.</p>";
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

/* ============ CHATS ============ */
window.loadChats = function loadChats() {
  chatManager.onChatsLoad((chats) => {
    window.displayChats(chats);
  });
};

window.displayChats = function displayChats(chats) {
  const list = document.getElementById("chats-list");
  if (!list) return;

  const safeChats = Array.isArray(chats) ? chats : [];
  const pendingTotal = safeChats.reduce(
    (sum, chat) => sum + Number(chat.mensagensNaoRespondidas || 0),
    0
  );

  setMetric("metric-chats", safeChats.length);
  setMetric("metric-pending", pendingTotal);
  setNote(
    "metric-chats-note",
    safeChats.length === 1 ? "1 conversa registrada" : `${safeChats.length} conversas registradas`
  );
  setNote(
    "metric-pending-note",
    pendingTotal === 1 ? "1 mensagem pendente" : `${pendingTotal} mensagens pendentes`
  );

  if (!safeChats.length) {
    list.innerHTML = "";
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.innerHTML = "<p>Nenhum chat encontrado</p>";
    list.appendChild(empty);
    return;
  }

  safeChats.sort((a, b) => b.mensagensNaoRespondidas - a.mensagensNaoRespondidas);

  list.innerHTML = "";
  chatsData = {};

  for (const chat of safeChats) {
    chatsData[chat.chatId] = chat;

    const hora = chat.ultimaHora
      ? new Date(chat.ultimaHora.toDate?.() || chat.ultimaHora).toLocaleString("pt-BR", {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit"
        })
      : "-";

    const item = document.createElement("div");
    item.className = `chat-item${currentChatId === chat.chatId ? " active" : ""}`;
    item.dataset.chatId = chat.chatId;
    item.addEventListener("click", () => window.selectChat(chat.chatId));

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
    time.textContent = hora;

    item.appendChild(top);
    item.appendChild(preview);
    item.appendChild(time);

    list.appendChild(item);
  }
};

/* ============ SELECT CHAT ============ */
window.selectChat = function selectChat(chatId) {
  currentChatId = chatId;

  document.querySelectorAll(".chat-item").forEach((item) => {
    item.classList.toggle("active", item.dataset.chatId === chatId);
  });

  const chat = chatsData[chatId];
  if (!chat) return;

  document.getElementById("no-chat-selected").style.display = "none";
  document.getElementById("chat-view").style.display = "flex";
  document.getElementById("chat-title").textContent = `Chat com ${chat.nome}`;
  document.getElementById("chat-info").textContent =
    `${chat.totalMensagens} mensagens · ${chat.mensagensNaoRespondidas} não respondidas`;

  window.loadMessages(chatId);
};

/* ============ MESSAGES ============ */
window.loadMessages = function loadMessages(chatId) {
  chatManager.onChatMessagesLoad(chatId, (messages) => {
    window.displayMessages(messages);
  });
};

window.displayMessages = function displayMessages(messages) {
  const area = document.getElementById("messages-area");
  if (!area) return;

  area.innerHTML = "";

  for (const msg of Array.isArray(messages) ? messages : []) {
    const hora = msg.hora
      ? new Date(msg.hora.toDate?.() || msg.hora).toLocaleTimeString("pt-BR", {
          hour: "2-digit",
          minute: "2-digit"
        })
      : "-";

    const group = document.createElement("div");
    group.className = "message-group";
    group.dataset.messageId = msg.id;
    group.dataset.pending = msg.resposta ? "false" : "true";

    const fromUser = document.createElement("div");
    fromUser.className = "message-item from-user";

    const bubbleUser = document.createElement("div");
    bubbleUser.className = "message-bubble";
    bubbleUser.textContent = msg.mensagem ?? "";

    const timeUser = document.createElement("div");
    timeUser.className = "message-time";
    timeUser.textContent = hora;

    fromUser.appendChild(bubbleUser);
    fromUser.appendChild(timeUser);
    group.appendChild(fromUser);

    if (msg.resposta) {
      const fromAdmin = document.createElement("div");
      fromAdmin.className = "message-item from-admin";

      const bubbleAdmin = document.createElement("div");
      bubbleAdmin.className = "message-bubble";
      bubbleAdmin.textContent = msg.resposta;

      const timeAdmin = document.createElement("div");
      timeAdmin.className = "message-time";
      timeAdmin.textContent = "Respondido";

      fromAdmin.appendChild(bubbleAdmin);
      fromAdmin.appendChild(timeAdmin);
      group.appendChild(fromAdmin);
    } else {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "response-inline-btn";
      button.dataset.messageId = msg.id;
      button.innerHTML =
        '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 17 4 12l5-5"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>';
      button.appendChild(document.createTextNode("Responder"));
      button.addEventListener("click", () =>
        window.openResponseModal(msg.id, msg.mensagem ?? "")
      );

      group.appendChild(button);
    }

    area.appendChild(group);
  }

  area.scrollTop = area.scrollHeight;
};

/* ============ RESPONSE ============ */
window.openResponseModal = function openResponseModal(msgId, original) {
  currentMessageId = msgId;
  document.getElementById("original-message").textContent = original;
  document.getElementById("modal-response").value = "";
  setModalStatus("");
  document.getElementById("response-modal").classList.add("active");
  document.getElementById("modal-response").focus({ preventScroll: true });
};

window.closeResponseModal = function closeResponseModal() {
  document.getElementById("response-modal").classList.remove("active");
  currentMessageId = null;
};

window.submitResponse = async function submitResponse() {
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
    window.closeResponseModal();
    window.loadChats();
    if (currentChatId) window.loadMessages(currentChatId);
  } else {
    setModalStatus(`Erro: ${result.error}`, "error");
  }
};

function findFirstPendingMessageId() {
  const group = document.querySelector('.message-group[data-pending="true"]');
  return group?.dataset.messageId || null;
}

window.sendResponse = async function sendResponse() {
  if (!currentChatId) {
    setInputStatus("Selecione um chat antes de responder.", "error");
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
    window.loadChats();
    window.loadMessages(currentChatId);
  } else {
    setInputStatus(`Erro: ${result.error}`, "error");
  }
};

/* ============ CONTROLS ============ */
document.getElementById("refresh-chats").addEventListener("click", () => window.loadChats());
document.getElementById("send-btn").addEventListener("click", () => window.sendResponse());
document.getElementById("modal-cancel").addEventListener("click", () => window.closeResponseModal());
document.getElementById("modal-close").addEventListener("click", () => window.closeResponseModal());
document.getElementById("modal-submit").addEventListener("click", () => window.submitResponse());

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
      window.submitResponse();
    } else {
      window.sendResponse();
    }
  }
  if (event.key === "Escape" && modalOpen) {
    window.closeResponseModal();
  }
});

document.getElementById("response-modal").addEventListener("click", (event) => {
  if (event.target.id === "response-modal") window.closeResponseModal();
});
