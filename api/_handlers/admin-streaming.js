import { handleUpload } from "@vercel/blob/client";
import { requireAdmin } from "../_lib/auth.js";
import { dbQuery, newId, toIso } from "../_lib/db.js";
import {
  cleanText,
  getSearchParams,
  methodNotAllowed,
  noStore,
  readJsonBody,
  sendError,
  sendJson
} from "../_lib/http.js";
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  IMAGE_MIME_TYPES,
  normalizePostType,
  normalizeVideoUrl,
  sanitizeContentHtml,
  slugify,
  stripHtml,
  UPLOAD_LIMITS
} from "../../src/lib/streaming.js";

const POST_COLUMNS =
  "id, slug, titulo, subtitulo, tipo, categoria_id, descricao, capa_url, video_url, embed_url, provider, media_url, media_pathname, media_bytes, conteudo_html, status, publicado_em, criado_em, atualizado_em";

function mapPost(row) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.titulo,
    subtitle: row.subtitulo || "",
    type: row.tipo,
    categoryId: row.categoria_id || null,
    categoryName: row.categoria_nome || null,
    description: row.descricao || "",
    coverUrl: row.capa_url || null,
    videoUrl: row.video_url || null,
    embedUrl: row.embed_url || null,
    provider: row.provider || null,
    mediaUrl: row.media_url || null,
    mediaPathname: row.media_pathname || null,
    mediaBytes: row.media_bytes ? Number(row.media_bytes) : null,
    contentHtml: row.conteudo_html || "",
    status: row.status,
    publishedAt: toIso(row.publicado_em),
    createdAt: toIso(row.criado_em),
    updatedAt: toIso(row.atualizado_em)
  };
}

function mapCategory(row) {
  return {
    id: row.id,
    slug: row.slug,
    name: row.nome,
    description: row.descricao || "",
    order: row.ordem,
    count: row.total === undefined ? undefined : Number(row.total)
  };
}

async function uniqueSlug(desired, ignoreId = null) {
  const base = slugify(desired) || "conteudo";
  let candidate = base;
  for (let attempt = 1; attempt <= 40; attempt += 1) {
    const rows = await dbQuery(
      `SELECT 1 FROM streaming_posts WHERE slug = $1 AND ($2::uuid IS NULL OR id <> $2::uuid) LIMIT 1`,
      [candidate, ignoreId]
    );
    if (!rows.length) return candidate;
    candidate = `${base}-${attempt + 1}`;
  }
  return `${base}-${Date.now().toString(36)}`;
}

async function uniqueCategorySlug(desired, ignoreId = null) {
  const base = slugify(desired) || "categoria";
  let candidate = base;
  for (let attempt = 1; attempt <= 40; attempt += 1) {
    const rows = await dbQuery(
      `SELECT 1 FROM streaming_categories WHERE slug = $1 AND ($2::uuid IS NULL OR id <> $2::uuid) LIMIT 1`,
      [candidate, ignoreId]
    );
    if (!rows.length) return candidate;
    candidate = `${base}-${attempt + 1}`;
  }
  return `${base}-${Date.now().toString(36)}`;
}

function parseStatus(value) {
  return value === "published" ? "published" : "draft";
}

/** Mescla o payload do painel em um registro coerente, validando por tipo. */
function buildPostRow(input, current = null) {
  const merged = {
    title: input.title !== undefined ? cleanText(input.title, 160) : current?.titulo || "",
    subtitle: input.subtitle !== undefined ? cleanText(input.subtitle, 200) : current?.subtitulo || "",
    type: input.type !== undefined ? normalizePostType(input.type) : current?.tipo || null,
    categoryId:
      input.categoryId !== undefined
        ? input.categoryId
          ? String(input.categoryId)
          : null
        : current?.categoria_id || null,
    description:
      input.description !== undefined ? cleanText(input.description, 3000) : current?.descricao || "",
    coverUrl:
      input.coverUrl !== undefined ? cleanText(input.coverUrl, 1000) || null : current?.capa_url || null,
    videoUrl:
      input.videoUrl !== undefined ? cleanText(input.videoUrl, 1000) || null : current?.video_url || null,
    mediaUrl:
      input.mediaUrl !== undefined ? cleanText(input.mediaUrl, 1000) || null : current?.media_url || null,
    mediaPathname:
      input.mediaPathname !== undefined
        ? cleanText(input.mediaPathname, 500) || null
        : current?.media_pathname || null,
    mediaBytes:
      input.mediaBytes !== undefined
        ? Number.parseInt(String(input.mediaBytes), 10) || null
        : current?.media_bytes ?? null,
    contentHtml:
      input.contentHtml !== undefined
        ? sanitizeContentHtml(input.contentHtml)
        : current?.conteudo_html || "",
    status: input.status !== undefined ? parseStatus(input.status) : current?.status || "draft",
    requestedSlug: input.slug !== undefined ? cleanText(input.slug, 90) : current?.slug || ""
  };

  if (!merged.title) {
    return { error: "Informe o título da publicação." };
  }
  if (!merged.type) {
    return { error: "Escolha o formato: vídeo por link, vídeo por upload ou texto." };
  }

  let embedUrl = null;
  let provider = null;
  let coverUrl = merged.coverUrl;

  if (merged.type === "video_link") {
    if (!merged.videoUrl) return { error: "Informe a URL do vídeo." };
    const parsed = normalizeVideoUrl(merged.videoUrl);
    if (!parsed.ok) return { error: parsed.error };
    embedUrl = parsed.embedUrl;
    provider = parsed.provider;
    if (!coverUrl && parsed.thumbnailUrl) coverUrl = parsed.thumbnailUrl;
    merged.videoUrl = parsed.watchUrl;
  } else if (merged.type === "video_upload") {
    if (!merged.mediaUrl) return { error: "Envie o arquivo de vídeo antes de salvar." };
    provider = "upload";
  } else if (merged.type === "text") {
    if (!stripHtml(merged.contentHtml)) {
      return { error: "Escreva o conteúdo do texto antes de salvar." };
    }
  }

  return {
    value: {
      titulo: merged.title,
      subtitulo: merged.subtitle || null,
      tipo: merged.type,
      categoria_id: merged.categoryId,
      descricao: merged.description || null,
      capa_url: coverUrl || null,
      video_url: merged.type === "video_link" ? merged.videoUrl : null,
      embed_url: embedUrl,
      provider,
      media_url: merged.type === "video_upload" ? merged.mediaUrl : null,
      media_pathname: merged.type === "video_upload" ? merged.mediaPathname : null,
      media_bytes: merged.type === "video_upload" ? merged.mediaBytes : null,
      conteudo_html: merged.type === "text" ? merged.contentHtml : null,
      status: merged.status,
      requestedSlug: merged.requestedSlug
    }
  };
}

async function listPosts() {
  const rows = await dbQuery(
    `SELECT p.id, p.slug, p.titulo, p.subtitulo, p.tipo, p.categoria_id, p.descricao, p.capa_url,
            p.video_url, p.embed_url, p.provider, p.media_url, p.media_pathname, p.media_bytes,
            p.conteudo_html, p.status, p.publicado_em, p.criado_em, p.atualizado_em,
            c.nome AS categoria_nome
     FROM streaming_posts p
     LEFT JOIN streaming_categories c ON c.id = p.categoria_id
     ORDER BY p.atualizado_em DESC
     LIMIT 300`
  );
  return rows.map(mapPost);
}

async function listCategories() {
  const rows = await dbQuery(
    `SELECT c.id, c.slug, c.nome, c.descricao, c.ordem,
            COUNT(p.id)::int AS total
     FROM streaming_categories c
     LEFT JOIN streaming_posts p ON p.categoria_id = c.id
     GROUP BY c.id, c.slug, c.nome, c.descricao, c.ordem
     ORDER BY c.ordem ASC, c.nome ASC`
  );
  return rows.map(mapCategory);
}

async function createPost(body) {
  const built = buildPostRow(body);
  if (built.error) return { error: built.error };

  const value = built.value;
  const slug = await uniqueSlug(value.requestedSlug || value.titulo);

  const rows = await dbQuery(
    `INSERT INTO streaming_posts
       (id, slug, titulo, subtitulo, tipo, categoria_id, descricao, capa_url, video_url, embed_url,
        provider, media_url, media_pathname, media_bytes, conteudo_html, status, publicado_em)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16,
             CASE WHEN $16 = 'published' THEN now() ELSE NULL END)
     RETURNING ${POST_COLUMNS}`,
    [
      newId(),
      slug,
      value.titulo,
      value.subtitulo,
      value.tipo,
      value.categoria_id,
      value.descricao,
      value.capa_url,
      value.video_url,
      value.embed_url,
      value.provider,
      value.media_url,
      value.media_pathname,
      value.media_bytes,
      value.conteudo_html,
      value.status
    ]
  );

  return { post: mapPost(rows[0]) };
}

async function updatePost(body) {
  const id = cleanText(body?.id, 60);
  if (!id) return { error: "Publicação não identificada." };

  const currentRows = await dbQuery(`SELECT ${POST_COLUMNS} FROM streaming_posts WHERE id = $1`, [id]);
  if (!currentRows.length) return { error: "Publicação não encontrada.", statusCode: 404 };

  const built = buildPostRow(body, currentRows[0]);
  if (built.error) return { error: built.error };

  const value = built.value;
  const slug =
    value.requestedSlug && value.requestedSlug !== currentRows[0].slug
      ? await uniqueSlug(value.requestedSlug, id)
      : currentRows[0].slug;

  const rows = await dbQuery(
    `UPDATE streaming_posts SET
        slug = $2,
        titulo = $3,
        subtitulo = $4,
        tipo = $5,
        categoria_id = $6,
        descricao = $7,
        capa_url = $8,
        video_url = $9,
        embed_url = $10,
        provider = $11,
        media_url = $12,
        media_pathname = $13,
        media_bytes = $14,
        conteudo_html = $15,
        status = $16,
        publicado_em = CASE
          WHEN $16 = 'published' THEN COALESCE(publicado_em, now())
          ELSE publicado_em
        END,
        atualizado_em = now()
     WHERE id = $1
     RETURNING ${POST_COLUMNS}`,
    [
      id,
      slug,
      value.titulo,
      value.subtitulo,
      value.tipo,
      value.categoria_id,
      value.descricao,
      value.capa_url,
      value.video_url,
      value.embed_url,
      value.provider,
      value.media_url,
      value.media_pathname,
      value.media_bytes,
      value.conteudo_html,
      value.status
    ]
  );

  return { post: mapPost(rows[0]) };
}

async function deletePost(res, params) {
  const id = cleanText(params.get("id"), 60);
  if (!id) return sendError(res, 400, "Informe o id da publicação.");

  const rows = await dbQuery(`DELETE FROM streaming_posts WHERE id = $1 RETURNING id`, [id]);
  if (!rows.length) return sendError(res, 404, "Publicação não encontrada.");
  return sendJson(res, 200, { success: true, id: rows[0].id });
}

async function saveCategory(req, res, method) {
  const body = await readJsonBody(req);

  if (method === "DELETE") {
    const id = cleanText(body?.id, 60);
    if (!id) return sendError(res, 400, "Informe o id da categoria.");
    const rows = await dbQuery(`DELETE FROM streaming_categories WHERE id = $1 RETURNING id`, [id]);
    if (!rows.length) return sendError(res, 404, "Categoria não encontrada.");
    return sendJson(res, 200, { success: true, id: rows[0].id });
  }

  const name = cleanText(body?.name, 60);
  if (!name) return sendError(res, 400, "Informe o nome da categoria.");

  const id = cleanText(body?.id, 60);
  const description = cleanText(body?.description, 300);
  const order = Number.parseInt(String(body?.order ?? 0), 10) || 0;

  if (method === "POST") {
    const slug = await uniqueCategorySlug(body?.slug || name);
    const rows = await dbQuery(
      `INSERT INTO streaming_categories (id, slug, nome, descricao, ordem)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, slug, nome, descricao, ordem`,
      [newId(), slug, name, description || null, order]
    );
    return sendJson(res, 201, { category: mapCategory(rows[0]) });
  }

  if (!id) return sendError(res, 400, "Informe o id da categoria.");
  const slug = await uniqueCategorySlug(body?.slug || name, id);
  const rows = await dbQuery(
    `UPDATE streaming_categories
       SET slug = $2, nome = $3, descricao = $4, ordem = $5
     WHERE id = $1
     RETURNING id, slug, nome, descricao, ordem`,
    [id, slug, name, description || null, order]
  );
  if (!rows.length) return sendError(res, 404, "Categoria não encontrada.");
  return sendJson(res, 200, { category: mapCategory(rows[0]) });
}

const UPLOAD_MAX_BY_TYPE = {
  video: UPLOAD_LIMITS.video,
  image: UPLOAD_LIMITS.image,
  document: UPLOAD_LIMITS.document
};

async function handleUploadEvent(req, res, body, admin) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return sendError(
      res,
      503,
      "Armazenamento de arquivos não configurado. Crie um Vercel Blob store e defina BLOB_READ_WRITE_TOKEN.",
      { code: "BLOB_NOT_CONFIGURED" }
    );
  }

  let uploadResponse;
  try {
    uploadResponse = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        if (!/^streaming\//.test(pathname)) {
          throw new Error("Caminho de upload inválido.");
        }
        const kind = /^streaming\/videos\//.test(pathname)
          ? "video"
          : /^streaming\/images\//.test(pathname)
            ? "image"
            : "document";
        return {
          allowedContentTypes: ALLOWED_UPLOAD_MIME_TYPES,
          maximumSizeInBytes: UPLOAD_MAX_BY_TYPE[kind],
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ uid: admin?.uid || null, kind })
        };
      },
      onUploadCompleted: async ({ blob }) => {
        // Sempre responder 2xx: o Vercel Blob aguarda este callback para
        // concluir o upload do navegador.
        try {
          console.log("[streaming] upload concluído:", blob?.url);
        } catch {
          /* nunca falhar o callback por causa de log */
        }
      }
    });
  } catch (error) {
    console.error("[streaming] falha no upload:", error);
    return sendError(res, 400, error?.message || "Não foi possível autorizar o upload.");
  }

  noStore(res);
  return sendJson(res, 200, uploadResponse);
}

export default async function handler(req, res) {
  const params = getSearchParams(req);
  const resource = params.get("resource") || "posts";

  if (resource === "upload") {
    if (req.method !== "POST") return methodNotAllowed(res, ["POST"]);

    try {
      const body = await readJsonBody(req);

      // O callback de upload concluído vem do Vercel Blob, sem header
      // Authorization. A autenticidade é garantida pela assinatura verificada
      // pelo próprio SDK (HMAC com BLOB_READ_WRITE_TOKEN), então ele não passa
      // pelo requireAdmin. Bloquear aqui fazia o upload do navegador falhar,
      // porque o Vercel Blob espera um 2xx deste webhook para concluir o PUT.
      if (body?.type === "blob.upload-completed") {
        return await handleUploadEvent(req, res, body, null);
      }

      const admin = await requireAdmin(req, res);
      if (!admin) return res;

      return await handleUploadEvent(req, res, body, admin);
    } catch (error) {
      const status = error.statusCode || 500;
      console.error("[admin-streaming] falha no upload:", error);
      return sendError(res, status, error.message || "Não foi possível concluir o upload.");
    }
  }

  const admin = await requireAdmin(req, res);
  if (!admin) return res;

  try {
    if (resource === "categories") {
      if (req.method === "GET") {
        noStore(res);
        return sendJson(res, 200, { categories: await listCategories() });
      }
      if (req.method === "POST" || req.method === "PATCH" || req.method === "DELETE") {
        noStore(res);
        return await saveCategory(req, res, req.method);
      }
      return methodNotAllowed(res, ["GET", "POST", "PATCH", "DELETE"]);
    }

    if (resource !== "posts") {
      return sendError(res, 400, "Recurso inválido. Use posts, categories ou upload.");
    }

    noStore(res);

    if (req.method === "GET") {
      const [posts, categories] = await Promise.all([listPosts(), listCategories()]);
      return sendJson(res, 200, {
        posts,
        categories,
        totals: {
          total: posts.length,
          published: posts.filter((post) => post.status === "published").length,
          drafts: posts.filter((post) => post.status === "draft").length
        }
      });
    }

    if (req.method === "POST") {
      const body = await readJsonBody(req);
      const result = await createPost(body);
      if (result.error) return sendError(res, result.statusCode || 400, result.error);
      return sendJson(res, 201, { post: result.post });
    }

    if (req.method === "PATCH" || req.method === "PUT") {
      const body = await readJsonBody(req);
      const result = await updatePost(body);
      if (result.error) return sendError(res, result.statusCode || 400, result.error);
      return sendJson(res, 200, { post: result.post });
    }

    if (req.method === "DELETE") {
      return await deletePost(res, params);
    }

    return methodNotAllowed(res, ["GET", "POST", "PATCH", "DELETE"]);
  } catch (error) {
    const status = error.statusCode || 500;
    if (error.code === "23503") {
      return sendError(res, 400, "Categoria inválida.");
    }
    if (status === 503) {
      return sendError(res, 503, error.message, { code: error.code || "DB_NOT_CONFIGURED" });
    }
    console.error("[admin-streaming] falha:", error);
    return sendError(res, 500, "Não foi possível concluir a operação no painel.");
  }
}
