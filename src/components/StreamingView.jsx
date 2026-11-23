import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  CalendarDays,
  Clock,
  ExternalLink,
  FileText,
  Layers,
  Play,
  Search,
  ShieldCheck,
  Upload,
  Video
} from "lucide-react";
import { POST_TYPES } from "../lib/streaming.js";
import { fetchStreamingFeed, fetchStreamingPost } from "../lib/streamingClient.js";

const TYPE_FILTERS = [
  { id: "all", label: "Tudo", Icon: Layers },
  { id: "video_link", label: "Vídeos", Icon: Video },
  { id: "video_upload", label: "Uploads", Icon: Upload },
  { id: "text", label: "Textos & Aulas", Icon: FileText }
];

const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  year: "numeric"
});

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : dateFormatter.format(date);
}

function typeMeta(type) {
  return POST_TYPES[type] || POST_TYPES.text;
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
  const meta = typeMeta(post.type);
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
              {formatDate(post.publishedAt)}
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
                {post.readingMinutes} min de leitura
              </span>
            ) : (
              <span>
                <TypeIcon type={post.type} size={12} />
                {meta.label}
              </span>
            )}
            <span className="streaming-open-label">Abrir →</span>
          </div>
        </div>
      </button>
    </motion.article>
  );
}

function VideoPlayer({ post }) {
  if (post.type === "video_upload" && post.mediaUrl) {
    return (
      <div className="streaming-player">
        <video controls preload="metadata" playsInline poster={post.coverUrl || undefined}>
          <source src={post.mediaUrl} />
          Seu navegador não suporta a reprodução deste vídeo.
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
    <a className="streaming-external" href={post.videoUrl || post.mediaUrl} target="_blank" rel="noopener noreferrer">
      <ExternalLink size={16} aria-hidden="true" />
      Assistir no site de origem
    </a>
  );
}

function PostDetail({ slug, onBack }) {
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
          setError("Este conteúdo não está disponível publicamente.");
          setPost(null);
        } else {
          setPost(data);
        }
      })
      .catch((err) => {
        if (!active || err.name === "AbortError") return;
        setError(err.message || "Não foi possível carregar este conteúdo.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [slug]);

  return (
    <div className="streaming-detail">
      <button type="button" className="streaming-back" onClick={onBack}>
        <ArrowLeft size={15} aria-hidden="true" />
        Voltar para News
      </button>

      {isLoading && <div className="streaming-detail-skeleton" aria-hidden="true" />}

      {!isLoading && error && (
        <div className="streaming-empty">
          <p>{error}</p>
        </div>
      )}

      {!isLoading && post && (
        <article className={post.type === "text" ? "streaming-article" : "streaming-detail-card"}>
          <header className="streaming-detail-head">
            <div className="streaming-card-meta">
              <span className="streaming-type-badge inline">
                <TypeIcon type={post.type} />
                {typeMeta(post.type).label}
              </span>
              {post.category && <span className="streaming-cat">{post.category.name}</span>}
              <span className="streaming-date">
                <CalendarDays size={12} aria-hidden="true" />
                {formatDate(post.publishedAt)}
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
              // O HTML é sanitizado no backend (src/lib/streaming.js: sanitizeContentHtml).
              dangerouslySetInnerHTML={{ __html: post.contentHtml }}
            />
          )}

          {post.type !== "text" && post.videoUrl && post.provider !== "upload" && (
            <div className="streaming-detail-actions">
              <a href={post.videoUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={14} aria-hidden="true" />
                Abrir no {post.provider || "site de origem"}
              </a>
            </div>
          )}

          {post.type !== "text" && post.description && (
            <p className="streaming-detail-note">{post.description}</p>
          )}

          <p className="streaming-detail-foot">
            Publicado em {formatDate(post.publishedAt)} · News
          </p>
        </article>
      )}
    </div>
  );
}

export function StreamingView({ account }) {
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
      { type: type === "all" ? undefined : type, category: category || undefined, q: query || undefined },
      controller.signal
    )
      .then((data) => {
        if (!active) return;
        setPosts(data.posts);
        if (data.categories.length) setCategories(data.categories);
      })
      .catch((err) => {
        if (!active || err.name === "AbortError") return;
        setError(err.message || "Não foi possível carregar a biblioteca.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [type, category, query, selectedSlug]);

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
          <span className="streaming-kicker">NEWS // BOLETINS E BIBLIOTECA</span>
          <h1>Notícias, análises e materiais em um só lugar</h1>
          <p>
            Boletins, vídeos, aulas e textos que publico ou seleciono — curadoria própria sobre
            tecnologia, dados, geopolítica e engenharia, aberta para todos os visitantes.
          </p>
          <div className="streaming-hero-stats" aria-hidden={isLoading}>
            <span>
              <strong>{posts.length}</strong> publicações
            </span>
            <span>
              <strong>{stats.videos}</strong> vídeos
            </span>
            <span>
              <strong>{stats.texts}</strong> textos
            </span>
            <span>
              <strong>{categories.length}</strong> categorias
            </span>
          </div>
        </header>

        <section className="streaming-toolbar" aria-label="Filtros da biblioteca">
          <div className="streaming-type-filters" role="group" aria-label="Filtrar por formato">
            {TYPE_FILTERS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                className={`streaming-chip${type === id ? " active" : ""}`}
                aria-pressed={type === id}
                onClick={() => setType(id)}
              >
                <Icon size={13} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>

          <label className="streaming-search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por título ou descrição"
              aria-label="Buscar conteúdos"
            />
          </label>
        </section>

        {categories.length > 0 && (
          <div className="streaming-cat-filters" role="group" aria-label="Filtrar por categoria">
            <button
              type="button"
              className={`streaming-cat-chip${category === "" ? " active" : ""}`}
              aria-pressed={category === ""}
              onClick={() => setCategory("")}
            >
              Todas as categorias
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
            <h2>Biblioteca indisponível agora</h2>
            <p>{error}</p>
            <p className="streaming-empty-hint">
              Se você acabou de configurar o projeto, confirme se DATABASE_URL (Neon) está definida.
            </p>
          </div>
        )}

        {!isLoading && !error && posts.length === 0 && (
          <div className="streaming-empty">
            <h2>Nenhuma publicação encontrada</h2>
            <p>
              {query || category || type !== "all"
                ? "Tente outro filtro ou limpe a busca."
                : "Assim que um conteúdo for publicado no painel administrativo, ele aparece aqui."}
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
          <span>News · boletins e biblioteca de conteúdos</span>
          {account?.isAdmin && (
            <a className="streaming-admin-link" href="admin-chat.html">
              <ShieldCheck size={12} aria-hidden="true" />
              Painel administrativo
            </a>
          )}
        </footer>
      </div>
    </main>
  );
}

export default StreamingView;
