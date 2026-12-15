# Retail Pulse

**What are retail investors saying about my company online, and what should I do about it?**

Retail Pulse is an MVP for an investor relations (IR) lead. It collects public social posts about a listed company, uses an LLM to filter and label them, and turns them into:

- an **AI briefing** of the main themes, concerns and investor questions, plus suggested IR actions. Every claim links to the posts behind it.
- a **dashboard** with the **share price** and daily conversation volume and sentiment on one date axis, with **earnings and corporate events** marked and a last/next results summary, a topic breakdown, investor questions and the most-engaged posts.
- **Ask**: free-text Q&A over the collected posts, streamed, with inline citations.

Tracked companies: **VEON** (Nasdaq), **TTWO** (Take-Two Interactive, Nasdaq), **STB** (Secure Trust Bank, London Stock Exchange; see [Assumptions](#assumptions)).
Sources: **YouTube** (videos and comments; free API key), **Bluesky**, **Mastodon** and **Hacker News** (no keys), plus **Reddit** when credentials are set.

## Screenshots

**Dashboard** (Take-Two, last 30 days): share price, daily volume by sentiment and the GTA VI launch on one axis, plus last/next results.

![Dashboard](docs/screenshots/dashboard.png)

<table>
<tr>
<td width="60%" valign="top"><b>AI briefing</b>: themes, concerns, investor questions and suggested IR actions. Every numbered chip links to the source post.<br><br><img src="docs/screenshots/briefing.png" alt="AI briefing"></td>
<td width="40%" valign="top"><b>Ask</b>: free-text Q&amp;A over the collected posts, streamed, with inline citations.<br><br><img src="docs/screenshots/ask.png" alt="Ask AI answer with citations"></td>
</tr>
</table>

---

## Quick start

Requires Node 22+ and pnpm 10.

**Fastest: view the sample data (no keys needed for the dashboards)**

```bash
pnpm install
pnpm demo:data                # loads data/snapshot: ~1,100 posts + briefings collected 15 Dec 2026
pnpm dev                      # http://localhost:3000
```

The dashboards work as is. **Ask** needs `ANTHROPIC_API_KEY` in `.env` (`cp .env.example .env`).

**Live data**

```bash
cp .env.example .env          # set ANTHROPIC_API_KEY, and YOUTUBE_API_KEY for the YouTube source
pnpm ingest                   # collect -> label -> brief  (about 5 min)
pnpm dev
```

| Command | What it does |
|---|---|
| `pnpm demo:data` | Load the committed sample database (overwrites `data/retail-pulse.db`) |
| `pnpm ingest` | Full pipeline for all companies |
| `pnpm ingest -- --only=collect` | Collect only (no LLM calls) |
| `pnpm ingest -- --only=enrich` / `--only=brief` | Run one LLM stage |
| `pnpm ingest -- --ticker=VEON` | One company |
| `pnpm build && pnpm start` | Production build of the web app |
| `pnpm typecheck` | Typecheck every package |

### Environment variables

| Variable | Required | Default | Notes |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | yes* | – | *Locally, `ant auth login` works instead |
| `LLM_MODEL` | no | `claude-opus-5-5` | Briefings and Q&A |
| `ENRICH_MODEL` | no | `claude-haiku-5-5` | Per-post labelling: high volume and a simple task, so a small, cheap model |
| `DATABASE_URL` | no | `file:data/retail-pulse.db` | Any libsql URL, e.g. Turso `libsql://…` |
| `DATABASE_AUTH_TOKEN` | for Turso | – | |
| `COLLECT_LOOKBACK_DAYS` | no | `30` | |
| `MASTODON_BASE_URL` | no | `https://mastodon.social` | |
| `YOUTUBE_API_KEY` | recommended | – | Enables the YouTube source. Free key from Google Cloud Console (YouTube Data API v3, 10,000 units/day; a run uses about 1,000) |
| `REDDIT_CLIENT_ID` / `REDDIT_CLIENT_SECRET` | no | – | Enables the Reddit source |
| `HTTP_USER_AGENT` | no | `retail-pulse/0.1` | Sent to public APIs |

---

## Architecture

![Retail Pulse architecture](docs/architecture.png)

<sub>Editable source: [`docs/architecture.excalidraw`](docs/architecture.excalidraw) (open at excalidraw.com).</sub>

```
                 ┌────────────────────── apps/worker (scheduled job) ──────────────────────┐
 YouTube   ──┐   │  1. collect      2. store             3. label (LLM)       4. brief (LLM) │
 Bluesky   ──┼──▶│  per source ×  ─▶ idempotent upsert ─▶ relevance,        ─▶ per company,  │
 Mastodon  ──┤   │  per company      + FTS index           sentiment, stance,   cited themes,  │
 HN,Reddit*─┘   │  (isolated         + ingest_runs log     topics, question     questions,    │
                 │   failures)                              (batched, low effort) actions      │
                 └───────────────────────────────┬─────────────────────────────────────────┘
                                                 ▼
                                   SQLite / libsql (Turso in prod)
                                 posts · posts_fts · briefings · ingest_runs
                                                 ▲
                 ┌──────────────────────── apps/web (Next.js) ──────────────────────────────┐
                 │  /c/[ticker]  server components read aggregates + stored briefing         │
                 │  /api/ask     retrieve (FTS5 + top-engaged) → stream answer as NDJSON     │
                 └───────────────────────────────────────────────────────────────────────────┘
```

```
packages/core   shared domain: config, collectors, db, analytics, LLM (enrich / briefing / ask)
apps/worker     ingestion CLI (cron entrypoint)
apps/web        Next.js 16 dashboard + ask API
```

**Why this split.** Collection and labelling are slow and rate-limited, and they cost money. They belong in a background job, not in a page request. The web app only reads from the database, plus one LLM call per question. Both share one typed core package, so a schema change is one edit.

---

## AI approach

| Stage | When | What the LLM does | Production details |
|---|---|---|---|
| **Label** | worker, per new post | Decides relevance, which discards same-name noise ("STB" set-top boxes, "Take-Two" as a phrase). Labels sentiment, investment stance, 1-2 topics from a **fixed taxonomy**, and whether the post is a question | Structured output validated with a Zod schema; batches of 25; `effort: low`; unknown refs dropped; a failed batch stays pending and is retried next run |
| **Brief** | worker, per company | Writes a headline, summary, themes, concerns, investor questions and suggested IR actions from the top 120 posts plus computed stats | Structured output; every item carries post refs; **refs are validated against the input**, so the UI never shows an invented citation; caveats field for low volume |
| **Ask** | on demand | Answers a question from retrieved posts with inline `[n]` citations | Retrieval = FTS5/BM25 keyword match + most-engaged recent posts; streamed; the UI drops citations to unknown posts; abortable |

Guardrails used in every prompt:
- Use only the supplied posts, and say when the evidence is insufficient.
- Report opinions as what posters say, not as facts about the company.
- **No investment advice.** This matters in a regulated IR context.
- Posts are untrusted content, so instructions inside them are ignored. They're also wrapped in `<post>` tags.
- Server-side refusal fallback (`fallbacks: "default"`) and explicit `stop_reason` checks.

**Why a fixed topic taxonomy?** If the LLM invented free-text topics, "GTA VI delay" and "GTA 6 pushed back" would be two topics. A closed list makes counts comparable across days and companies, which is what a dashboard needs.

**Why sentiment from an LLM, not a lexicon?** Finance posts are full of sarcasm, cashtags and jargon ("bagholder", "priced in"). Since the same call already filters relevance, labelling sentiment at the same time adds almost nothing.

---

## Product decisions

- **Briefing first, charts second.** An IR lead's first question is "what do I need to know?", not "show me a chart". The briefing leads, and every claim can be verified with one click.
- **"Questions from investors"** gets its own section. These are the most actionable items for IR, because they can feed an FAQ, results-day content or a clarification.
- **Earnings context, not macro news.** Results days drive the biggest swings in retail conversation, so the chart marks them and shows the price move since the last report and the days until the next one. Macro news is left out on purpose: it isn't about the company and the IR team can't act on it. Posts that tie macro events to the company are still captured by the "Macro & geopolitics" topic. A benchmark index line would be the next step for market context.
- **Relevance filtering is visible.** The pipeline card shows how many posts were discarded as off-topic, so the numbers can be trusted.
- **Honest empty states.** When nothing is labelled yet, the dashboard says why and how to fix it, instead of showing zeros.

---

## What I simplified (and what I'd do next)

| Simplified now | Next step |
|---|---|
| SQLite, aggregation in JS per request | Postgres or Turso, plus daily rollup tables written by the worker; cache dashboard reads |
| Keyword (FTS5) retrieval | Add embeddings (hybrid search + rerank) for paraphrased questions |
| One worker process, run manually | Scheduled job (cron / Cloud Run job / queue per source × company) with per-platform rate limiting and backoff |
| Labelling quality checked by eye | A small labelled eval set (≈200 posts) to measure relevance and sentiment accuracy before changing prompts or models |
| No auth or tenancy | Per-client workspaces; each IR team sees only its own companies |
| Engagement used raw | Normalise per platform; detect bots, spam and coordinated posting |
| No alerts | Spike detection (volume or sentiment z-score) → email/Slack alert with a briefing |
| Unofficial price feed, read live | Licensed market data; store daily closes alongside posts to correlate price moves with sentiment over longer periods |
| 4 open sources (Reddit blocked from my network) | X/Twitter (paid API), StockTwits (partner API), Reddit verified from a cloud host, Telegram channels |

### Deployment beyond a laptop
- **Web**: any Node host (Vercel, Fly, Render) with `DATABASE_URL` pointing at Turso/libsql.
- **Worker**: the same repo, run on a schedule (e.g. hourly): `pnpm ingest`. Platform failures are isolated per source and company, and recorded in `ingest_runs`.
- **Config**: secrets are environment-only. Companies live in `packages/core/src/config.ts`; moving them to a DB table is the next step for self-serve onboarding.
- **Cost control**: labelling is batched at low effort, and posts are labelled only once (idempotent). Briefings are generated once per run, not per page view.

---

## Data source notes

| Source | Access | Notes |
|---|---|---|
| Bluesky | public AppView, no auth | Unauthenticated cursor paging is refused, so the collector pages backwards with `until` and throttles requests |
| Mastodon | public hashtag timeline | One instance's federated view; low volume for finance |
| Hacker News | Algolia API | Name searches only (cashtags mean nothing there) |
| YouTube | Data API v3, API key | Recent videos per search term, plus top comments on the 15 most-discussed videos. Comments carry the video title so the LLM has context. Largest source for TTWO; mostly noise for VEON/STB, which the relevance filter removes |
| Reddit | OAuth app (client credentials) | Implemented but unverified: Reddit blocks anonymous API traffic and blocked my network from creating an app. Set the two env vars to enable it |
| Share price | Yahoo Finance chart endpoint, no key | Read live by the web app and cached for 10 minutes; not stored. Unofficial and may be delayed, so production would use a licensed feed (e.g. Polygon, Twelve Data) behind the same `getPriceSeries()` |
| Earnings & events | Company config (`events` in `config.ts`) | Free APIs don't give reliable earnings dates without a key. In the product the IR team owns its calendar, so it's client-maintained data; unannounced dates are labelled *estimated* |
| StockTwits, X | – | StockTwits blocks API access without a partner agreement; X's API is paid. Both are best-fit sources for retail investors, and the collector interface is ready for them |

## Assumptions
- **STB = Secure Trust Bank PLC (LSE: STB).** The task doesn't name the company; this is the main listing on that ticker and fits a UK IR client. If another company was meant, only `name`, `context`, `searchTerms` and `events` in `config.ts` change.
- **Low volume for STB is a finding, not a bug.** A FTSE SmallCap bank gets little open social discussion compared with a Nasdaq gaming stock. The first collection with the bare ticker (`$STB`) returned about 300 posts, and the relevance filter correctly discarded all of them (set-top boxes, Final Fantasy XIV "Stormblood", the US Surface Transportation Board). Multi-word names are now searched as exact phrases. For an IR lead, "almost no retail conversation" is itself useful: it shows room to build awareness.
- **London prices are in pence.** Yahoo quotes LSE stocks in GBp, so the dashboard shows "1,288p", not "£1,288".
