import { neon } from "@neondatabase/serverless";

let sqlClient = null;
let schemaPromise = null;

function connectionString() {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.POSTGRES_URL_NON_POOLING ||
    ""
  ).trim();
}

export function hasDatabaseConfig() {
  return Boolean(connectionString());
}

export function getSql() {
  if (sqlClient) return sqlClient;
  const url = connectionString();
  if (!url) {
    throw Object.assign(
      new Error(
        "Banco de dados não configurado. Defina DATABASE_URL (Neon PostgreSQL) nas variáveis de ambiente."
      ),
      { statusCode: 503, code: "DB_NOT_CONFIGURED" }
    );
  }
  sqlClient = neon(url);
  return sqlClient;
}

export const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS chat_messages (
     id uuid PRIMARY KEY,
     chat_id text NOT NULL,
     nome text NOT NULL,
     mensagem text NOT NULL,
     criado_em timestamptz NOT NULL DEFAULT now(),
     respondido boolean NOT NULL DEFAULT false,
     resposta text,
     respondido_em timestamptz
   )`,
  `CREATE INDEX IF NOT EXISTS chat_messages_chat_idx ON chat_messages (chat_id, criado_em)`,
  `CREATE INDEX IF NOT EXISTS chat_messages_recent_idx ON chat_messages (criado_em DESC)`,
  `CREATE TABLE IF NOT EXISTS presence_sessions (
     session_id text PRIMARY KEY,
     last_seen timestamptz NOT NULL DEFAULT now(),
     viewport integer
   )`,
  `CREATE INDEX IF NOT EXISTS presence_sessions_seen_idx ON presence_sessions (last_seen DESC)`,
  `CREATE TABLE IF NOT EXISTS overthinker_questions (
     id uuid PRIMARY KEY,
     pergunta text NOT NULL,
     modo text NOT NULL DEFAULT 'github',
     sessao text,
     criado_em timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS overthinker_questions_recent_idx ON overthinker_questions (criado_em DESC)`,
  `CREATE TABLE IF NOT EXISTS streaming_categories (
     id uuid PRIMARY KEY,
     slug text NOT NULL UNIQUE,
     nome text NOT NULL,
     descricao text,
     ordem integer NOT NULL DEFAULT 0,
     criado_em timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS streaming_posts (
     id uuid PRIMARY KEY,
     slug text NOT NULL UNIQUE,
     titulo text NOT NULL,
     subtitulo text,
     tipo text NOT NULL,
     categoria_id uuid REFERENCES streaming_categories (id) ON DELETE SET NULL,
     descricao text,
     capa_url text,
     video_url text,
     embed_url text,
     provider text,
     media_url text,
     media_pathname text,
     media_bytes bigint,
     conteudo_html text,
     status text NOT NULL DEFAULT 'draft',
     publicado_em timestamptz,
     criado_em timestamptz NOT NULL DEFAULT now(),
     atualizado_em timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS streaming_posts_status_idx ON streaming_posts (status, publicado_em DESC)`,
  `CREATE INDEX IF NOT EXISTS streaming_posts_type_idx ON streaming_posts (tipo, status)`
];

/** Cria as tabelas na primeira chamada de cada instância (idempotente). */
export function ensureSchema() {
  if (schemaPromise) return schemaPromise;
  schemaPromise = (async () => {
    const sql = getSql();
    for (const statement of SCHEMA_STATEMENTS) {
      await sql.query(statement);
    }
    return true;
  })().catch((error) => {
    schemaPromise = null;
    throw error;
  });
  return schemaPromise;
}

/** Executa SQL parametrizado garantindo o schema. */
export async function dbQuery(text, params = []) {
  await ensureSchema();
  const sql = getSql();
  return sql.query(text, params);
}

export function newId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;
}

export function toIso(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
