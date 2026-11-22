// Painel admin — gerenciador de chats via API (Neon PostgreSQL).
// O login continua sendo feito pelo Firebase Authentication (assets/js/auth.js).

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** Cliente autenticado das rotas /api/admin-*. */
export class AdminApi {
  constructor(getToken) {
    this.getToken = typeof getToken === "function" ? getToken : async () => "";
  }

  async request(path, { method = "GET", body, signal } = {}) {
    const token = await this.getToken();
    if (!token) {
      throw new ApiError("Sessão expirada. Entre novamente no painel.", 401);
    }

    const response = await fetch(path, {
      method,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {})
      },
      body: body ? JSON.stringify(body) : undefined,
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
        body: { id: messageId, resposta }
      });
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }
}

export default ChatManager;
