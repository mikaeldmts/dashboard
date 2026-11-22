// Painel admin — My Streaming.
// Autenticação: Firebase (mesmo login do painel). Dados: Neon PostgreSQL via /api/admin-streaming.
import { checkAuth, doLogout } from "./auth.js";
import { AdminApi } from "./chat.js";
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  IMAGE_MIME_TYPES,
  POST_TYPES,
  UPLOAD_LIMITS,
  VIDEO_MIME_TYPES,
  normalizeVideoUrl,
  sanitizeContentHtml,
  slugify,
  stripHtml
} from "../../src/lib/streaming.js";

let adminUser = null;
let api = null;
let posts = [];
let categories = [];
let editingPost = null;
let uploadedVideo = null;
let isSaving = false;

const els = {};

function cacheElements() {
  const ids = [
    "user-email",
    "logout-btn",
    "new-post-btn",
    "stat-total",
    "stat-published",
    "stat-drafts",
    "stat-categories",
    "filter-status",
    "filter-type",
    "filter-search",
    "refresh-posts",
    "posts-list",
    "panel-posts",
    "panel-categories",
    "category-form",
    "category-name",
    "category-description",
    "category-order",
    "category-cancel",
    "category-status",
    "categories-list",
    "editor-modal",
    "editor-kicker",
    "editor-title",
    "editor-preview",
    "editor-close",
    "post-form",
    "post-title",
    "post-subtitle",
    "post-category",
    "post-status",
    "post-description",
    "post-video-url",
    "video-link-hint",
    "post-video-file",
    "video-progress-wrap",
    "video-progress-bar",
    "video-progress-text",
    "video-upload-status",
    "video-current",
    "video-current-player",
    "video-current-name",
    "video-remove",
    "post-content",
    "post-cover-url",
    "post-cover-file",
    "cover-from-video",
    "cover-upload-status",
    "cover-preview",
    "cover-preview-img",
    "post-form-status",
    "post-delete",
    "post-save-draft",
    "post-save",
    "post-publish",
    "post-unpublish",
    "preview-modal",
    "preview-close",
    "preview-body",
    "preview-hint"
  ];
  for (const id of ids) {
    els[id] = document.getElementById(id);
  }
}

const editor = () => els["post-content"];

function currentType() {
  const checked = document.querySelector('input[name="post-type"]:checked');
  return checked?.value || "video_link";
}

function setStatus(message, variant = "") {
  const el = els["post-form-status"];
  if (!el) return;
  el.textContent = message;
  el.className = `stream-form-status${variant ? ` ${variant}` : ""}`;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}

/* ============ LOAD ============ */
async function loadAll() {
  try {
    const data = await api.request("/api/admin-streaming?resource=posts");
    posts = Array.isArray(data.posts) ? data.posts : [];
    categories = Array.isArray(data.categories) ? data.categories : [];
    renderPosts();
    renderCategoryOptions();
    renderStats();
    if (!els["panel-categories"].hidden) renderCategories();
  } catch (error) {
    els["posts-list"].innerHTML = `<div class="stream-empty stream-error">${escapeHtml(
      error.message || "Falha ao carregar publicações."
    )}</div>`;
  }
}

function renderStats() {
  els["stat-total"].textContent = String(posts.length);
  els["stat-published"].textContent = String(posts.filter((p) => p.status === "published").length);
  els["stat-drafts"].textContent = String(posts.filter((p) => p.status === "draft").length);
  els["stat-categories"].textContent = String(categories.length);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function filteredPosts() {
  const status = els["filter-status"].value;
  const type = els["filter-type"].value;
  const term = els["filter-search"].value.trim().toLowerCase();

  return posts.filter((post) => {
    if (status && post.status !== status) return false;
    if (type && post.type !== type) return false;
    if (term && !`${post.title} ${post.description}`.toLowerCase().includes(term)) return false;
    return true;
  });
}

function renderPosts() {
  const list = els["posts-list"];
  const visible = filteredPosts();

  if (!visible.length) {
    list.innerHTML =
      '<div class="stream-empty">Nenhuma publicação encontrada. Use “Nova publicação” para criar a primeira.</div>';
    return;
  }

  list.innerHTML = visible
    .map((post) => {
      const meta = POST_TYPES[post.type] || POST_TYPES.text;
      const statusLabel = post.status === "published" ? "Publicado" : "Rascunho";
      const cover = post.coverUrl
        ? `<img src="${escapeHtml(post.coverUrl)}" alt="" loading="lazy" />`
        : `<span class="stream-post-cover-fallback">${escapeHtml(meta.short)}</span>`;

      return `
        <article class="stream-post" data-id="${escapeHtml(post.id)}">
          <div class="stream-post-cover">${cover}</div>
          <div class="stream-post-body">
            <div class="stream-post-tags">
              <span class="stream-tag">${escapeHtml(meta.label)}</span>
              <span class="stream-tag status-${post.status}">${statusLabel}</span>
              ${post.categoryName ? `<span class="stream-tag muted">${escapeHtml(post.categoryName)}</span>` : ""}
            </div>
            <h3>${escapeHtml(post.title)}</h3>
            <p>${escapeHtml(post.description || post.subtitle || "Sem descrição.")}</p>
            <div class="stream-post-meta">
              <span>Atualizado em ${formatDate(post.updatedAt)}</span>
              ${post.status === "published" && post.publishedAt ? `<span>·</span><span>Publicado em ${formatDate(post.publishedAt)}</span>` : ""}
            </div>
          </div>
          <div class="stream-post-actions">
            <button type="button" class="btn-ghost" data-action="edit">Editar</button>
            <button type="button" class="btn-ghost" data-action="toggle">
              ${post.status === "published" ? "Despublicar" : "Publicar"}
            </button>
            <button type="button" class="btn-ghost stream-danger" data-action="delete">Excluir</button>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderCategoryOptions(selectedId = null) {
  const select = els["post-category"];
  const active = selectedId ?? select.value;
  select.innerHTML =
    '<option value="">Sem categoria</option>' +
    categories
      .map((cat) => `<option value="${escapeHtml(cat.id)}">${escapeHtml(cat.name)}</option>`)
      .join("");
  if (active && categories.some((cat) => cat.id === active)) {
    select.value = active;
  }
}

function renderCategories() {
  const list = els["categories-list"];

  if (!categories.length) {
    list.innerHTML = '<div class="stream-empty">Nenhuma categoria criada ainda.</div>';
    return;
  }

  list.innerHTML = categories
    .map(
      (cat) => `
      <article class="stream-cat-item" data-id="${escapeHtml(cat.id)}">
        <div>
          <strong>${escapeHtml(cat.name)}</strong>
          <span class="stream-cat-slug">/my-streaming · ${escapeHtml(cat.slug)}</span>
          ${cat.description ? `<p>${escapeHtml(cat.description)}</p>` : ""}
        </div>
        <div class="stream-cat-actions">
          <span class="stream-tag muted">${Number(cat.count ?? 0)} publicações</span>
          <button type="button" class="btn-ghost" data-action="edit-cat">Editar</button>
          <button type="button" class="btn-ghost stream-danger" data-action="delete-cat">Excluir</button>
        </div>
      </article>
    `
    )
    .join("");
}

/* ============ EDITOR ============ */
function syncSourcePanels() {
  const type = currentType();
  document.querySelectorAll(".stream-source").forEach((panel) => {
    panel.hidden = panel.dataset.source !== type;
  });
}

function showCoverPreview(url) {
  if (url) {
    els["cover-preview-img"].src = url;
    els["cover-preview"].hidden = false;
  } else {
    els["cover-preview-img"].removeAttribute("src");
    els["cover-preview"].hidden = true;
  }
}

function showUploadedVideo(video) {
  uploadedVideo = video;
  if (!video?.url) {
    els["video-current"].hidden = true;
    els["video-current-player"].removeAttribute("src");
    return;
  }
  els["video-current"].hidden = false;
  els["video-current-player"].src = video.url;
  els["video-current-name"].textContent = video.pathname || "Arquivo enviado";
}

function resetForm() {
  els["post-form"].reset();
  document.querySelector('input[name="post-type"][value="video_link"]').checked = true;
  editor().innerHTML = "";
  els["post-cover-url"].value = "";
  els["post-video-url"].value = "";
  els["post-status"].value = "draft";
  els["video-upload-status"].textContent = "";
  els["cover-upload-status"].textContent = "";
  els["video-progress-wrap"].hidden = true;
  els["video-progress-bar"].style.width = "0%";
  setStatus("");
  showCoverPreview("");
  showUploadedVideo(null);
  renderCategoryOptions("");
  syncSourcePanels();
}

function openEditor(post = null) {
  editingPost = post;
  resetForm();

  els["editor-kicker"].textContent = post ? "Editar publicação" : "Nova publicação";
  els["editor-title"].textContent = post ? post.title : "Criar conteúdo";
  els["post-delete"].hidden = !post;
  els["post-unpublish"].hidden = !post || post.status !== "published";
  els["post-save"].textContent = post ? "Salvar alterações" : "Salvar";

  if (post) {
    els["post-title"].value = post.title || "";
    els["post-subtitle"].value = post.subtitle || "";
    els["post-description"].value = post.description || "";
    els["post-status"].value = post.status === "published" ? "published" : "draft";
    els["post-cover-url"].value = post.coverUrl || "";
    els["post-video-url"].value = post.videoUrl || "";
    renderCategoryOptions(post.categoryId || "");
    const radio = document.querySelector(`input[name="post-type"][value="${post.type}"]`);
    if (radio) radio.checked = true;
    if (post.type === "text") editor().innerHTML = post.contentHtml || "";
    if (post.type === "video_upload" && post.mediaUrl) {
      showUploadedVideo({
        url: post.mediaUrl,
        pathname: post.mediaPathname,
        bytes: post.mediaBytes
      });
    }
    showCoverPreview(post.coverUrl || "");
  }

  syncSourcePanels();
  els["editor-modal"].classList.add("active");
  document.body.classList.add("stream-modal-open");
  els["post-title"].focus({ preventScroll: true });
}

function closeEditor() {
  els["editor-modal"].classList.remove("active");
  if (!els["preview-modal"].classList.contains("active")) {
    document.body.classList.remove("stream-modal-open");
  }
  editingPost = null;
  setStatus("");
}

function collectForm() {
  const type = currentType();
  return {
    title: els["post-title"].value.trim(),
    subtitle: els["post-subtitle"].value.trim(),
    type,
    categoryId: els["post-category"].value || null,
    status: els["post-status"].value,
    description: els["post-description"].value.trim(),
    coverUrl: els["post-cover-url"].value.trim() || null,
    videoUrl: type === "video_link" ? els["post-video-url"].value.trim() : null,
    mediaUrl: type === "video_upload" ? uploadedVideo?.url || null : null,
    mediaPathname: type === "video_upload" ? uploadedVideo?.pathname || null : null,
    mediaBytes: type === "video_upload" ? uploadedVideo?.bytes || null : null,
    contentHtml: type === "text" ? sanitizeContentHtml(editor().innerHTML) : ""
  };
}

function validatePayload(payload) {
  if (!payload.title) return "Informe o título da publicação.";
  if (payload.type === "video_link" && !payload.videoUrl) return "Informe a URL do vídeo.";
  if (payload.type === "video_upload" && !payload.mediaUrl) return "Envie o arquivo de vídeo.";
  if (payload.type === "text" && !stripHtml(payload.contentHtml)) return "Escreva o conteúdo do texto.";
  return "";
}

async function savePost({ statusOverride } = {}) {
  if (isSaving) return;
  const payload = collectForm();
  if (statusOverride) {
    payload.status = statusOverride;
    els["post-status"].value = statusOverride;
  }

  const validation = validatePayload(payload);
  if (validation) {
    setStatus(validation, "error");
    return;
  }

  isSaving = true;
  const saveBtn = els["post-save"];
  const previousLabel = saveBtn.textContent;
  saveBtn.disabled = true;
  saveBtn.textContent = "Salvando...";
  setStatus("");

  try {
    if (editingPost) {
      await api.request("/api/admin-streaming?resource=posts", {
        method: "PATCH",
        body: { id: editingPost.id, ...payload }
      });
    } else {
      await api.request("/api/admin-streaming?resource=posts", {
        method: "POST",
        body: payload
      });
    }

    setStatus(payload.status === "published" ? "Publicação salva e publicada." : "Rascunho salvo.", "success");
    closeEditor();
    await loadAll();
  } catch (error) {
    setStatus(error.message || "Não foi possível salvar a publicação.", "error");
  } finally {
    isSaving = false;
    saveBtn.disabled = false;
    saveBtn.textContent = previousLabel;
  }
}

async function deletePost(post) {
  if (!confirm(`Excluir definitivamente “${post.title}”?`)) return;
  try {
    await api.request(`/api/admin-streaming?resource=posts&id=${encodeURIComponent(post.id)}`, {
      method: "DELETE"
    });
    closeEditor();
    await loadAll();
  } catch (error) {
    setStatus(error.message || "Não foi possível excluir.", "error");
  }
}

async function toggleStatus(post) {
  try {
    await api.request("/api/admin-streaming?resource=posts", {
      method: "PATCH",
      body: { id: post.id, status: post.status === "published" ? "draft" : "published" }
    });
    await loadAll();
  } catch (error) {
    alert(error.message || "Não foi possível alterar o status.");
  }
}

/* ============ UPLOADS ============ */
function sanitizeFileName(name) {
  return slugify(String(name || "arquivo").replace(/\.[^.]+$/, ""), "arquivo").slice(0, 60);
}

// O Blob store é privado: a URL do blob não abre no navegador. Guardamos o
// caminho e servimos pela rota /api/media, que busca o arquivo no servidor.
function mediaUrlFromPathname(pathname) {
  return `/api/media?path=${encodeURIComponent(pathname)}`;
}

async function uploadToBlob(file, kind, onProgress) {
  if (!ALLOWED_UPLOAD_MIME_TYPES.includes(file.type)) {
    throw new Error("Formato de arquivo não suportado.");
  }
  const limit = kind === "video" ? UPLOAD_LIMITS.video : kind === "image" ? UPLOAD_LIMITS.image : UPLOAD_LIMITS.document;
  if (file.size > limit) {
    throw new Error(`Arquivo muito grande. Limite: ${Math.round(limit / (1024 * 1024))} MB.`);
  }

  const token = await adminUser.getIdToken();
  // Mantém a extensão: o Vercel Blob infere o content-type do pathname
  // (importante no upload multipart de vídeos grandes).
  const extension = (String(file.name || "").match(/\.[a-z0-9]{1,5}$/i) || [""])[0].toLowerCase();
  const pathname = `streaming/${kind === "video" ? "videos" : "images"}/${Date.now()}-${sanitizeFileName(
    file.name
  )}${extension}`;

  const { upload } = await import("@vercel/blob/client");

  return upload(pathname, file, {
    access: "private",
    contentType: file.type,
    handleUploadUrl: "/api/admin-streaming?resource=upload",
    headers: { Authorization: `Bearer ${token}` },
    multipart: file.size > 90 * 1024 * 1024,
    onUploadProgress: (event) => {
      if (typeof onProgress === "function") onProgress(event.percentage || 0);
    }
  });
}

async function handleVideoFile(file) {
  if (!file) return;
  if (VIDEO_MIME_TYPES.includes(file.type) === false) {
    els["video-upload-status"].textContent = "Formato inválido. Use MP4, WebM, OGG ou MOV.";
    els["video-upload-status"].className = "stream-hint stream-error";
    return;
  }

  els["video-progress-wrap"].hidden = false;
  els["video-upload-status"].textContent = "Enviando vídeo...";
  els["video-upload-status"].className = "stream-hint";
  els["video-progress-bar"].style.width = "0%";
  els["video-progress-text"].textContent = "0%";

  try {
    const blob = await uploadToBlob(file, "video", (percentage) => {
      const value = Math.round(percentage);
      els["video-progress-bar"].style.width = `${value}%`;
      els["video-progress-text"].textContent = `${value}%`;
    });

    showUploadedVideo({
      url: mediaUrlFromPathname(blob.pathname),
      pathname: blob.pathname,
      bytes: file.size
    });

    els["video-upload-status"].textContent = "Vídeo enviado com sucesso.";
    els["video-upload-status"].className = "stream-hint stream-success";
    if (!els["post-cover-url"].value && currentType() === "video_upload") {
      // Uploads não geram thumbnail automática: o vídeo usa o próprio poster.
    }
  } catch (error) {
    els["video-upload-status"].textContent =
      error.message || "Falha no upload. Verifique o armazenamento configurado.";
    els["video-upload-status"].className = "stream-hint stream-error";
  } finally {
    window.setTimeout(() => {
      els["video-progress-wrap"].hidden = true;
    }, 1200);
  }
}

async function handleCoverFile(file) {
  if (!file) return;
  if (!IMAGE_MIME_TYPES.includes(file.type)) {
    els["cover-upload-status"].textContent = "Formato de imagem inválido.";
    els["cover-upload-status"].className = "stream-hint stream-error";
    return;
  }

  els["cover-upload-status"].textContent = "Enviando imagem...";
  els["cover-upload-status"].className = "stream-hint";

  try {
    const blob = await uploadToBlob(file, "image");
    const coverUrl = mediaUrlFromPathname(blob.pathname);
    els["post-cover-url"].value = coverUrl;
    showCoverPreview(coverUrl);
    els["cover-upload-status"].textContent = "Imagem enviada.";
    els["cover-upload-status"].className = "stream-hint stream-success";
  } catch (error) {
    els["cover-upload-status"].textContent = error.message || "Falha no upload da imagem.";
    els["cover-upload-status"].className = "stream-hint stream-error";
  }
}

/* ============ PREVIEW ============ */
function buildPreviewHtml(payload) {
  const escape = escapeHtml;
  const cover = payload.coverUrl
    ? `<figure class="stream-preview-cover"><img src="${escape(payload.coverUrl)}" alt="" /></figure>`
    : "";

  if (payload.type === "text") {
    return `
      <h1>${escape(payload.title || "Título da publicação")}</h1>
      ${payload.subtitle ? `<p class="stream-preview-subtitle">${escape(payload.subtitle)}</p>` : ""}
      ${payload.description ? `<p class="stream-preview-description">${escape(payload.description)}</p>` : ""}
      ${cover}
      <div class="streaming-prose">${payload.contentHtml || "<p>Conteúdo vazio.</p>"}</div>
    `;
  }

  let player = "";
  if (payload.type === "video_upload" && payload.mediaUrl) {
    player = `<video src="${escape(payload.mediaUrl)}" controls playsinline></video>`;
  } else if (payload.videoUrl) {
    const parsed = normalizeVideoUrl(payload.videoUrl);
    if (parsed.ok && parsed.kind === "embed" && parsed.embedUrl) {
      player = `<iframe src="${escape(parsed.embedUrl)}" title="Prévia do vídeo" allowfullscreen></iframe>`;
    } else if (parsed.ok && parsed.kind === "file") {
      player = `<video src="${escape(parsed.embedUrl)}" controls playsinline></video>`;
    } else {
      player = `<p class="stream-preview-note">Link externo: <a href="${escape(
        parsed.watchUrl || payload.videoUrl
      )}" target="_blank" rel="noopener">abrir vídeo</a></p>`;
    }
  } else {
    player = '<p class="stream-preview-note">Nenhum vídeo configurado.</p>';
  }

  return `
    <h1>${escape(payload.title || "Título da publicação")}</h1>
    ${payload.subtitle ? `<p class="stream-preview-subtitle">${escape(payload.subtitle)}</p>` : ""}
    <div class="stream-preview-player">${player}</div>
    ${payload.description ? `<p class="stream-preview-description">${escape(payload.description)}</p>` : ""}
  `;
}

function openPreview() {
  const payload = collectForm();
  els["preview-body"].innerHTML = buildPreviewHtml(payload);
  els["preview-hint"].textContent =
    payload.status === "published"
      ? "Prévia do conteúdo que já está no ar."
      : "A prévia não publica o conteúdo — ele continua como rascunho.";
  els["preview-modal"].classList.add("active");
  document.body.classList.add("stream-modal-open");
}

function closePreview() {
  els["preview-modal"].classList.remove("active");
  if (!els["editor-modal"].classList.contains("active")) {
    document.body.classList.remove("stream-modal-open");
  }
}

/* ============ CATEGORIES ============ */
let editingCategoryId = null;

function resetCategoryForm() {
  editingCategoryId = null;
  els["category-form"].reset();
  els["category-order"].value = "0";
  els["category-cancel"].hidden = true;
  els["category-status"].textContent = "";
  els["category-form"].querySelector("button[type='submit']").textContent = "Criar categoria";
}

async function submitCategory(event) {
  event.preventDefault();
  const name = els["category-name"].value.trim();
  if (!name) return;

  const payload = {
    name,
    description: els["category-description"].value.trim(),
    order: Number(els["category-order"].value) || 0
  };
  if (editingCategoryId) payload.id = editingCategoryId;

  try {
    await api.request("/api/admin-streaming?resource=categories", {
      method: editingCategoryId ? "PATCH" : "POST",
      body: payload
    });
    els["category-status"].textContent = editingCategoryId ? "Categoria atualizada." : "Categoria criada.";
    els["category-status"].className = "stream-hint stream-success";
    resetCategoryForm();
    await loadAll();
    renderCategories();
  } catch (error) {
    els["category-status"].textContent = error.message || "Não foi possível salvar a categoria.";
    els["category-status"].className = "stream-hint stream-error";
  }
}

function editCategory(id) {
  const category = categories.find((item) => item.id === id);
  if (!category) return;
  editingCategoryId = id;
  els["category-name"].value = category.name;
  els["category-description"].value = category.description || "";
  els["category-order"].value = String(category.order ?? 0);
  els["category-cancel"].hidden = false;
  els["category-form"].querySelector("button[type='submit']").textContent = "Salvar alterações";
}

async function deleteCategory(id) {
  const category = categories.find((item) => item.id === id);
  if (!category) return;
  if (!confirm(`Excluir a categoria “${category.name}”? As publicações continuam existindo, mas sem categoria.`)) {
    return;
  }
  try {
    await api.request("/api/admin-streaming?resource=categories", {
      method: "DELETE",
      body: { id }
    });
    await loadAll();
    renderCategories();
  } catch (error) {
    alert(error.message || "Não foi possível excluir a categoria.");
  }
}

/* ============ INIT ============ */
function wireEvents() {
  const NEW_POST_BTN_LABEL = els["new-post-btn"];
  NEW_POST_BTN_LABEL.addEventListener("click", () => openEditor(null));
  els["editor-close"].addEventListener("click", () => closeEditor());
  els["editor-preview"].addEventListener("click", () => openPreview());
  els["post-save"].addEventListener("click", (event) => {
    event.preventDefault();
    savePost({});
  });
  els["post-save-draft"].addEventListener("click", () => savePost({ statusOverride: "draft" }));
  els["post-publish"].addEventListener("click", () => savePost({ statusOverride: "published" }));
  els["post-unpublish"].addEventListener("click", () => savePost({ statusOverride: "draft" }));
  els["post-form"].addEventListener("submit", (event) => {
    event.preventDefault();
    savePost({});
  });
  els["post-delete"].addEventListener("click", () => {
    if (editingPost) deletePost(editingPost);
  });

  document.querySelectorAll('input[name="post-type"]').forEach((input) => {
    input.addEventListener("change", syncSourcePanels);
  });

  els["post-video-url"].addEventListener("input", () => {
    const value = els["post-video-url"].value.trim();
    if (!value) {
      els["video-link-hint"].textContent =
        "YouTube, Vimeo, Dailymotion e arquivos .mp4/.webm são incorporados automaticamente.";
      els["video-link-hint"].className = "stream-hint";
      return;
    }
    const parsed = normalizeVideoUrl(value);
    if (!parsed.ok) {
      els["video-link-hint"].textContent = parsed.error;
      els["video-link-hint"].className = "stream-hint stream-error";
      return;
    }
    els["video-link-hint"].textContent =
      parsed.kind === "embed"
        ? `Link reconhecido (${parsed.provider}) — o vídeo será incorporado.`
        : parsed.kind === "file"
          ? "Arquivo de vídeo direto — reprodução nativa na página."
          : "Plataforma não reconhecida: será exibido como link externo.";
    els["video-link-hint"].className = "stream-hint stream-success";

    if (parsed.thumbnailUrl && !els["post-cover-url"].value) {
      els["post-cover-url"].value = parsed.thumbnailUrl;
      showCoverPreview(parsed.thumbnailUrl);
    }
  });

  els["cover-from-video"].addEventListener("click", () => {
    const parsed = normalizeVideoUrl(els["post-video-url"].value.trim());
    if (parsed.ok && parsed.thumbnailUrl) {
      els["post-cover-url"].value = parsed.thumbnailUrl;
      showCoverPreview(parsed.thumbnailUrl);
    } else {
      els["cover-upload-status"].textContent =
        "Este link não expõe thumbnail automática. Envie uma imagem.";
      els["cover-upload-status"].className = "stream-hint stream-error";
    }
  });

  els["post-cover-url"].addEventListener("input", () => {
    showCoverPreview(els["post-cover-url"].value.trim());
  });

  els["post-video-file"].addEventListener("change", (event) => {
    handleVideoFile(event.target.files?.[0]);
  });
  els["post-cover-file"].addEventListener("change", (event) => {
    handleCoverFile(event.target.files?.[0]);
  });
  els["video-remove"].addEventListener("click", () => {
    showUploadedVideo(null);
    els["post-video-file"].value = "";
    els["video-upload-status"].textContent = "";
  });

  document.querySelectorAll(".stream-editor-toolbar button").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      const command = button.dataset.command;
      const value = button.dataset.value;
      const area = editor();
      if (!area) return;
      area.focus();

      if (command === "createLink") {
        const url = window.prompt("URL do link:", "https://");
        if (!url || url === "https://") return;
        document.execCommand("createLink", false, url);
        return;
      }
      if (command === "insertImage") {
        const url = window.prompt("URL da imagem:", "https://");
        if (!url || url === "https://") return;
        document.execCommand("insertImage", false, url);
        return;
      }
      if (command === "formatBlock") {
        document.execCommand("formatBlock", false, value || "p");
        return;
      }
      document.execCommand(command, false, null);
    });
  });

  els["editor-modal"].addEventListener("click", (event) => {
    if (event.target === els["editor-modal"]) closeEditor();
  });
  els["preview-close"].addEventListener("click", () => closePreview());
  els["preview-modal"].addEventListener("click", (event) => {
    if (event.target === els["preview-modal"]) closePreview();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (els["preview-modal"].classList.contains("active")) closePreview();
    else if (els["editor-modal"].classList.contains("active")) closeEditor();
  });

  document.querySelectorAll(".stream-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".stream-tab").forEach((item) => {
        const isActive = item === tab;
        item.classList.toggle("active", isActive);
        item.setAttribute("aria-selected", String(isActive));
      });
      const target = tab.dataset.tab;
      els["panel-posts"].hidden = target !== "posts";
      els["panel-categories"].hidden = target !== "categories";
      if (target === "categories") renderCategories();
    });
  });

  els["category-form"].addEventListener("submit", submitCategory);
  els["category-cancel"].addEventListener("click", () => resetCategoryForm());

  els["categories-list"].addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const id = button.closest("[data-id]")?.dataset.id;
    if (!id) return;
    if (button.dataset.action === "edit-cat") editCategory(id);
    if (button.dataset.action === "delete-cat") deleteCategory(id);
  });

  els["posts-list"].addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const id = button.closest("[data-id]")?.dataset.id;
    const post = posts.find((item) => item.id === id);
    if (!post) return;

    if (button.dataset.action === "edit") openEditor(post);
    if (button.dataset.action === "toggle") toggleStatus(post);
    if (button.dataset.action === "delete") {
      if (confirm(`Excluir definitivamente “${post.title}”?`)) {
        api
          .request(`/api/admin-streaming?resource=posts&id=${encodeURIComponent(post.id)}`, {
            method: "DELETE"
          })
          .then(loadAll)
          .catch((error) => alert(error.message || "Não foi possível excluir."));
      }
    }
  });

  for (const id of ["filter-status", "filter-type"]) {
    els[id].addEventListener("change", renderPosts);
  }
  els["filter-search"].addEventListener("input", renderPosts);
  els["refresh-posts"].addEventListener("click", loadAll);

  els["logout-btn"].addEventListener("click", async () => {
    if (!confirm("Sair do painel administrativo?")) return;
    try {
      await doLogout();
    } catch (error) {
      console.error("Erro ao fazer logout:", error);
    }
  });
}

window.addEventListener("load", async () => {
  cacheElements();
  wireEvents();
  syncSourcePanels();
  document.execCommand?.("defaultParagraphSeparator", false, "p");

  try {
    adminUser = await checkAuth();
    els["user-email"].textContent = adminUser.email || "administrador";
  } catch (error) {
    console.error("Erro na autenticação:", error);
    return;
  }

  api = new AdminApi(async () => adminUser.getIdToken());
  await loadAll();
});
