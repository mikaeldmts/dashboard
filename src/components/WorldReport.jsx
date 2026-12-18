import { createPortal } from "react-dom";
import { DOMAIN_LABEL } from "../lib/worldAnalysis.js";

function formatStamp(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

/**
 * Versão para impressão das análises em memória.
 *
 * Renderiza fora do app (portal no body) e só aparece no modo de impressão:
 * o botão "Salvar análises" abre a caixa nativa, onde o visitante escolhe
 * "Salvar como PDF". Nenhuma dependência extra é necessária.
 */
export function WorldReport({ cards = [], scopeLabel = "Pulso Global", generatedAt, stats }) {
  if (typeof document === "undefined" || !cards.length) return null;

  const newest = cards[0];
  const quakes = stats?.quakes24h ?? 0;
  const naturalEvents = stats?.activeNaturalEvents ?? 0;

  return createPortal(
    <div className="world-report-portal">
      <article className="world-report">
        <header className="wr-head">
          <div className="wr-brand">
            <span className="wr-logo">World Analysis</span>
            <span className="wr-sub">Observatório planetário · relatório de sinais</span>
          </div>
          <div className="wr-head-meta">
            <span>{formatStamp(generatedAt)}</span>
            <span>
              {cards.length} {cards.length === 1 ? "análise" : "análises"} · ciclo de 40s
            </span>
          </div>
        </header>

        <section className="wr-title-block">
          <span className="wr-kicker">Escopo ativo</span>
          <h1>{scopeLabel}</h1>
          <p>
            Síntese consolidada de geopolítica, mercados, tecnologia, clima, sensores sísmicos e
            previsões assistidas por IA.
          </p>
        </section>

        <section className="wr-stats" aria-label="Indicadores do recorte">
          <div className="wr-stat">
            <span>Índice de intensidade</span>
            <strong>{newest.tension}/100</strong>
            <small>{newest.statusLabel || "Leitura consolidada"}</small>
          </div>
          <div className="wr-stat">
            <span>Sinais verificados</span>
            <strong>{newest.articleCount}</strong>
            <small>{newest.sourceCount} fontes ativas</small>
          </div>
          <div className="wr-stat">
            <span>Confiança de fusão</span>
            <strong>{newest.confidence}%</strong>
            <small>Ciclo mais recente</small>
          </div>
          <div className="wr-stat">
            <span>Sensores 24h</span>
            <strong>{quakes} sismos</strong>
            <small>{naturalEvents} fenômenos NASA</small>
          </div>
        </section>

        <section className="wr-cards">
          {cards.map((card, cardIndex) => {
            const paragraphs = String(card.brief || "")
              .split(/\n{2,}/)
              .map((part) => part.trim())
              .filter(Boolean);

            return (
              <article
                key={card.id}
                className={`wr-card ${cardIndex === 0 ? "is-latest" : ""}`}
              >
                <div className="wr-card-head">
                  <span className="wr-card-id">
                    Análise {String(card.version).padStart(2, "0")}
                  </span>
                  <span className="wr-card-angle">{card.angle}</span>
                  <span className="wr-card-stamp">{card.stamp}</span>
                  {cardIndex === 0 && <span className="wr-card-badge">mais recente</span>}
                </div>

                <div className="wr-brief">
                  {paragraphs.map((paragraph, paragraphIndex) => (
                    <p key={paragraphIndex}>{paragraph}</p>
                  ))}
                </div>

                {card.highlights?.length > 0 && (
                  <div className="wr-highlights">
                    {card.highlights.slice(0, 3).map((highlight, highlightIndex) => (
                      <div key={`${highlight.title}-${highlightIndex}`} className="wr-highlight">
                        <span>{DOMAIN_LABEL[highlight.domain] || "Sinal"}</span>
                        <strong>{highlight.title}</strong>
                        {highlight.detail && <p>{highlight.detail}</p>}
                      </div>
                    ))}
                  </div>
                )}

                {card.predictions?.length > 0 && (
                  <div className="wr-predictions">
                    <span className="wr-predictions-title">Cenários prováveis</span>
                    {card.predictions.slice(0, 3).map((prediction, predictionIndex) => (
                      <div
                        key={`${prediction.title}-${predictionIndex}`}
                        className="wr-prediction"
                      >
                        <div className="wr-prediction-top">
                          <strong>{prediction.title}</strong>
                          <span>{prediction.probability}%</span>
                        </div>
                        <div className="wr-prediction-track">
                          <i style={{ width: `${Math.max(4, Math.min(100, Number(prediction.probability) || 0))}%` }} />
                        </div>
                        <small>
                          {prediction.horizon} · impacto {prediction.impact}
                          {prediction.trigger ? ` · gatilho: ${prediction.trigger}` : ""}
                        </small>
                      </div>
                    ))}
                  </div>
                )}

                <div className="wr-card-foot">
                  <span>Confiança {card.confidence}%</span>
                  <span>{card.articleCount} sinais</span>
                  <span>{card.sourceCount} fontes</span>
                  {card.monidSignals ? <span>{card.monidSignals} sinais Monid</span> : null}
                  <span>{card.aiModel ? `Modelo ${card.aiModel}` : "Análise preditiva"}</span>
                </div>
              </article>
            );
          })}
        </section>

        <footer className="wr-foot">
          <span>World Analysis · observatório em tempo real</span>
          <span>Gerado em {formatStamp(generatedAt)}</span>
        </footer>
      </article>
    </div>,
    document.body
  );
}

export default WorldReport;
