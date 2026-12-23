// Painel admin — cliente da API (Neon PostgreSQL) autenticado pelo cookie de
// sessão httpOnly emitido em /api/admin-console?resource=login.

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function newIdempotencyKey() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idem_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

/** Cliente autenticado das rotas /api/admin-*. Usa o cookie de sessão. */
export class AdminApi {
  async request(path, { method = "GET", body, signal } = {}) {
    const response = await fetch(path, {
      method,
      headers: {
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {})
      },
      body: body ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
      cache: "no-store",
      signal
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      if (response.status === 401) {
        window.location.href = "login.html";
      }
      throw new ApiError(data?.error || `Falha na requisição (${response.status})`, response.status);
    }

    return data;
  }
}

// Compatibilidade com o painel existente.
export class ChatManager extends AdminApi {
  async loadChats() {
    const data = await this.request("/api/admin-console?resource=chats");
    return Array.isArray(data.chats) ? data.chats : [];
  }

  async loadMessages(chatId) {
    const data = await this.request(
      `/api/admin-console?resource=messages&chatId=${encodeURIComponent(chatId)}`
    );
    return Array.isArray(data.messages) ? data.messages : [];
  }

  async respondMessage(messageId, resposta) {
    try {
      await this.request("/api/admin-console?resource=reply", {
        method: "POST",
        body: { id: messageId, resposta, idempotency_key: newIdempotencyKey() }
      });
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async loadThreads() {
    const data = await this.request("/api/admin-console?resource=threads");
    return Array.isArray(data.threads) ? data.threads : [];
  }

  async loadThread(threadId) {
    const data = await this.request(
      `/api/admin-console?resource=thread&threadId=${encodeURIComponent(threadId)}`
    );
    return {
      thread: data.thread || null,
      messages: Array.isArray(data.messages) ? data.messages : []
    };
  }
}

export default ChatManager;
