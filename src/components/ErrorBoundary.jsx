import { Component } from "react";
import { RotateCcw } from "lucide-react";
import { AgentLine } from "./AgentLine.jsx";

/* Fallback de carregamento: a linha viva e o aviso, nunca a tela vazia. */
export function ViewLoading({ label = "Carregando..." }) {
  return (
    <div className="view-fallback" role="status" aria-live="polite">
      <span className="view-fallback-line" aria-hidden="true">
        <AgentLine agent="leak" size={132} decorative />
      </span>
      <p>{label}</p>
    </div>
  );
}

/* Uma falha de chunk (rede ruim, aba antiga durante deploy) não pode virar
   tela preta: mostra uma mensagem curta em primeira pessoa e o botão de
   tentar de novo, que recarrega a página. */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
    this.handleRetry = this.handleRetry.bind(this);
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    if (typeof console !== "undefined") {
      console.error("[view-error]", error, info?.componentStack || "");
    }
  }

  handleRetry() {
    if (typeof this.props.onRetry === "function") {
      this.props.onRetry();
    }
    if (typeof window !== "undefined" && typeof window.location?.reload === "function") {
      window.location.reload();
    }
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const {
      title = "Não consegui carregar esta página.",
      body = "Pode ter sido a rede ou uma atualização no site. Tente de novo.",
      retry = "Tentar de novo"
    } = this.props;

    return (
      <main className="view-error" role="alert">
        <span className="view-error-line" aria-hidden="true">
          <AgentLine agent="muza" state="waiting" size={148} decorative />
        </span>
        <h1>{title}</h1>
        <p>{body}</p>
        <button type="button" className="view-error-retry" onClick={this.handleRetry}>
          <RotateCcw size={15} aria-hidden="true" />
          <span>{retry}</span>
        </button>
      </main>
    );
  }
}

export default ErrorBoundary;
