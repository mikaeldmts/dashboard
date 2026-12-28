import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import "../streaming.view.css";
import {
  ArrowLeft,
  CalendarDays,
  Clock,
  ExternalLink,
  FileText,
  Layers,
  Play,
  Search,
  Upload,
  Video
} from "lucide-react";
import { POST_TYPES, sanitizeContentHtml } from "../lib/streaming.js";
import { useI18n } from "../lib/i18n.jsx";
import { fetchStreamingFeed, fetchStreamingPost } from "../lib/streamingClient.js";

const TYPE_FILTERS = [
  { id: "all", labelKey: "stream.filter.all", Icon: Layers },
  { id: "video_link", labelKey: "stream.filter.videos", Icon: Video },
  { id: "video_upload", labelKey: "stream.filter.uploads", Icon: Upload },
  { id: "text", labelKey: "stream.filter.texts", Icon: FileText }
];

function formatDate(value, lang = "pt") {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(lang === "en" ? "en-US" : "pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(date);
}

function typeMeta(type, t) {
  const id = POST_TYPES[type] ? type : "text";
  return {
    id,
    short: t(`stream.type.${id}.short`),
    label: t(`stream.type.${id}.label`)
  };
}

function TypeIcon({ type, size = 13 }) {
  if (type === "text") return <FileText size={size} aria-hidden="true" />;
  if (type === "video_upload") return <Upload size={size} aria-hidden="true" />;
  return <Video size={size} aria-hidden="true" />;
}

function syncUrl({ post }) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  url.searchParams.set("view", "streaming");
  if (post) url.searchParams.set("post", post);
  else url.searchParams.delete("post");
  window.history.pushState({ view: "streaming", post: post || null }, "", url);
}

function PostCover({ post, compact = false }) {
  const [failed, setFailed] = useState(false);

  if (post.coverUrl && !failed) {
    return (
      <img
        src={post.coverUrl}
        alt=""
        loading="lazy"
        className="streaming-cover-img"
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <div className={`streaming-cover-fallback${compact ? " compact" : ""}`} aria-hidden="true">
      <TypeIcon type={post.type} size={compact ? 20 : 26} />
    </div>
  );
}

function FeedCard({ post, index, onOpen }) {
  const { t, lang } = useI18n();
  const meta = typeMeta(post.type, t);
  return (
    <motion.article
      className="streaming-card"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: Math.min(index * 0.04, 0.24) }}
    >
      <button type="button" className="streaming-card-btn" onClick={() => onOpen(post.slug)}>
        <div className="streaming-card-media">
          <PostCover post={post} />
          <span className="streaming-type-badge">
            <TypeIcon type={post.type} />
            {meta.short}
          </span>
          {post.type !== "text" && (
            <span className="streaming-play-badge" aria-hidden="true">
              <Play size={18} fill="currentColor" />
            </span>
          )}
        </div>
        <div className="streaming-card-body">
          <div className="streaming-card-meta">
            {post.category && <span className="streaming-cat">{post.category.name}</span>}
            <span className="streaming-date">
              <CalendarDays size={12} aria-hidden="true" />
              {formatDate(post.publishedAt, lang)}
            </span>
          </div>
          <h3>{post.title}</h3>
          {(post.excerpt || post.description) && (
            <p className="streaming-card-text">{post.excerpt || post.description}</p>
          )}
          <div className="streaming-card-foot">
            {post.readingMinutes ? (
              <span>
                <Clock size={12} aria-hidden="true" />
                {t("stream.readingTime", { min: post.readingMinutes })}
              </span>
            ) : (
              <span>
                <TypeIcon type={post.type} size={12} />
                {meta.label}
              </span>
            )}
            <span className="streaming-open-label">{t("stream.open")}</span>
          </div>
        </div>
      </button>
    </motion.article>
  );
}

function VideoPlayer({ post }) {
  const { t } = useI18n();
  if (post.type === "video_upload" && post.mediaUrl) {
    return (
      <div className="streaming-player">
        <video controls preload="metadata" playsInline poster={post.coverUrl || undefined}>
          <source src={post.mediaUrl} />
          {t("stream.videoUnsupported")}
        </video>
      </div>
    );
  }

  if (post.embedUrl) {
    return (
      <div className="streaming-player">
        <iframe
          src={post.embedUrl}
          title={post.title}
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    );
  }

  return (
    <a className="streaming-external" href={post.videoUrl || post.mediaUrl} target="_blank" rel="noreferrer">
      <ExternalLink size={16} aria-hidden="true" />
      {t("stream.watchExternal")}
    </a>
  );
}

function PostDetail({ slug, onBack }) {
  const { t, lang } = useI18n();
  const [post, setPost] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setIsLoading(true);
    setError("");

    fetchStreamingPost(slug, controller.signal)
      .then((data) => {
        if (!active) return;
        if (!data) {
          setError(t("stream.notAvailable"));
          setPost(null);
        } else {
          setPost(data);
        }
      })
      .catch((err) => {
        if (!active || err.name === "AbortError") return;
        setError(err.message || "stream.loadItemError");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [slug, t]);

  // Repete a busca quando o idioma muda, para atualizar mensagens de erro.
  const errorText = error && error.startsWith("stream.") ? t(error) : error;

  // Segunda camada de sanitização no cliente (o backend já sanitiza):
  // remove scripts, eventos e URLs perigosas antes de injetar o HTML.
  const safeContentHtml = useMemo(
    () => sanitizeContentHtml(post?.contentHtml || ""),
    [post?.contentHtml]
  );

  return (
    <div className="streaming-detail">
      <button type="button" className="streaming-back" onClick={onBack}>
        <ArrowLeft size={15} aria-hidden="true" />
        {t("stream.back")}
      </button>

      {isLoading && <div className="streaming-detail-skeleton" aria-hidden="true" />}

      {!isLoading && error && (
        <div className="streaming-empty">
          <p>{errorText}</p>
        </div>
      )}

      {!isLoading && post && (
        <article className={post.type === "text" ? "streaming-article" : "streaming-detail-card"}>
          <header className="streaming-detail-head">
            <div className="streaming-card-meta">
              <span className="streaming-type-badge inline">
                <TypeIcon type={post.type} />
                {typeMeta(post.type, t).label}
              </span>
              {post.category && <span className="streaming-cat">{post.category.name}</span>}
              <span className="streaming-date">
                <CalendarDays size={12} aria-hidden="true" />
                {formatDate(post.publishedAt, lang)}
              </span>
              {post.readingMinutes ? (
                <span className="streaming-date">
                  <Clock size={12} aria-hidden="true" />
                  {post.readingMinutes} min
                </span>
              ) : null}
            </div>

            <h1>{post.title}</h1>
            {post.subtitle && <p className="streaming-subtitle">{post.subtitle}</p>}
            {post.description && <p className="streaming-detail-description">{post.description}</p>}
          </header>

          {post.type !== "text" && <VideoPlayer post={post} />}

          {post.type === "text" && post.coverUrl && (
            <figure className="streaming-article-cover">
              <img src={post.coverUrl} alt="" loading="lazy" />
            </figure>
          )}

          {post.type === "text" && (
            <div
              className="streaming-prose"
              // Sanitizado no backend e de novo aqui (sanitizeContentHtml).
              dangerouslySetInnerHTML={{ __html: safeContentHtml }}
            />
          )}

          {post.type !== "text" && post.videoUrl && post.provider !== "upload" && (
            <div className="streaming-detail-actions">
              <a href={post.videoUrl} target="_blank" rel="noreferrer">
                <ExternalLink size={14} aria-hidden="true" />
                {t("stream.openOn", { provider: post.provider || t("stream.originSite") })}
              </a>
            </div>
          )}

          {post.type !== "text" && post.description && (
            <p className="streaming-detail-note">{post.description}</p>
          )}

          <p className="streaming-detail-foot">
            {t("stream.published", { date: formatDate(post.publishedAt, lang) })}
          </p>
        </article>
      )}
    </div>
  );
}

export function StreamingView() {
  const { t, lang } = useI18n();
  const [type, setType] = useState("all");
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [posts, setPosts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedSlug, setSelectedSlug] = useState(() => {
    if (typeof window === "undefined") return null;
    return new URLSearchParams(window.location.search).get("post");
  });

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onPopState = () => {
      setSelectedSlug(new URLSearchParams(window.location.search).get("post"));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 320);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (selectedSlug) return undefined;
    const controller = new AbortController();
    let active = true;

    setIsLoading(true);
    setError("");

    fetchStreamingFeed(
      {
        type: type === "all" ? undefined : type,
        category: category || undefined,
        q: query || undefined,
        lang
      },
      controller.signal
    )
      .then((data) => {
        if (!active) return;
        setPosts(data.posts);
        if (data.categories.length) setCategories(data.categories);
      })
      .catch((err) => {
        if (!active || err.name === "AbortError") return;
        setError(err.message || "");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [type, category, query, selectedSlug, t]);

  function openPost(slug) {
    syncUrl({ post: slug });
    setSelectedSlug(slug);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function closePost() {
    syncUrl({});
    setSelectedSlug(null);
  }

  const stats = useMemo(() => {
    const videos = posts.filter((post) => post.type !== "text").length;
    const texts = posts.filter((post) => post.type === "text").length;
    return { videos, texts };
  }, [posts]);

  if (selectedSlug) {
    return (
      <main className="streaming-view">
        <div className="streaming-shell">
          <PostDetail slug={selectedSlug} onBack={closePost} />
        </div>
      </main>
    );
  }

  return (
    <main className="streaming-view">
      <div className="streaming-shell">
        <header className="streaming-hero">
          <span className="streaming-kicker">{t("stream.kicker")}</span>
          <h1>{t("stream.heroTitle")}</h1>
          <p>{t("stream.heroLead")}</p>
          <div className="streaming-hero-stats" aria-hidden={isLoading}>
            <span>
              <strong>{posts.length}</strong> {t("stream.statPosts")}
            </span>
            <span>
              <strong>{stats.videos}</strong> {t("stream.statVideos")}
            </span>
            <span>
              <strong>{stats.texts}</strong> {t("stream.statTexts")}
            </span>
            <span>
              <strong>{categories.length}</strong> {t("stream.statCategories")}
            </span>
          </div>
        </header>

        <section className="streaming-toolbar" aria-label={t("stream.toolbarAria")}>
          <div className="streaming-type-filters" role="group" aria-label={t("stream.formatAria")}>
            {TYPE_FILTERS.map(({ id, labelKey, Icon }) => (
              <button
                key={id}
                type="button"
                className={`streaming-chip${type === id ? " active" : ""}`}
                aria-pressed={type === id}
                onClick={() => setType(id)}
              >
                <Icon size={13} aria-hidden="true" />
                {t(labelKey)}
              </button>
            ))}
          </div>

          <label className="streaming-search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("stream.searchPlaceholder")}
              aria-label={t("stream.searchAria")}
            />
          </label>
        </section>

        {categories.length > 0 && (
          <div className="streaming-cat-filters" role="group" aria-label={t("stream.categoryAria")}>
            <button
              type="button"
              className={`streaming-cat-chip${category === "" ? " active" : ""}`}
              aria-pressed={category === ""}
              onClick={() => setCategory("")}
            >
              {t("stream.allCategories")}
            </button>
            {categories.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`streaming-cat-chip${category === item.slug ? " active" : ""}`}
                aria-pressed={category === item.slug}
                onClick={() => setCategory(item.slug)}
              >
                {item.name}
                <span>{item.count}</span>
              </button>
            ))}
          </div>
        )}

        {isLoading && (
          <div className="streaming-grid" aria-busy="true">
            {Array.from({ length: 6 }).map((_, index) => (
              <div className="streaming-card-skeleton" key={index} aria-hidden="true" />
            ))}
          </div>
        )}

        {!isLoading && error && (
          <div className="streaming-empty">
            <h2>{t("stream.unavailableTitle")}</h2>
            <p>{error || t("stream.loadLibraryError")}</p>
            <p className="streaming-empty-hint">{t("stream.unavailableHint")}</p>
          </div>
        )}

        {!isLoading && !error && posts.length === 0 && (
          <div className="streaming-empty">
            <h2>{t("stream.emptyTitle")}</h2>
            <p>
              {query || category || type !== "all"
                ? t("stream.emptyFilter")
                : t("stream.emptyNone")}
            </p>
          </div>
        )}

        {!isLoading && !error && posts.length > 0 && (
          <div className="streaming-grid">
            {posts.map((post, index) => (
              <FeedCard key={post.id} post={post} index={index} onOpen={openPost} />
            ))}
          </div>
        )}

        <footer className="streaming-foot">
          <span>{t("stream.foot")}</span>
          <a href="login.html">{t("stream.admin")}</a>
        </footer>
      </div>
    </main>
  );
}

export default StreamingView;
