import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BadgeCheck,
  Copy,
  CreditCard,
  ExternalLink,
  KeyRound,
  LayoutGrid,
  Loader2,
  LogOut,
  Mail,
  ShieldCheck,
  Sparkles,
  UserRound,
  XCircle
} from "lucide-react";
import {
  apiRequest,
  authErrorMessage,
  sendPasswordReset,
  signInWithEmail,
  signOutUser,
  signUpWithEmail
} from "../lib/authClient.js";
import { PLAN_FALLBACK, fetchPlanConfig, formatPrice, startCheckout } from "../lib/billing.js";

function formatDate(value, withTime = false) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {})
  });
}

function planLabel(entitlement) {
  if (!entitlement) return "Carregando plano...";
  if (entitlement.source === "admin") return "Administrador · acesso total";
  if (entitlement.source === "manual") return "Acesso liberado pelo administrador";
  if (entitlement.source === "subscription") return "Assinatura ativa";
  if (entitlement.source === "trial") return "Período de teste";
  if (entitlement.source === "suspended") return "Conta suspensa";
  return "Sem assinatura ativa";
}

export function AccountView({ account, authStatus, accountError, onRefresh, onNavigate }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [plan, setPlan] = useState(PLAN_FALLBACK);
  const [busy, setBusy] = useState("");
  const [tokenUrl, setTokenUrl] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    fetchPlanConfig().then((config) => {
      if (active) setPlan(config);
    });
    return () => {
      active = false;
    };
  }, []);

  const checkoutHandled = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined" || checkoutHandled.current) return undefined;
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") === "return" && account) {
      checkoutHandled.current = true;
      setNotice("Recebemos seu retorno do Mercado Pago. Confirmando a assinatura...");
      onRefresh?.();
      const timer = window.setTimeout(() => setNotice(""), 6000);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [account, onRefresh]);

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setNotice("");

    if (!email.trim() || !password) {
      setFormError("Preencha e-mail e senha.");
      return;
    }
    if (mode === "signup" && password.length < 6) {
      setFormError("A senha precisa ter pelo menos 6 caracteres.");
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "signup") {
        await signUpWithEmail(email.trim(), password, name);
      } else {
        await signInWithEmail(email.trim(), password);
      }
      setEmail("");
      setPassword("");
      setNotice("");
    } catch (error) {
      setFormError(authErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReset() {
    if (!email.trim()) {
      setFormError("Informe seu e-mail para recuperar a senha.");
      return;
    }
    try {
      await sendPasswordReset(email.trim());
      setFormError("");
      setNotice("Enviamos um link de recuperação para o seu e-mail.");
    } catch (error) {
      setFormError(authErrorMessage(error));
    }
  }

  async function handleSubscribe() {
    setBusy("subscribe");
    setFormError("");
    try {
      await startCheckout();
    } catch (error) {
      setFormError(error?.message || "Não foi possível iniciar a assinatura.");
      setBusy("");
    }
  }

  async function handleCancel() {
    if (!window.confirm("Cancelar a assinatura agora? Você continua com acesso até o fim do período já pago.")) {
      return;
    }
    setBusy("cancel");
    setFormError("");
    try {
      await apiRequest("/api/account?action=cancel", { method: "POST" });
      await onRefresh?.();
      setNotice("Assinatura cancelada no Mercado Pago.");
    } catch (error) {
      setFormError(error?.message || "Não foi possível cancelar agora.");
    } finally {
      setBusy("");
    }
  }

  async function handleGenerateToken() {
    setBusy("token");
    setFormError("");
    try {
      const data = await apiRequest("/api/account?action=token", { method: "POST" });
      setTokenUrl(data.url);
      await onRefresh?.();
    } catch (error) {
      setFormError(error?.message || "Não foi possível gerar o link.");
    } finally {
      setBusy("");
    }
  }

  async function handleRevokeToken() {
    if (!window.confirm("Revogar o link do Obtrello? Qualquer link salvo deixará de funcionar.")) return;
    setBusy("revoke");
    setFormError("");
    try {
      await apiRequest("/api/account?action=revoke", { method: "POST" });
      setTokenUrl("");
      await onRefresh?.();
      setNotice("Link do Obtrello revogado. Gere um novo quando quiser.");
    } catch (error) {
      setFormError(error?.message || "Não foi possível revogar o link.");
    } finally {
      setBusy("");
    }
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(tokenUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setFormError("Não foi possível copiar automaticamente. Selecione o link manualmente.");
    }
  }

  async function handleLogout() {
    await signOutUser();
    setTokenUrl("");
    onNavigate?.("welcome");
  }

  if (authStatus === "loading") {
    return (
      <main className="account-view">
        <div className="account-loading">
          <Loader2 size={20} className="spin-icon" aria-hidden="true" />
          <span>Carregando sua conta...</span>
        </div>
      </main>
    );
  }

  if (authStatus !== "ready" || !account) {
    return (
      <main className="account-view">
        <motion.section
          className="account-auth"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <header className="account-auth-head">
            <span className="account-kicker">DATAZEROMI · ACESSO</span>
            <h1>{mode === "signup" ? "Crie sua conta" : "Entre na sua conta"}</h1>
            <p>
              World Analysis completo, Obtrello e previsões estratégicas em uma única suíte de
              ferramentas.
            </p>
          </header>

          <div className="account-tabs" role="tablist" aria-label="Entrar ou criar conta">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`account-tab${mode === "login" ? " active" : ""}`}
              onClick={() => {
                setMode("login");
                setFormError("");
              }}
            >
              Entrar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signup"}
              className={`account-tab${mode === "signup" ? " active" : ""}`}
              onClick={() => {
                setMode("signup");
                setFormError("");
              }}
            >
              Criar conta
            </button>
          </div>

          {plan.trialEnabled && plan.trialDays > 0 && mode === "signup" && (
            <div className="account-trial-banner">
              <Sparkles size={15} aria-hidden="true" />
              <span>
                {plan.trialDays === 1
                  ? "1 dia grátis ao criar a conta"
                  : `${plan.trialDays} dias grátis ao criar a conta`}{" "}
                — sem cartão. Depois, {formatPrice(plan.priceCents, plan.currency)}/mês.
              </span>
            </div>
          )}

          {formError && (
            <div className="account-alert error" role="alert">
              <XCircle size={15} aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}
          {accountError && !formError && (
            <div className="account-alert error" role="alert">
              <XCircle size={15} aria-hidden="true" />
              <span>{accountError}</span>
            </div>
          )}
          {notice && (
            <div className="account-alert success" role="status">
              <BadgeCheck size={15} aria-hidden="true" />
              <span>{notice}</span>
            </div>
          )}

          <form className="account-form" onSubmit={handleSubmit}>
            {mode === "signup" && (
              <label className="account-field">
                <span>Nome</span>
                <div className="account-input">
                  <UserRound size={15} aria-hidden="true" />
                  <input
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Como devemos te chamar"
                    autoComplete="name"
                    maxLength={80}
                  />
                </div>
              </label>
            )}

            <label className="account-field">
              <span>E-mail</span>
              <div className="account-input">
                <Mail size={15} aria-hidden="true" />
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="voce@email.com"
                  autoComplete="email"
                  required
                />
              </div>
            </label>

            <label className="account-field">
              <span>Senha</span>
              <div className="account-input">
                <KeyRound size={15} aria-hidden="true" />
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={mode === "signup" ? "Mínimo de 6 caracteres" : "Sua senha"}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  required
                />
              </div>
            </label>

            <button type="submit" className="account-primary-btn" disabled={submitting}>
              {submitting ? (
                <Loader2 size={15} className="spin-icon" aria-hidden="true" />
              ) : (
                <ArrowRight size={15} aria-hidden="true" />
              )}
              {mode === "signup" ? "Criar conta" : "Entrar"}
            </button>
          </form>

          <div className="account-auth-foot">
            {mode === "login" ? (
              <button type="button" className="account-link-btn" onClick={handleReset}>
                Esqueci minha senha
              </button>
            ) : (
              <span>
                Ao criar a conta você concorda com o uso responsável da plataforma.
              </span>
            )}
          </div>

          <div className="account-plan-hint">
            <CreditCard size={14} aria-hidden="true" />
            <span>
              Plano mensal de {formatPrice(plan.priceCents, plan.currency)} · cancele quando quiser
            </span>
          </div>
        </motion.section>
      </main>
    );
  }

  const entitlement = account.entitlement || {};
  const subscription = account.subscription || {};
  const isPremium = Boolean(entitlement.active);
  const price = formatPrice(account.settings?.priceCents ?? plan.priceCents, plan.currency);
  const until = formatDate(entitlement.until);
  const displayName = account.user?.displayName || account.user?.email || "Assinante";

  return (
    <main className="account-view">
      <div className="account-grid">
        <motion.section
          className="account-card account-profile"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <header className="account-profile-head">
            <span className="account-avatar" aria-hidden="true">
              {displayName.slice(0, 1).toUpperCase()}
            </span>
            <div>
              <span className="account-kicker">MINHA CONTA</span>
              <h1>{displayName}</h1>
              <p>{account.user?.email}</p>
            </div>
          </header>

          <div className={`account-plan ${isPremium ? "is-active" : ""}`}>
            <div className="account-plan-top">
              <span className="account-plan-label">{planLabel(entitlement)}</span>
              <span className={`account-plan-badge ${isPremium ? "active" : "free"}`}>
                {isPremium ? "PREMIUM" : "FREE"}
              </span>
            </div>
            <p className="account-plan-detail">
              {entitlement.source === "trial" && until
                ? `Teste grátis válido até ${until}. Assine para não perder o acesso.`
                : entitlement.source === "subscription" && until
                  ? `Próxima cobrança em ${until}.`
                  : entitlement.source === "manual"
                    ? until
                      ? `Acesso liberado até ${until}.`
                      : "Acesso liberado sem prazo pelo administrador."
                    : isPremium
                      ? "Acesso completo a todas as ferramentas."
                      : "O Obtrello e os dados avançados do World Analysis são exclusivos para assinantes."}
            </p>

            {isPremium ? (
              <div className="account-plan-actions">
                {entitlement.source === "trial" && (
                  <button
                    type="button"
                    className="account-primary-btn"
                    onClick={handleSubscribe}
                    disabled={busy === "subscribe" || account.paymentsConfigured === false}
                  >
                    {busy === "subscribe" ? (
                      <Loader2 size={15} className="spin-icon" aria-hidden="true" />
                    ) : (
                      <Sparkles size={15} aria-hidden="true" />
                    )}
                    Fazer upgrade agora · {price}/mês
                  </button>
                )}
                <button
                  type="button"
                  className="account-secondary-btn"
                  onClick={() => onNavigate?.("obtrello")}
                >
                  <LayoutGrid size={14} aria-hidden="true" />
                  Abrir Obtrello
                </button>
                {entitlement.source === "subscription" && subscription.status !== "cancelled" && (
                  <button
                    type="button"
                    className="account-ghost-btn danger"
                    onClick={handleCancel}
                    disabled={busy === "cancel"}
                  >
                    {busy === "cancel" ? "Cancelando..." : "Cancelar assinatura"}
                  </button>
                )}
              </div>
            ) : (
              <div className="account-plan-actions">
                <button
                  type="button"
                  className="account-primary-btn"
                  onClick={handleSubscribe}
                  disabled={busy === "subscribe" || account.paymentsConfigured === false}
                >
                  {busy === "subscribe" ? (
                    <Loader2 size={15} className="spin-icon" aria-hidden="true" />
                  ) : (
                    <CreditCard size={15} aria-hidden="true" />
                  )}
                  Assinar por {price}/mês
                </button>
                <span className="account-plan-secure">
                  <ShieldCheck size={13} aria-hidden="true" />
                  Pagamento seguro via Mercado Pago
                </span>
                {account.paymentsConfigured === false && (
                  <span className="account-plan-warn">
                    Pagamentos ainda não configurados pelo administrador.
                  </span>
                )}
              </div>
            )}
          </div>

          {formError && (
            <div className="account-alert error" role="alert">
              <XCircle size={15} aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}
          {notice && (
            <div className="account-alert success" role="status">
              <BadgeCheck size={15} aria-hidden="true" />
              <span>{notice}</span>
            </div>
          )}

          <div className="account-actions-row">
            <button type="button" className="account-ghost-btn" onClick={() => onRefresh?.()}>
              Atualizar dados
            </button>
            {account?.isAdmin && (
              <a className="account-ghost-btn" href="admin-chat.html">
                <ExternalLink size={13} aria-hidden="true" />
                Painel administrativo
              </a>
            )}
            <button type="button" className="account-ghost-btn danger" onClick={handleLogout}>
              <LogOut size={13} aria-hidden="true" />
              Sair
            </button>
          </div>
        </motion.section>

        <motion.section
          className="account-card account-link-card"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.06 }}
        >
          <header className="account-card-head">
            <span className="account-kicker">OBTRELLO · LINK PESSOAL</span>
            <h2>Acesso direto sem login</h2>
            <p>
              Gere um link secreto que abre apenas o seu Obtrello. Salve no WhatsApp ou nos
              favoritos para registrar ideias em segundos. Se o link vazar, revogue e gere outro.
            </p>
          </header>

          {tokenUrl ? (
            <div className="account-token-box">
              <label htmlFor="obtrello-token-url">Seu novo link (guarde com cuidado)</label>
              <div className="account-token-row">
                <input id="obtrello-token-url" type="text" value={tokenUrl} readOnly onFocus={(e) => e.target.select()} />
                <button type="button" className="account-secondary-btn" onClick={handleCopy}>
                  <Copy size={14} aria-hidden="true" />
                  {copied ? "Copiado" : "Copiar"}
                </button>
              </div>
              <a className="account-token-open" href={tokenUrl} target="_blank" rel="noopener noreferrer">
                Abrir Obtrello com este link
                <ExternalLink size={13} aria-hidden="true" />
              </a>
              <p className="account-token-warn">
                Por segurança, o link completo aparece apenas uma vez. Ele dá acesso total ao seu
                Obtrello sem pedir login.
              </p>
            </div>
          ) : (
            <div className="account-token-empty">
              {account.user?.hasObtrelloToken ? (
                <p>
                  Você já tem um link ativo criado em{" "}
                  {formatDate(account.user.obtrelloTokenCreatedAt) || "data anterior"}. Se precisar
                  dele novamente, gere um novo (o anterior deixa de funcionar).
                </p>
              ) : (
                <p>Nenhum link pessoal ativo. Gere o primeiro para acessar o Obtrello em 1 toque.</p>
              )}
              <button
                type="button"
                className="account-primary-btn"
                onClick={handleGenerateToken}
                disabled={busy === "token" || !isPremium}
                title={!isPremium ? "O Obtrello é exclusivo para assinantes" : undefined}
              >
                {busy === "token" ? (
                  <Loader2 size={15} className="spin-icon" aria-hidden="true" />
                ) : (
                  <Sparkles size={15} aria-hidden="true" />
                )}
                Gerar link do Obtrello
              </button>
              {account.user?.hasObtrelloToken && (
                <button
                  type="button"
                  className="account-ghost-btn danger"
                  onClick={handleRevokeToken}
                  disabled={busy === "revoke"}
                >
                  {busy === "revoke" ? "Revogando..." : "Revogar link atual"}
                </button>
              )}
              {!isPremium && (
                <p className="account-plan-warn">
                  O link pessoal é liberado junto com o plano Premium.
                </p>
              )}
            </div>
          )}
        </motion.section>
      </div>
    </main>
  );
}

export default AccountView;
