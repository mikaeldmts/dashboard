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
  `CREATE INDEX IF NOT EXISTS streaming_posts_type_idx ON streaming_posts (tipo, status)`,

  // ----- SaaS: contas, assinaturas Mercado Pago e configurações -----
  `CREATE TABLE IF NOT EXISTS app_users (
     id text PRIMARY KEY,
     email text NOT NULL,
     display_name text,
     role text NOT NULL DEFAULT 'user',
     suspended boolean NOT NULL DEFAULT false,
     trial_ends_at timestamptz,
     obtrello_token_hash text,
     obtrello_token_at timestamptz,
     created_at timestamptz NOT NULL DEFAULT now(),
     last_seen_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS app_users_email_idx ON app_users (lower(email))`,
  `CREATE INDEX IF NOT EXISTS app_users_created_idx ON app_users (created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS app_settings (
     key text PRIMARY KEY,
     value text NOT NULL,
     updated_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS mp_subscriptions (
     user_id text PRIMARY KEY REFERENCES app_users (id) ON DELETE CASCADE,
     preapproval_id text UNIQUE,
     status text NOT NULL DEFAULT 'none',
     amount numeric(10,2),
     payer_email text,
     next_payment_date timestamptz,
     last_event text,
     created_at timestamptz NOT NULL DEFAULT now(),
     updated_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS mp_subscriptions_status_idx ON mp_subscriptions (status)`,
  `CREATE TABLE IF NOT EXISTS mp_events (
     id text PRIMARY KEY,
     type text,
     created_at timestamptz NOT NULL DEFAULT now()
   )`,

  // ----- Obtrello: quadros, colunas, cartões e conexões entre cartões -----
  `CREATE TABLE IF NOT EXISTS obtrello_boards (
     id uuid PRIMARY KEY,
     user_id text NOT NULL,
     title text NOT NULL,
     emoji text,
     position integer NOT NULL DEFAULT 0,
     created_at timestamptz NOT NULL DEFAULT now(),
     updated_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS obtrello_boards_user_idx ON obtrello_boards (user_id, position)`,
  `CREATE TABLE IF NOT EXISTS obtrello_columns (
     id uuid PRIMARY KEY,
     board_id uuid NOT NULL REFERENCES obtrello_boards (id) ON DELETE CASCADE,
     user_id text NOT NULL,
     title text NOT NULL,
     color text NOT NULL DEFAULT 'slate',
     position integer NOT NULL DEFAULT 0,
     created_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS obtrello_columns_board_idx ON obtrello_columns (board_id, position)`,
  `CREATE TABLE IF NOT EXISTS obtrello_cards (
     id uuid PRIMARY KEY,
     column_id uuid NOT NULL REFERENCES obtrello_columns (id) ON DELETE CASCADE,
     board_id uuid NOT NULL REFERENCES obtrello_boards (id) ON DELETE CASCADE,
     user_id text NOT NULL,
     title text NOT NULL,
     content text NOT NULL DEFAULT '',
     labels text[] NOT NULL DEFAULT '{}',
     due_date date,
     done boolean NOT NULL DEFAULT false,
     position double precision NOT NULL DEFAULT 0,
     created_at timestamptz NOT NULL DEFAULT now(),
     updated_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS obtrello_cards_board_idx ON obtrello_cards (board_id, position)`,
  `CREATE INDEX IF NOT EXISTS obtrello_cards_column_idx ON obtrello_cards (column_id, position)`,
  `CREATE TABLE IF NOT EXISTS obtrello_card_links (
     source_id uuid NOT NULL REFERENCES obtrello_cards (id) ON DELETE CASCADE,
     target_id uuid NOT NULL REFERENCES obtrello_cards (id) ON DELETE CASCADE,
     user_id text NOT NULL,
     origin text NOT NULL DEFAULT 'wiki',
     PRIMARY KEY (source_id, target_id)
   )`,
  `ALTER TABLE obtrello_card_links ADD COLUMN IF NOT EXISTS origin text NOT NULL DEFAULT 'wiki'`,
  `CREATE INDEX IF NOT EXISTS obtrello_links_target_idx ON obtrello_card_links (target_id)`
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
