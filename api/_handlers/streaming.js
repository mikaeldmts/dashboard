import { dbQuery, toIso } from "../_lib/db.js";
import { getSearchParams, methodNotAllowed, publicCache, sendError, sendJson } from "../_lib/http.js";
import { POST_TYPE_IDS, toPublicPost } from "../../src/lib/streaming.js";

const BASE_SELECT = `
  SELECT p.*, c.nome AS categoria_nome, c.slug AS categoria_slug
  FROM streaming_posts p
  LEFT JOIN streaming_categories c ON c.id = p.categoria_id
`;

function clampInt(value, fallback, min, max) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

async function listPosts(params) {
  const type = params.get("type");
  const category = params.get("category");
  const search = String(params.get("q") || "").trim().slice(0, 80);
  const limit = clampInt(params.get("limit"), 24, 1, 60);
  const offset = clampInt(params.get("offset"), 0, 0, 5000);

  const conditions = ["p.status = 'published'", "p.publicado_em IS NOT NULL"];
  const values = [];

  if (POST_TYPE_IDS.includes(type)) {
    values.push(type);
    conditions.push(`p.tipo = $${values.length}`);
  }
  if (category) {
    values.push(category);
    conditions.push(`c.slug = $${values.length}`);
  }
  if (search) {
    values.push(`%${search.replace(/[%_]/g, "")}%`);
    conditions.push(`(p.titulo ILIKE $${values.length} OR p.descricao ILIKE $${values.length})`);
  }

  values.push(limit, offset);
  const rows = await dbQuery(
    `${BASE_SELECT}
     WHERE ${conditions.join(" AND ")}
     ORDER BY p.publicado_em DESC, p.criado_em DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );

  return rows.map(toPublicPost);
}

async function getPost(slug) {
  if (!slug) return null;
  const rows = await dbQuery(
    `${BASE_SELECT} WHERE p.slug = $1 AND p.status = 'published' AND p.publicado_em IS NOT NULL LIMIT 1`,
    [slug]
  );
  return rows.length ? toPublicPost(rows[0]) : null;
}

async function listCategories() {
  const rows = await dbQuery(
    `SELECT c.id, c.slug, c.nome, c.descricao, c.ordem,
            COUNT(p.id) FILTER (WHERE p.status = 'published')::int AS total
     FROM streaming_categories c
     LEFT JOIN streaming_posts p ON p.categoria_id = c.id
     GROUP BY c.id, c.slug, c.nome, c.descricao, c.ordem
     HAVING COUNT(p.id) FILTER (WHERE p.status = 'published') > 0
     ORDER BY c.ordem ASC, c.nome ASC`
  );
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.nome,
    description: row.descricao || "",
    order: row.ordem,
    count: row.total
  }));
}

async function getFeatured() {
  const rows = await dbQuery(
    `${BASE_SELECT}
     WHERE p.status = 'published' AND p.publicado_em IS NOT NULL
       AND p.tipo IN ('video_link', 'video_upload')
     ORDER BY p.publicado_em DESC
     LIMIT 1`
  );
  if (!rows.length) return null;
  const post = toPublicPost(rows[0]);
  return post;
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return methodNotAllowed(res, ["GET"]);
  }

  const params = getSearchParams(req);
  const resource = params.get("resource") || "posts";

  try {
    if (resource === "featured") {
      const post = await getFeatured();
      publicCache(res, 30);
      return sendJson(res, 200, { post, fetchedAt: toIso(new Date()) });
    }

    if (resource === "categories") {
      const categories = await listCategories();
      publicCache(res, 60);
      return sendJson(res, 200, { categories });
    }

    if (resource === "post") {
      const post = await getPost(params.get("slug"));
      if (!post) return sendError(res, 404, "Conteúdo não encontrado ou não publicado.");
      publicCache(res, 60);
      return sendJson(res, 200, { post });
    }

    if (resource !== "posts") {
      return sendError(res, 400, "Recurso inválido. Use posts, post, categories ou featured.");
    }

    const [posts, categories] = await Promise.all([listPosts(params), listCategories()]);
    publicCache(res, 45);
    return sendJson(res, 200, { posts, categories });
  } catch (error) {
    const status = error.statusCode || 500;
    if (status === 503) {
      return sendError(res, 503, error.message, { code: error.code || "DB_NOT_CONFIGURED" });
    }
    console.error("[streaming] falha ao consultar publicações:", error);
    return sendError(res, 500, "Não foi possível carregar as publicações agora.");
  }
}
