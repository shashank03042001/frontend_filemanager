import { neon } from "@neondatabase/serverless";

// Server-only Neon (Postgres) client.
// Never import this from a Client Component — it must stay server-side.
//
// The connection is opened on first query, not on import: Next collects page
// data at build time, and a build (or CI) must not need the secret just to
// compile. A missing DATABASE_URL then surfaces as a readable 500 instead.
type Sql = ReturnType<typeof neon>;

let client: Sql | null = null;

function connection(): Sql {
  if (!client) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error(
        "Missing DATABASE_URL environment variable. " +
          "Add your Neon connection string to .env.local (see .env.local.example)."
      );
    }
    client = neon(connectionString);
  }
  return client;
}

export const sql = ((strings: TemplateStringsArray, ...values: unknown[]) =>
  connection()(strings, ...values)) as Sql;

export interface FolderRow {
  id: string;
  name: string;
  password_hash: string | null;
  created_at: string | Date;
  updated_at: string | Date;
}

export interface LinkRow {
  id: string;
  folder_id: string;
  title: string;
  url: string;
  created_at: string | Date;
  updated_at: string | Date;
}

/**
 * Postgres throws on a malformed uuid rather than returning no rows, which
 * would surface as a 500. Routes use this to answer 404 instead.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: string) => UUID_RE.test(v);

/** The API has always sent ISO strings; the driver may hand back a Date. */
export const iso = (v: string | Date) =>
  v instanceof Date ? v.toISOString() : new Date(v).toISOString();
