import { motion } from "framer-motion";
import {
  Globe2,
  LayoutGrid,
  LogIn,
  Newspaper,
  RefreshCw,
  UserRound
} from "lucide-react";
import { HamburgerMenu } from "./HamburgerMenu.jsx";

const VIEW_META = {
  world: {
    kicker: "Planetary Observatory",
    title: "World Analysis",
    Icon: Globe2
  },
  github: {
    kicker: "Creator Profile",
    title: "Informações do criador",
    Icon: UserRound
  },
  streaming: {
    kicker: "Newsroom",
    title: "News",
    Icon: Newspaper
  },
  obtrello: {
    kicker: "Second Brain",
    title: "Obtrello",
    Icon: LayoutGrid
  },
  account: {
    kicker: "Subscription",
    title: "Minha conta",
    Icon: UserRound
  }
};

function accountLabel(account) {
  if (!account) return "Entrar";
  const name = account.user?.displayName || account.user?.email || "Minha conta";
  return name.split("@")[0].split(" ")[0].slice(0, 18);
}

export function Topbar({
  activeView = "github",
  onSelectView,
  statusText = "Conectando...",
  statusVariant = "connecting",
  isLoading = false,
  isRateLimited = false,
  onRefresh,
  account = null,
  authStatus = "loading",
  onAccount
}) {
  const isWorld = activeView === "world";
  const isStreaming = activeView === "streaming";
  const isHealthy = statusVariant === "online" || statusVariant === "cache";
  const isBusy = isLoading || statusVariant === "updating" || statusVariant === "connecting";
  const meta = VIEW_META[activeView] || VIEW_META.github;
  const ViewIcon = meta.Icon;
  const isPremium = Boolean(account?.entitlement?.active);

  const refreshLabel = isRateLimited
    ? "Atualização bloqueada temporariamente por rate limit da API"
    : isBusy
      ? isWorld
        ? "Sincronizando inteligência global..."
        : "Sincronizando dados do GitHub..."
      : isWorld
        ? "Atualizar inteligência global em tempo real"
        : "Atualizar dados do GitHub";

  return (
    <motion.header
      className="topbar"
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className={`topbar-inner ${isWorld ? "topbar-inner-wide" : ""}`}>
        <div className="brand">
          {typeof onSelectView === "function" && (
            <HamburgerMenu activeView={activeView} onSelectView={onSelectView} account={account} />
          )}

          <motion.div
            className="brand-icon"
            whileHover={{ scale: 1.06, rotate: 4 }}
            transition={{ type: "spring", stiffness: 320, damping: 20 }}
          >
            <ViewIcon size={18} aria-hidden="true" />
          </motion.div>
          <div className="brand-meta">
            <span className="brand-kicker">{meta.kicker}</span>
            <span className="brand-title">{meta.title}</span>
          </div>
        </div>

        <div className="topbar-actions">
          <div className="status-chip" role="status" aria-live="polite">
            <motion.span
              className={`status-dot ${statusVariant}`}
              animate={
                isHealthy || isBusy
                  ? {
                      scale: [1, 1.35, 1],
                      opacity: [1, 0.55, 1]
                    }
                  : { scale: 1, opacity: 1 }
              }
              transition={
                isHealthy || isBusy
                  ? { duration: 2.2, repeat: Infinity, ease: "easeInOut" }
                  : { duration: 0.2 }
              }
            />
            <strong id="status">{statusText}</strong>
          </div>

          {typeof onRefresh === "function" && (
            <motion.button
              type="button"
              className="refresh-btn"
              onClick={onRefresh}
              disabled={isBusy || isRateLimited}
              aria-label={refreshLabel}
              title={refreshLabel}
              whileHover={!isBusy && !isRateLimited ? { scale: 1.06 } : undefined}
              whileTap={!isBusy && !isRateLimited ? { scale: 0.94 } : undefined}
            >
              <motion.span
                style={{ display: "inline-flex" }}
                animate={isBusy ? { rotate: 360 } : { rotate: 0 }}
                transition={
                  isBusy
                    ? { duration: 1, repeat: Infinity, ease: "linear" }
                    : { duration: 0.2 }
                }
              >
                <RefreshCw size={14} aria-hidden="true" />
              </motion.span>
            </motion.button>
          )}

          <button
            type="button"
            className={`account-chip${isPremium ? " is-premium" : ""}`}
            onClick={onAccount}
            title={account?.user?.email || "Entrar na sua conta"}
          >
            {authStatus === "signedOut" || !account ? (
              <>
                <LogIn size={13} aria-hidden="true" />
                <span>Entrar</span>
              </>
            ) : (
              <>
                <span className="account-chip-avatar" aria-hidden="true">
                  {accountLabel(account).slice(0, 1).toUpperCase()}
                </span>
                <span>{accountLabel(account)}</span>
                {isPremium && <i className="account-chip-dot" aria-label="Premium ativo" />}
              </>
            )}
          </button>
        </div>
      </div>
    </motion.header>
  );
}

export default Topbar;
