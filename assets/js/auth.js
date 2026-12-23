// Autenticação do painel admin via /api/admin-console (email + senha das envs
// EMAIL_LOGIN_ADMIN/PASSWORD_ADMIN). A sessão é um cookie httpOnly assinado;
// nenhum SDK do Firebase é usado aqui.

const LOGIN_PAGE = "login.html";
const ADMIN_PAGE = "admin-chat.html";

async function readJson(response) {
  return response.json().catch(() => ({}));
}

/** Retorna { email } se a sessão for válida; senão redireciona para o login. */
export async function checkAuth() {
  const response = await fetch("/api/admin-console?resource=session", {
    method: "GET",
    credentials: "same-origin",
    headers: { Accept: "application/json" },
    cache: "no-store"
  });
  if (!response.ok) {
    if (!window.location.pathname.includes(LOGIN_PAGE)) {
      window.location.href = LOGIN_PAGE;
    }
    throw Object.assign(new Error("Sessão expirada. Entre novamente no painel."), {
      status: response.status
    });
  }
  const data = await readJson(response);
  return { email: data.email || "administrador" };
}

/** Login com email + senha. Erro genérico único para email ou senha errados. */
export async function doLogin(email, password) {
  const response = await fetch("/api/admin-console?resource=login", {
    method: "POST",
    credentials: "same-origin",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
    cache: "no-store"
  });
  const data = await readJson(response);
  if (!response.ok) {
    throw Object.assign(new Error(data?.error || "Email ou senha inválidos."), {
      status: response.status
    });
  }
  return data;
}

export async function doLogout() {
  try {
    await fetch("/api/admin-console?resource=logout", {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
      cache: "no-store"
    });
  } catch {
    // Mesmo sem rede, volta para o login.
  }
  window.location.href = LOGIN_PAGE;
}

// Página de login: formulário email + senha e redirecionamento se já logado.
if (window.location.pathname.includes(LOGIN_PAGE)) {
  document.addEventListener("DOMContentLoaded", async () => {
    const loginForm = document.getElementById("login-form");
    const errorElement = document.getElementById("error-message");
    const submitButton = document.getElementById("submit-btn");

    // Verifica se já existe sessão válida.
    try {
      const response = await fetch("/api/admin-console?resource=session", {
        method: "GET",
        credentials: "same-origin",
        headers: { Accept: "application/json" },
        cache: "no-store"
      });
      if (response.ok) {
        window.location.href = ADMIN_PAGE;
        return;
      }
    } catch {
      // Sem sessão: segue para o formulário.
    }

    if (!loginForm) return;

    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      const email = document.getElementById("email").value.trim();
      const password = document.getElementById("password").value;

      if (errorElement) {
        errorElement.textContent = "";
        errorElement.classList.add("hidden");
      }

      if (submitButton) {
        submitButton.disabled = true;
        submitButton.dataset.label = submitButton.innerHTML;
        submitButton.textContent = "Entrando...";
      }

      try {
        await doLogin(email, password);
        window.location.href = ADMIN_PAGE;
      } catch (error) {
        if (errorElement) {
          errorElement.textContent = error?.message || "Email ou senha inválidos.";
          errorElement.classList.remove("hidden");
        }
      } finally {
        if (submitButton) {
          submitButton.disabled = false;
          if (submitButton.dataset.label) submitButton.innerHTML = submitButton.dataset.label;
        }
      }
    });
  });
}
