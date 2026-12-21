// Cliente do board público "My Streaming" (API em /api/streaming).

async function getJson(url, lang = "pt") {
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(
      (lang === "pt" && data?.error) ||
        (lang === "en"
          ? `Failed to load content (${response.status})`
          : `Falha ao carregar conteúdos (${response.status})`)
    );
    error.code = data?.code;
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function fetchStreamingFeed({ type, category, q, limit, lang = "pt" } = {}, signal) {
  const params = new URLSearchParams({ resource: "posts" });
  if (type) params.set("type", type);
  if (category) params.set("category", category);
  if (q) params.set("q", q);
  if (limit) params.set("limit", String(limit));

  const response = await fetch(`/api/streaming?${params.toString()}`, {
    headers: { Accept: "application/json" },
    signal
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(
      (lang === "pt" && data?.error) ||
        (lang === "en"
          ? "Could not load the library."
          : "Não foi possível carregar a biblioteca.")
    );
    error.code = data?.code;
    throw error;
  }
  return {
    posts: Array.isArray(data.posts) ? data.posts : [],
    categories: Array.isArray(data.categories) ? data.categories : []
  };
}

export async function fetchStreamingPost(slug, signal) {
  const data = await getJson(`/api/streaming?resource=post&slug=${encodeURIComponent(slug)}`);
  return data.post || null;
}

export async function fetchFeaturedVideo(signal) {
  const response = await fetch("/api/streaming?resource=featured", {
    headers: { Accept: "application/json" },
    signal
  });
  if (!response.ok) return null;
  const data = await response.json().catch(() => ({}));
  return data?.post || null;
}
