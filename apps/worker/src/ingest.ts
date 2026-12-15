/**
 * Ingestion pipeline: collect -> store (idempotent) -> label with LLM -> write briefings.
 * Run locally with `pnpm ingest`; in production run it on a schedule (cron / queue worker).
 *
 * Flags:
 *   --only=collect|enrich|brief   run a single stage
 *   --ticker=VEON                 limit to one company
 */
import {
  COLLECTORS,
  COMPANIES,
  db,
  enrichPending,
  env,
  generateBriefing,
  SOURCE_LABEL,
  upsertPosts,
} from "@retail-pulse/core";

const args = Object.fromEntries(
  process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => {
    const [k, v] = a.slice(2).split("=");
    return [k, v ?? "true"];
  }),
);
const only = args.only as "collect" | "enrich" | "brief" | undefined;
const companies = args.ticker ? COMPANIES.filter((c) => c.ticker === args.ticker!.toUpperCase()) : COMPANIES;
const log = (msg: string) => console.log(msg);

async function collect() {
  const lookback = Number(env("COLLECT_LOOKBACK_DAYS", "30"));
  const since = new Date(Date.now() - lookback * 86_400_000);
  const c = await db();
  log(`\n▸ Collect (last ${lookback} days)`);

  for (const collector of COLLECTORS) {
    if (!collector.enabled()) {
      log(`  ${SOURCE_LABEL[collector.source]}: skipped (not configured)`);
      continue;
    }
    for (const company of companies) {
      const run = await c.execute({
        sql: `INSERT INTO ingest_runs (ticker, source, started_at) VALUES (?, ?, ?) RETURNING id`,
        args: [company.ticker, collector.source, new Date().toISOString()],
      });
      const runId = Number(run.rows[0]!.id);
      try {
        const posts = await collector.collect(company, since);
        const inserted = await upsertPosts(posts);
        await c.execute({
          sql: `UPDATE ingest_runs SET finished_at = ?, fetched = ?, inserted = ? WHERE id = ?`,
          args: [new Date().toISOString(), posts.length, inserted, runId],
        });
        log(`  ${SOURCE_LABEL[collector.source]} / ${company.ticker}: ${posts.length} fetched, ${inserted} new`);
      } catch (err) {
        // A platform being down must not take the whole run down with it.
        const message = (err as Error).message;
        await c.execute({ sql: `UPDATE ingest_runs SET finished_at = ?, error = ? WHERE id = ?`, args: [new Date().toISOString(), message, runId] });
        log(`  ${SOURCE_LABEL[collector.source]} / ${company.ticker}: FAILED (${message})`);
      }
    }
  }
}

async function main() {
  const started = Date.now();
  if (!only || only === "collect") await collect();
  if (!only || only === "enrich") {
    log(`\n▸ Label posts with LLM`);
    const n = await enrichPending({ log });
    log(`  ${n} posts labelled`);
  }
  if (!only || only === "brief") {
    log(`\n▸ Briefings`);
    for (const company of companies) {
      try {
        const b = await generateBriefing(company.ticker);
        log(`  ${company.ticker}: ${b ? b.body.headline : "no relevant posts, skipped"}`);
      } catch (err) {
        log(`  ${company.ticker}: FAILED (${(err as Error).message})`);
      }
    }
  }
  log(`\nDone in ${((Date.now() - started) / 1000).toFixed(1)}s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
