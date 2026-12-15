import { createClient, type Client, type Row } from "@libsql/client";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { env, repoRoot } from "./env";
import type { Post, RawPost } from "./types";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS posts (
    id            TEXT PRIMARY KEY,
    ticker        TEXT NOT NULL,
    source        TEXT NOT NULL,
    url           TEXT NOT NULL,
    author        TEXT NOT NULL,
    text          TEXT NOT NULL,
    created_at    TEXT NOT NULL,
    engagement    INTEGER NOT NULL DEFAULT 0,
    collected_at  TEXT NOT NULL,
    -- enrichment (NULL until labelled by the LLM)
    enriched_at   TEXT,
    enrich_model  TEXT,
    relevant      INTEGER,
    sentiment     TEXT,
    stance        TEXT,
    topics        TEXT,
    is_question   INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS posts_ticker_time ON posts (ticker, created_at)`,
  `CREATE INDEX IF NOT EXISTS posts_unenriched ON posts (enriched_at) WHERE enriched_at IS NULL`,
  // Keyword retrieval for Q&A. Kept as its own table (not external-content) to stay simple.
  `CREATE VIRTUAL TABLE IF NOT EXISTS posts_fts USING fts5 (id UNINDEXED, ticker UNINDEXED, text)`,
  `CREATE TABLE IF NOT EXISTS ingest_runs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    ticker      TEXT NOT NULL,
    source      TEXT NOT NULL,
    started_at  TEXT NOT NULL,
    finished_at TEXT,
    fetched     INTEGER NOT NULL DEFAULT 0,
    inserted    INTEGER NOT NULL DEFAULT 0,
    error       TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS briefings (
    ticker       TEXT PRIMARY KEY,
    generated_at TEXT NOT NULL,
    model        TEXT NOT NULL,
    window_days  INTEGER NOT NULL,
    body         TEXT NOT NULL
  )`,
];

let client: Client | undefined;
let ready: Promise<void> | undefined;

function resolveUrl(): string {
  const url = env("DATABASE_URL", "file:data/retail-pulse.db");
  if (!url.startsWith("file:")) return url;
  const file = url.slice("file:".length);
  const abs = path.isAbsolute(file) ? file : path.join(repoRoot(), file);
  mkdirSync(path.dirname(abs), { recursive: true });
  return `file:${abs}`;
}

/** Shared libsql client: a local SQLite file in dev, Turso/libsql server in a deployed setup. */
export async function db(): Promise<Client> {
  if (!client) {
    client = createClient({ url: resolveUrl(), authToken: env("DATABASE_AUTH_TOKEN") || undefined });
    ready = client.batch(SCHEMA, "write").then(() => undefined);
  }
  await ready;
  return client;
}

/** Inserts new posts and refreshes engagement on ones we already have. Returns how many were new. */
export async function upsertPosts(posts: RawPost[]): Promise<number> {
  if (posts.length === 0) return 0;
  const c = await db();
  const now = new Date().toISOString();
  let inserted = 0;
  const tx = await c.transaction("write");
  try {
    for (const p of posts) {
      const res = await tx.execute({
        sql: `INSERT INTO posts (id, ticker, source, url, author, text, created_at, engagement, collected_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT (id) DO NOTHING`,
        args: [p.id, p.ticker, p.source, p.url, p.author, p.text, p.createdAt, p.engagement, now],
      });
      if (res.rowsAffected > 0) {
        inserted++;
        await tx.execute({ sql: `INSERT INTO posts_fts (id, ticker, text) VALUES (?, ?, ?)`, args: [p.id, p.ticker, p.text] });
      } else {
        await tx.execute({ sql: `UPDATE posts SET engagement = ? WHERE id = ?`, args: [p.engagement, p.id] });
      }
    }
    await tx.commit();
  } catch (err) {
    await tx.rollback();
    throw err;
  } finally {
    tx.close();
  }
  return inserted;
}

export function rowToPost(r: Row): Post {
  return {
    id: String(r.id),
    ticker: String(r.ticker),
    source: r.source as Post["source"],
    url: String(r.url),
    author: String(r.author),
    text: String(r.text),
    createdAt: String(r.created_at),
    engagement: Number(r.engagement),
    relevant: r.relevant === null ? null : Number(r.relevant) === 1,
    sentiment: (r.sentiment as Post["sentiment"]) ?? null,
    stance: (r.stance as Post["stance"]) ?? null,
    topics: r.topics ? (JSON.parse(String(r.topics)) as Post["topics"]) : [],
    isQuestion: Number(r.is_question) === 1,
  };
}
