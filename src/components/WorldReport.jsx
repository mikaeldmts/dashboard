import { createPortal } from "react-dom";
import { DOMAIN_LABEL, getDomainLabel } from "../lib/worldAnalysis.js";
import { useI18n } from "../lib/i18n.jsx";

function formatStamp(iso, lang = "pt") {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(lang === "en" ? "en-US" : "pt-BR", {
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
export function WorldReport({ cards = [], scopeLabel, generatedAt, stats }) {
  const { t, lang } = useI18n();
  if (typeof document === "undefined" || !cards.length) return null;
  const resolvedScope = scopeLabel || t("world.scope.global");

  const newest = cards[0];
  const quakes = stats?.quakes24h ?? 0;
  const naturalEvents = stats?.activeNaturalEvents ?? 0;

  return createPortal(
    <div className="world-report-portal">
      <article className="world-report">
        <header className="wr-head">
          <div className="wr-brand">
            <span className="wr-logo">World Analysis</span>
            <span className="wr-sub">{t("report.subtitle")}</span>
          </div>
          <div className="wr-head-meta">
            <span>{formatStamp(generatedAt, lang)}</span>
            <span>
              {cards.length} {cards.length === 1 ? t("report.countOne") : t("report.countMany")} ·{" "}
              {t("report.cycle")}
            </span>
          </div>
        </header>

        <section className="wr-title-block">
          <span className="wr-kicker">{t("report.scopeKicker")}</span>
          <h1>{resolvedScope}</h1>
          <p>{t("report.description")}</p>
        </section>

        <section className="wr-stats" aria-label={t("report.statsAria")}>
          <div className="wr-stat">
            <span>{t("report.intensity")}</span>
            <strong>{newest.tension}/100</strong>
            <small>{newest.statusLabel || t("report.defaultStatus")}</small>
          </div>
          <div className="wr-stat">
            <span>{t("report.signals")}</span>
            <strong>{newest.articleCount}</strong>
            <small>{t("report.activeSources", { count: newest.sourceCount })}</small>
          </div>
          <div className="wr-stat">
            <span>{t("report.confidence")}</span>
            <strong>{newest.confidence}%</strong>
            <small>{t("report.latestCycle")}</small>
          </div>
          <div className="wr-stat">
            <span>{t("report.sensors")}</span>
            <strong>{t("report.quakes", { count: quakes })}</strong>
            <small>{t("report.nasaEvents", { count: naturalEvents })}</small>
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
                    {t("report.cardId", { n: String(card.version).padStart(2, "0") })}
                  </span>
                  <span className="wr-card-angle">{card.angle}</span>
                  <span className="wr-card-stamp">{card.stamp}</span>
                  {cardIndex === 0 && <span className="wr-card-badge">{t("report.latestBadge")}</span>}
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
                        <span>
                          {lang === "en"
                            ? getDomainLabel(highlight.domain, "en") || t("report.signal")
                            : DOMAIN_LABEL[highlight.domain] || t("report.signal")}
                        </span>
                        <strong>{highlight.title}</strong>
                        {highlight.detail && <p>{highlight.detail}</p>}
                      </div>
                    ))}
                  </div>
                )}

                {card.predictions?.length > 0 && (
                  <div className="wr-predictions">
                    <span className="wr-predictions-title">{t("report.scenarios")}</span>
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
                          {prediction.horizon} ·{" "}
                          {t("report.impact", {
                            impact: t(`impact.${prediction.impact}`)
                          })}
                          {prediction.trigger
                            ? ` · ${t("report.trigger", { trigger: prediction.trigger })}`
                            : ""}
                        </small>
                      </div>
                    ))}
                  </div>
                )}

                <div className="wr-card-foot">
                  <span>{t("report.confidenceValue", { value: card.confidence })}</span>
                  <span>{t("report.cardSignals", { count: card.articleCount })}</span>
                  <span>{t("report.cardSources", { count: card.sourceCount })}</span>
                  {card.monidSignals ? (
                    <span>{t("report.monidSignals", { count: card.monidSignals })}</span>
                  ) : null}
                  <span>
                    {card.aiModel ? t("report.model", { model: card.aiModel }) : t("report.predictive")}
                  </span>
                </div>
              </article>
            );
          })}
        </section>

        <footer className="wr-foot">
          <span>{t("report.footer")}</span>
          <span>{t("report.generatedAt", { date: formatStamp(generatedAt, lang) })}</span>
        </footer>
      </article>
    </div>,
    document.body
  );
}

export default WorldReport;
