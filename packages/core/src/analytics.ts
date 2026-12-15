import { TOPICS, type Topic } from "./config";
import { db, rowToPost } from "./db";
import type { Post, Sentiment, Source } from "./types";

export interface DayPoint { date: string; total: number; positive: number; neutral: number; negative: number }
export interface TopicStat { topic: Topic; count: number; share: number; net: number; split: Record<Sentiment, number>; examples: Post[] }

export interface Dashboard {
  ticker: string;
  windowDays: number;
  asOf: string;
  total: number;
  previousTotal: number;
  sentiment: Record<Sentiment, number>;
  /** (positive - negative) / total, in [-1, 1]. */
  netSentiment: number;
  previousNetSentiment: number | null;
  bySource: Partial<Record<Source, number>>;
  daily: DayPoint[];
  topics: TopicStat[];
  questions: Post[];
  questionCount: number;
  topPosts: Post[];
  pipeline: { collected: number; filteredOut: number; pending: number; lastRun: string | null };
}

const net = (ps: Post[]) =>
  ps.length === 0 ? 0 : (ps.filter((p) => p.sentiment === "positive").length - ps.filter((p) => p.sentiment === "negative").length) / ps.length;

const byEngagement = (a: Post, b: Post) => b.engagement - a.engagement;

/**
 * Everything the dashboard shows for one company. Only posts the LLM judged relevant count.
 * Aggregation happens in JS over the window's posts: fine for an MVP volume (thousands of rows);
 * see README for how this moves to SQL rollups at scale.
 */
export async function getDashboard(ticker: string, windowDays = 30): Promise<Dashboard> {
  const c = await db();
  const now = new Date();
  const since = new Date(now.getTime() - windowDays * 86_400_000);
  const prevSince = new Date(since.getTime() - windowDays * 86_400_000);

  const rows = await c.execute({
    sql: `SELECT * FROM posts WHERE ticker = ? AND created_at >= ? AND relevant = 1 ORDER BY created_at`,
    args: [ticker, prevSince.toISOString()],
  });
  const all = rows.rows.map(rowToPost);
  const posts = all.filter((p) => new Date(p.createdAt) >= since);
  const previous = all.filter((p) => new Date(p.createdAt) < since);

  const sentiment = { positive: 0, neutral: 0, negative: 0 } satisfies Record<Sentiment, number>;
  const bySource: Partial<Record<Source, number>> = {};
  for (const p of posts) {
    if (p.sentiment) sentiment[p.sentiment]++;
    bySource[p.source] = (bySource[p.source] ?? 0) + 1;
  }

  const days = new Map<string, DayPoint>();
  for (let d = 0; d < windowDays; d++) {
    const date = new Date(since.getTime() + (d + 1) * 86_400_000).toISOString().slice(0, 10);
    days.set(date, { date, total: 0, positive: 0, neutral: 0, negative: 0 });
  }
  for (const p of posts) {
    const day = days.get(p.createdAt.slice(0, 10));
    if (!day) continue;
    day.total++;
    if (p.sentiment) day[p.sentiment]++;
  }

  const topics: TopicStat[] = TOPICS.map((topic) => {
    const tp = posts.filter((p) => p.topics.includes(topic));
    const split = { positive: 0, neutral: 0, negative: 0 } satisfies Record<Sentiment, number>;
    for (const p of tp) if (p.sentiment) split[p.sentiment]++;
    return { topic, count: tp.length, share: posts.length ? tp.length / posts.length : 0, net: net(tp), split, examples: [...tp].sort(byEngagement).slice(0, 3) };
  })
    .filter((t) => t.count > 0 && t.topic !== "Other")
    .sort((a, b) => b.count - a.count);

  const [counts, lastRun] = await Promise.all([
    c.execute({
      sql: `SELECT COUNT(*) AS collected,
                   SUM(CASE WHEN relevant = 0 THEN 1 ELSE 0 END) AS filtered,
                   SUM(CASE WHEN enriched_at IS NULL THEN 1 ELSE 0 END) AS pending
            FROM posts WHERE ticker = ?`,
      args: [ticker],
    }),
    c.execute({ sql: `SELECT MAX(finished_at) AS t FROM ingest_runs WHERE ticker = ? AND error IS NULL`, args: [ticker] }),
  ]);
  const cr = counts.rows[0]!;

  return {
    ticker,
    windowDays,
    asOf: now.toISOString(),
    total: posts.length,
    previousTotal: previous.length,
    sentiment,
    netSentiment: net(posts),
    previousNetSentiment: previous.length ? net(previous) : null,
    bySource,
    daily: [...days.values()],
    topics,
    questions: posts.filter((p) => p.isQuestion).sort(byEngagement).slice(0, 5),
    questionCount: posts.filter((p) => p.isQuestion).length,
    topPosts: [...posts].sort(byEngagement).slice(0, 6),
    pipeline: {
      collected: Number(cr.collected ?? 0),
      filteredOut: Number(cr.filtered ?? 0),
      pending: Number(cr.pending ?? 0),
      lastRun: (lastRun.rows[0]?.t as string | null) ?? null,
    },
  };
}

export interface CompanySummary { ticker: string; total: number; netSentiment: number }

/** Light per-company numbers for the navigation: relevant posts and net sentiment in the window. */
export async function getOverview(tickers: string[], windowDays = 30): Promise<Record<string, CompanySummary>> {
  const c = await db();
  const since = new Date(Date.now() - windowDays * 86_400_000).toISOString();
  const r = await c.execute({
    sql: `SELECT ticker, COUNT(*) AS total,
                 SUM(CASE sentiment WHEN 'positive' THEN 1 WHEN 'negative' THEN -1 ELSE 0 END) AS score
          FROM posts WHERE relevant = 1 AND created_at >= ? GROUP BY ticker`,
    args: [since],
  });
  const out: Record<string, CompanySummary> = {};
  for (const t of tickers) out[t] = { ticker: t, total: 0, netSentiment: 0 };
  for (const row of r.rows) {
    const total = Number(row.total);
    out[String(row.ticker)] = { ticker: String(row.ticker), total, netSentiment: total ? Number(row.score) / total : 0 };
  }
  return out;
}
