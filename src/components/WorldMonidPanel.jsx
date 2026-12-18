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

const SECTION_ICON = {
  social: MessageSquare,
  openweb: Search,
  marketplace: ShoppingCart,
  b2b: Building2,
  weather: CloudSun,
  markets: TrendingUp,
  blockchain: Coins
};

function formatRelativeTime(isoDate) {
  if (!isoDate) return "Agora";
  const diffMs = Date.now() - new Date(isoDate).getTime();
  if (Number.isNaN(diffMs) || diffMs < 60_000) return "Agora";
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `há ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `há ${hours}h`;
  const days = Math.floor(hours / 24);
  return `há ${days}d`;
}

function formatCount(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "";
  if (Math.abs(num) >= 1e9) return `${(num / 1e9).toFixed(1)}B`;
  if (Math.abs(num) >= 1e6) return `${(num / 1e6).toFixed(1)}M`;
  if (Math.abs(num) >= 1e3) return `${(num / 1e3).toFixed(1)}K`;
  return String(Math.round(num));
}

function formatMoney(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "N/D";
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
  const metrics = item.metrics || {};
  return (
    <ItemWrap url={item.url} className="monid-item">
      <div className="monid-item-meta">
        <span className="monid-platform">{item.platform}</span>
        <span className="monid-item-author">{item.author}</span>
        <span className="monid-item-time">{formatRelativeTime(item.publishedAt)}</span>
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
  return (
    <ItemWrap url={item.url} className="monid-item">
      <div className="monid-item-meta">
        <span className="monid-platform">{item.source || "Web"}</span>
        <span className="monid-item-time">{formatRelativeTime(item.publishedAt)}</span>
        <ExternalMark url={item.url} />
      </div>
      <strong className="monid-item-title">{item.title}</strong>
      {item.snippet && <p className="monid-item-text">{item.snippet}</p>}
    </ItemWrap>
  );
}

function ProductRow({ item }) {
  return (
    <ItemWrap url={item.url} className="monid-item">
      <div className="monid-item-meta">
        <span className="monid-platform">{item.source || "Marketplace"}</span>
        {item.rating != null && <span>★ {item.rating}</span>}
        {item.reviews != null && <span>{formatCount(item.reviews)} avaliações</span>}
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
  const facts = [];
  if (item.employees != null) facts.push(`${formatCount(item.employees)} func.`);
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
  return (
    <div className="monid-weather">
      <div className="monid-weather-main">
        <span className="monid-weather-temp">
          {item.temperature != null ? `${item.temperature}${item.unit || "°"}` : "--"}
        </span>
        <div>
          <strong>{item.location}</strong>
          <small>{item.condition || "Condições atuais"}</small>
        </div>
      </div>
      <div className="monid-weather-meta">
        {item.feelsLike != null && <span>Sensação {item.feelsLike}°</span>}
        {item.humidity != null && <span>Umidade {item.humidity}%</span>}
        {item.wind != null && <span>Vento {item.wind}</span>}
      </div>
    </div>
  );
}

function QuoteRow({ item }) {
  const change = Number(item.changePercent);
  const hasChange = Number.isFinite(change);
  return (
    <div className="monid-quote-row">
      <div className="monid-quote-name">
        <strong>{item.name || item.symbol}</strong>
        {item.symbol && item.symbol !== item.name && <small>{item.symbol}</small>}
      </div>
      <div className="monid-quote-values">
        <strong>{formatMoney(item.value)}</strong>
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

export function WorldMonidPanel({ monid, scopeLabel = "Pulso Global" }) {
  if (!monid?.enabled) return null;

  const sections = (monid.sections || []).filter((section) => section.items?.length);
  const stats = monid.stats || {};
  const totalSignals = stats.totalSignals ?? sections.reduce((sum, s) => sum + s.items.length, 0);
  const providerCount = stats.providers?.length || 0;

  if (!sections.length) {
    return (
      <section className="monid-section" aria-label="Radar estendido via Monid API">
        <div className="monid-head">
          <div>
            <span className="world-card-kicker">MULTIFONTE · MONID API</span>
            <h2>Radar Estendido · {scopeLabel}</h2>
          </div>
          <div className="monid-head-stats">
            <span>Sincronizando conectores Monid...</span>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="monid-section" aria-label="Radar estendido via Monid API">
      <div className="monid-head">
        <div>
          <span className="world-card-kicker">MULTIFONTE · MONID API</span>
          <h2>Radar Estendido · {scopeLabel}</h2>
        </div>
        <div className="monid-head-stats">
          <span>
            <strong>{totalSignals}</strong> dados
          </span>
          <span>
            <strong>{sections.length}</strong> seções
          </span>
          {providerCount > 0 && (
            <span>
              <strong>{providerCount}</strong> conectores
            </span>
          )}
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
                <h3>{section.title}</h3>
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
