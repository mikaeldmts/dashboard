import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Radio } from "lucide-react";

/** Contagem regressiva até a próxima reanálise. */
export function useReanalysisCountdown(nextAt) {
  const [seconds, setSeconds] = useState(() =>
    nextAt ? Math.max(0, Math.ceil((nextAt - Date.now()) / 1000)) : 0
  );

  useEffect(() => {
    const tick = () => {
      setSeconds(nextAt ? Math.max(0, Math.ceil((nextAt - Date.now()) / 1000)) : 0);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [nextAt]);

  return seconds;
}

/**
 * Navegação do histórico de análises: voltar/avançar, posição no carrossel
 * e retorno ao fluxo ao vivo. A mesma barra aparece no brief e nas previsões,
 * então qualquer texto da página tem como voltar uma análise.
 */
export function AnalysisNav({ history, compact = false }) {
  const {
    total = 0,
    index = 0,
    follow = true,
    nextAt = 0,
    goPrev,
    goNext,
    goTo,
    goLive,
    pause
  } = history || {};
  const seconds = useReanalysisCountdown(nextAt);
  const hasHistory = total > 1;

  return (
    <div
      className={`analysis-nav ${compact ? "is-compact" : ""}`}
      aria-label="Histórico de análises em tempo real"
    >
      <div className="analysis-nav-controls">
        <button
          type="button"
          className="analysis-nav-btn"
          onClick={goPrev}
          disabled={!hasHistory || index >= total - 1}
          title="Voltar para a análise anterior"
        >
          <ChevronLeft size={13} aria-hidden="true" />
          <span>Anterior</span>
        </button>
        <button
          type="button"
          className="analysis-nav-btn"
          onClick={goNext}
          disabled={!hasHistory || index === 0}
          title="Avançar para uma análise mais recente"
        >
          <span>Próxima</span>
          <ChevronRight size={13} aria-hidden="true" />
        </button>
      </div>

      <div className="analysis-nav-position">
        <span className="analysis-nav-counter">{total > 0 ? `${index + 1}/${total}` : "--"}</span>
        <div className="analysis-nav-dots" role="tablist" aria-label="Análises no carrossel">
          {Array.from({ length: total }).map((_, dotIndex) => (
            <button
              key={dotIndex}
              type="button"
              role="tab"
              aria-selected={dotIndex === index}
              aria-label={`Análise ${total - dotIndex} de ${total}`}
              className={`analysis-nav-dot ${dotIndex === index ? "is-active" : ""}`}
              onClick={() => goTo?.(dotIndex)}
            />
          ))}
        </div>
      </div>

      <button
        type="button"
        className={`analysis-nav-live ${follow ? "is-live" : ""}`}
        onClick={follow ? pause : goLive}
        title={
          follow
            ? "Pausar a geração automática e manter esta análise"
            : "Voltar para a análise mais recente e retomar o ao vivo"
        }
      >
        {follow ? <Radio size={12} aria-hidden="true" /> : <Pause size={12} aria-hidden="true" />}
        <span>{follow ? `ao vivo · ${seconds}s` : `pausado · ${index} atrás`}</span>
      </button>
    </div>
  );
}

export default AnalysisNav;
