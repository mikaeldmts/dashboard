import {
  Building2,
  CloudSun,
  Coins,
  ExternalLink,
  MessageSquare,
  Search,
  ShoppingCart,
  TrendingUp
} from "lucide-react";
import { useI18n } from "../lib/i18n.jsx";

const SECTION_ICON = {
  social: MessageSquare,
  openweb: Search,
  marketplace: ShoppingCart,
  b2b: Building2,
  weather: CloudSun,
  markets: TrendingUp,
  blockchain: Coins
};

function formatRelativeTime(isoDate, t) {
  if (!isoDate) return t("world.relative.now");
  const diffMs = Date.now() - new Date(isoDate).getTime();
  if (Number.isNaN(diffMs) || diffMs < 60_000) return t("world.relative.now");
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return t("world.relative.min", { mins });
  const hours = Math.floor(mins / 60);
  if (hours < 24) return t("world.relative.hour", { hours });
  const days = Math.floor(hours / 24);
  return t("world.relative.day", { days });
}

function formatCount(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "";
  if (Math.abs(num) >= 1e9) return `${(num / 1e9).toFixed(1)}B`;
  if (Math.abs(num) >= 1e6) return `${(num / 1e6).toFixed(1)}M`;
  if (Math.abs(num) >= 1e3) return `${(num / 1e3).toFixed(1)}K`;
  return String(Math.round(num));
}

function formatMoney(value, nd = "N/D") {
  const num = Number(value);
  if (!Number.isFinite(num)) return nd;
  if (Math.abs(num) >= 1e12) return `$${(num / 1e12).toFixed(2)}T`;
  if (Math.abs(num) >= 1e9) return `$${(num / 1e9).toFixed(2)}B`;
  if (Math.abs(num) >= 1e6) return `$${(num / 1e6).toFixed(2)}M`;
  if (Math.abs(num) >= 1) {
    return `$${num.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  }
  return `$${num.toLocaleString("en-US", { maximumFractionDigits: 6 })}`;
}

function ItemWrap({ url, className, children }) {
  if (url) {
    return (
      <a
        className={className}
        href={url}
        target="_blank"
        rel="noopener noreferrer"
      >
        {children}
      </a>
    );
  }
  return <div className={className}>{children}</div>;
}

function ExternalMark({ url }) {
  if (!url) return null;
  return <ExternalLink size={11} className="monid-item-ext" aria-hidden="true" />;
}

function SocialRow({ item }) {
  const { t } = useI18n();
  const metrics = item.metrics || {};
  return (
    <ItemWrap url={item.url} className="monid-item">
      <div className="monid-item-meta">
        <span className="monid-platform">{item.platform}</span>
        <span className="monid-item-author">{item.author}</span>
        <span className="monid-item-time">{formatRelativeTime(item.publishedAt, t)}</span>
        <ExternalMark url={item.url} />
      </div>
      <strong className="monid-item-title">{item.title}</strong>
      {item.text && item.text !== item.title && (
        <p className="monid-item-text">{item.text}</p>
      )}
      {(metrics.likes != null || metrics.comments != null || metrics.views != null) && (
        <div className="monid-metrics">
          {metrics.likes != null && <span>♥ {formatCount(metrics.likes)}</span>}
          {metrics.comments != null && <span>💬 {formatCount(metrics.comments)}</span>}
          {metrics.views != null && <span>▶ {formatCount(metrics.views)}</span>}
        </div>
      )}
    </ItemWrap>
  );
}

function WebRow({ item }) {
  const { t } = useI18n();
  return (
    <ItemWrap url={item.url} className="monid-item">
      <div className="monid-item-meta">
        <span className="monid-platform">{item.source || "Web"}</span>
        <span className="monid-item-time">{formatRelativeTime(item.publishedAt, t)}</span>
        <ExternalMark url={item.url} />
      </div>
      <strong className="monid-item-title">{item.title}</strong>
      {item.snippet && <p className="monid-item-text">{item.snippet}</p>}
    </ItemWrap>
  );
}

function ProductRow({ item }) {
  const { t } = useI18n();
  return (
    <ItemWrap url={item.url} className="monid-item">
      <div className="monid-item-meta">
        <span className="monid-platform">{item.source || "Marketplace"}</span>
        {item.rating != null && <span>★ {item.rating}</span>}
        {item.reviews != null && <span>{t("monid.reviews", { count: formatCount(item.reviews) })}</span>}
        <span className="monid-item-time">
          <ExternalMark url={item.url} />
        </span>
      </div>
      <strong className="monid-item-title">{item.title}</strong>
      {item.price && <span className="monid-product-price">{item.price}</span>}
    </ItemWrap>
  );
}

function CompanyRow({ item }) {
  const { t } = useI18n();
  const facts = [];
  if (item.employees != null) facts.push(t("monid.employees", { count: formatCount(item.employees) }));
  if (item.location) facts.push(item.location);
  return (
    <ItemWrap url={item.linkedin || item.website} className="monid-item">
      <div className="monid-item-meta">
        <span className="monid-platform">B2B</span>
        {item.industry && <span>{item.industry}</span>}
        <span className="monid-item-time">
          <ExternalMark url={item.linkedin || item.website} />
        </span>
      </div>
      <strong className="monid-item-title">{item.name}</strong>
      {facts.length > 0 && <div className="monid-item-facts">{facts.join(" · ")}</div>}
      {item.description && <p className="monid-item-text">{item.description}</p>}
    </ItemWrap>
  );
}

function WeatherItem({ item }) {
  const { t } = useI18n();
  return (
    <div className="monid-weather">
      <div className="monid-weather-main">
        <span className="monid-weather-temp">
          {item.temperature != null ? `${item.temperature}${item.unit || "°"}` : "--"}
        </span>
        <div>
          <strong>{item.location}</strong>
          <small>{item.condition || t("monid.conditions")}</small>
        </div>
      </div>
      <div className="monid-weather-meta">
        {item.feelsLike != null && <span>{t("monid.feels", { temp: item.feelsLike })}</span>}
        {item.humidity != null && (
          <span>{t("monid.humidity", { value: item.humidity })}</span>
        )}
        {item.wind != null && <span>{t("monid.wind", { value: item.wind })}</span>}
      </div>
    </div>
  );
}

function QuoteRow({ item }) {
  const { t } = useI18n();
  const change = Number(item.changePercent);
  const hasChange = Number.isFinite(change);
  return (
    <div className="monid-quote-row">
      <div className="monid-quote-name">
        <strong>{item.name || item.symbol}</strong>
        {item.symbol && item.symbol !== item.name && <small>{item.symbol}</small>}
      </div>
      <div className="monid-quote-values">
        <strong>{formatMoney(item.value, t("monid.nd"))}</strong>
        {hasChange && (
          <span className={`monid-change ${change >= 0 ? "up" : "down"}`}>
            {change > 0 ? "+" : ""}
            {change.toFixed(2)}%
          </span>
        )}
      </div>
    </div>
  );
}

function SectionBody({ section }) {
  if (section.id === "weather") {
    return section.items.map((item, idx) => <WeatherItem key={idx} item={item} />);
  }
  if (section.id === "markets" || section.id === "blockchain") {
    return (
      <div className="monid-quotes">
        {section.items.map((item, idx) => (
          <QuoteRow key={`${item.name}-${idx}`} item={item} />
        ))}
      </div>
    );
  }
  return (
    <div className="monid-list">
      {section.items.map((item, idx) => {
        if (section.id === "social") return <SocialRow key={`${item.url}-${idx}`} item={item} />;
        if (section.id === "marketplace") return <ProductRow key={`${item.url}-${idx}`} item={item} />;
        if (section.id === "b2b") return <CompanyRow key={`${item.name}-${idx}`} item={item} />;
        return <WebRow key={`${item.url}-${idx}`} item={item} />;
      })}
    </div>
  );
}

export function WorldMonidPanel({ monid, scopeLabel }) {
  const { t, lang } = useI18n();
  if (!monid?.enabled) return null;
  const resolvedScope = scopeLabel || t("world.scope.global");
  const sectionTitle = (section) =>
    lang === "en" && section.id ? t(`monid.section.${section.id}`) || section.title : section.title;

  const sections = (monid.sections || []).filter((section) => section.items?.length);
  const stats = monid.stats || {};
  const totalSignals = stats.totalSignals ?? sections.reduce((sum, s) => sum + s.items.length, 0);
  const providerCount = stats.providers?.length || 0;

  if (!sections.length) {
    return (
      <section className="monid-section" aria-label={t("monid.aria")}>
        <div className="monid-head">
          <div>
            <span className="world-card-kicker">{t("monid.kicker")}</span>
            <h2>{t("monid.title", { scope: resolvedScope })}</h2>
          </div>
          <div className="monid-head-stats">
            <span>{t("monid.syncing")}</span>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="monid-section" aria-label={t("monid.aria")}>
      <div className="monid-head">
        <div>
          <span className="world-card-kicker">{t("monid.kicker")}</span>
          <h2>{t("monid.title", { scope: resolvedScope })}</h2>
        </div>
        <div className="monid-head-stats">
          <span>{t("monid.items", { count: totalSignals })}</span>
          <span>{t("monid.sections", { count: sections.length })}</span>
          {providerCount > 0 && <span>{t("monid.providers", { count: providerCount })}</span>}
        </div>
      </div>

      <div className="monid-grid">
        {sections.map((section) => {
          const Icon = SECTION_ICON[section.id] || Search;
          return (
            <article
              key={section.id}
              className={`monid-card monid-card-${section.id}`}
            >
              <header className="monid-card-head">
                <span className="monid-card-icon">
                  <Icon size={15} aria-hidden="true" />
                </span>
                <h3>{lang === "en" ? sectionTitle(section) : section.title}</h3>
                <span className="monid-card-count">{section.items.length}</span>
              </header>
              <SectionBody section={section} />
            </article>
          );
        })}
      </div>
    </section>
  );
}

export default WorldMonidPanel;
