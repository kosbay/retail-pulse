import Link from "next/link";
import { notFound } from "next/navigation";
import { COMPANIES, getBriefing, getCompany, getDashboard, getOverview, getPriceSeries, SOURCE_LABEL, type Source } from "@retail-pulse/core";
import { AskPanel } from "@/components/AskPanel";
import { BriefingCard } from "@/components/BriefingCard";
import { PostItem } from "@/components/PostItem";
import { Sidebar } from "@/components/Sidebar";
import { Sparkline } from "@/components/Sparkline";
import { VolumeChart } from "@/components/VolumeChart";
import { fmtAgo, fmtDate, fmtDateTime, fmtInt, fmtMoney, fmtNet, fmtPct, fmtSignedPct, netClass } from "@/components/format";
import { Database, External } from "@/components/icons";

export const dynamic = "force-dynamic";

function Delta({ now, before, kind }: { now: number; before: number | null; kind: "pct" | "pts" }) {
  if (before === null || (kind === "pct" && before === 0)) return <span className="delta flat">No prior period</span>;
  const change = kind === "pct" ? (now - before) / before : now - before;
  const cls = change > 0.005 ? "up" : change < -0.005 ? "down" : "flat";
  const arrow = cls === "up" ? "↑" : cls === "down" ? "↓" : "→";
  const label = kind === "pct" ? fmtPct(Math.abs(change)) : `${Math.round(Math.abs(change) * 100)} pts`;
  return <span className={`delta ${cls}`}>{arrow} {label} <span className="muted">vs prior period</span></span>;
}

export default async function CompanyPage({
  params,
  searchParams,
}: {
  params: Promise<{ ticker: string }>;
  searchParams: Promise<{ days?: string }>;
}) {
  const { ticker } = await params;
  const company = getCompany(ticker);
  if (!company) notFound();
  const days = (await searchParams).days === "7" ? 7 : 30;
  const [dash, briefing, overview, price] = await Promise.all([
    getDashboard(company.ticker, days),
    getBriefing(company.ticker),
    getOverview(COMPANIES.map((c) => c.ticker), days),
    company.priceSymbol ? getPriceSeries(company.priceSymbol) : Promise.resolve(null),
  ]);
  const { sentiment, total } = dash;
  const dailyNet = dash.daily.map((d) => (d.total ? (d.positive - d.negative) / d.total : 0));
  // Price change over the selected window: last close before the window vs the latest price.
  const windowStart = dash.daily[0]?.date ?? "";
  const windowPrices = price?.history.filter((p) => p.date >= windowStart) ?? [];
  const basePrice = price ? ([...price.history].reverse().find((p) => p.date < windowStart)?.close ?? windowPrices[0]?.close) : undefined;
  const windowChange = price && basePrice ? (price.price - basePrice) / basePrice : null;
  // Earnings context: the last reported results (with the price move and conversation since) and the next date.
  const today = new Date().toISOString().slice(0, 10);
  const events = [...(company.events ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  const lastResults = events.filter((e) => e.kind === "earnings" && e.date <= today).at(-1);
  const nextResults = events.find((e) => e.kind === "earnings" && e.date > today);
  // Results released after the close move the price the next session, so measure from that day's close.
  const reactionBase = lastResults && price
    ? (lastResults.note?.includes("after market close")
        ? price.history.filter((p) => p.date <= lastResults.date).at(-1)
        : price.history.filter((p) => p.date < lastResults.date).at(-1))
    : undefined;
  const sinceResults = reactionBase && price ? (price.price - reactionBase.close) / reactionBase.close : null;
  const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
  const sources = Object.entries(dash.bySource).sort((a, b) => b[1] - a[1]) as [Source, number][];

  return (
    <div className="app">
      <Sidebar companies={COMPANIES} active={company.ticker} days={days} overview={overview} />

      <div className="main">
        <header className="page-head">
          <div className="title-row">
            <span className="monogram lg" aria-hidden>{company.ticker.slice(0, 2)}</span>
            <div>
              <h1>{company.name}</h1>
              <p className="sub">
                <span className="ticker-tag">{company.exchange}: {company.ticker}</span>
                Retail investor conversation
                {dash.pipeline.lastRun && <> · updated {fmtAgo(dash.pipeline.lastRun)}</>}
              </p>
            </div>
            <div className="spacer" />
            {price && (
              <div className="quote" title={`${price.provider}. As of ${fmtDateTime(price.asOf)}`}>
                <span className="quote-price">{fmtMoney(price.price, price.currency)}</span>
                <span className={`quote-change ${price.dayChange >= 0 ? "up" : "down"}`}>
                  {price.dayChange >= 0 ? "+" : "−"}{Math.abs(price.dayChange).toFixed(2)} ({fmtSignedPct(price.dayChangePct)}) <span className="muted">1D</span>
                </span>
              </div>
            )}
            <nav className="segmented" aria-label="Time window">
              {[7, 30].map((d) => (
                <Link key={d} href={`/c/${company.ticker}?days=${d}`} aria-current={d === days ? "true" : undefined}>Last {d} days</Link>
              ))}
            </nav>
          </div>
        </header>

        <section className="kpis" aria-label="Key numbers">
          <div className="kpi">
            <div className="kpi-label">Relevant posts</div>
            <div className="kpi-row">
              <div className="kpi-value">{fmtInt(total)}</div>
              {total > 0 && <Sparkline values={dash.daily.map((d) => d.total)} label="Daily relevant posts" />}
            </div>
            <Delta now={total} before={dash.previousTotal} kind="pct" />
          </div>
          <div className="kpi">
            <div className="kpi-label">Net sentiment <span className="hint" title="Share of positive posts minus share of negative posts, from −100 to +100">?</span></div>
            <div className="kpi-row">
              <div className="kpi-value"><span className={`net-dot lg ${netClass(dash.netSentiment)}`} />{total ? fmtNet(dash.netSentiment) : "–"}</div>
              {total > 0 && <Sparkline values={dailyNet} label="Daily net sentiment" />}
            </div>
            <Delta now={dash.netSentiment} before={dash.previousNetSentiment} kind="pts" />
          </div>
          <div className="kpi">
            <div className="kpi-label">Sentiment mix</div>
            <div className="mix">
              {total > 0 ? (
                <>
                  <div className="sentbar" aria-hidden>
                    <div className="p" style={{ flexGrow: sentiment.positive }} />
                    <div className="u" style={{ flexGrow: sentiment.neutral }} />
                    <div className="n" style={{ flexGrow: sentiment.negative }} />
                  </div>
                  <div className="mix-legend">
                    <span><i className="pos" />{fmtPct(sentiment.positive / total)} positive</span>
                    <span><i className="neu" />{fmtPct(sentiment.neutral / total)} neutral</span>
                    <span><i className="neg" />{fmtPct(sentiment.negative / total)} negative</span>
                  </div>
                </>
              ) : <span className="muted small">No labelled posts yet</span>}
            </div>
          </div>
          <div className="kpi">
            <div className="kpi-label">Investor questions</div>
            <div className="kpi-value">{fmtInt(dash.questionCount)}</div>
            <span className="delta flat">{sources.length ? sources.map(([s, n]) => `${SOURCE_LABEL[s]} ${n}`).join(" · ") : "No sources yet"}</span>
          </div>
        </section>

        <div className="grid">
          <div className="col">

            <section className="card">
              <div className="card-head">
                <div className="card-head-text">
                  <h2>{price ? "Share price & conversation" : "Volume & sentiment"}</h2>
                  {price && windowChange !== null && (
                    <span className="meta">
                      Price <b className={windowChange >= 0 ? "up" : "down"}>{fmtSignedPct(windowChange)}</b> over {days} days
                      {" · "}{fmtInt(total)} {total === 1 ? "post" : "posts"} · {price.provider}
                    </span>
                  )}
                </div>
                <span className="legend" aria-label="Legend">
                  <span><i className="pos" />Positive</span>
                  <span><i className="neu" />Neutral</span>
                  <span><i className="neg" />Negative</span>
                </span>
              </div>
              {(lastResults || nextResults) && (
                <div className="events-strip">
                  {lastResults && (
                    <div className="ev">
                      <span className="ev-label">Last results</span>
                      <span className="ev-title">
                        {lastResults.url ? <a href={lastResults.url} target="_blank" rel="noreferrer">{lastResults.title}</a> : lastResults.title}
                        {" · "}{fmtDate(lastResults.date)}
                      </span>
                      <span className="ev-meta">
                        {daysBetween(lastResults.date, today)} days ago
                        {sinceResults !== null && <> · price <b className={sinceResults >= 0 ? "up" : "down"}>{fmtSignedPct(sinceResults)}</b> since</>}
                      </span>
                    </div>
                  )}
                  {nextResults && (
                    <div className="ev">
                      <span className="ev-label">Next results</span>
                      <span className="ev-title">
                        {nextResults.title} · {nextResults.status === "estimated" ? "~" : ""}{fmtDate(nextResults.date)}
                        {nextResults.status === "estimated" && <span className="est" title={nextResults.note}>estimated</span>}
                      </span>
                      <span className="ev-meta">in {daysBetween(today, nextResults.date)} days{nextResults.status === "estimated" && nextResults.note ? ` · ${nextResults.note}` : ""}</span>
                    </div>
                  )}
                </div>
              )}
              {total > 0 || windowPrices.length > 1 ? <VolumeChart data={dash.daily} prices={windowPrices} currency={price?.currency} events={events} /> : <EmptyData pending={dash.pipeline.pending} allFiltered={dash.pipeline.collected > 0 && dash.pipeline.filteredOut === dash.pipeline.collected} />}
            </section>

            <BriefingCard briefing={briefing} pending={dash.pipeline.pending} collected={dash.pipeline.collected} filteredOut={dash.pipeline.filteredOut} />

            {dash.topics.length > 0 && (
              <section className="card">
                <div className="card-head">
                  <h2>Topics</h2>
                  <span className="meta">Bar length = share of posts, split by sentiment</span>
                </div>
                <div className="topics" role="table" aria-label="Topics">
                  <div className="topic-row head" role="row">
                    <span role="columnheader">Topic</span>
                    <span role="columnheader">Posts</span>
                    <span role="columnheader">Share &amp; sentiment</span>
                    <span role="columnheader" className="num">Net</span>
                  </div>
                  {dash.topics.map((t) => {
                    const ex = t.examples[0];
                    return (
                      <div className="topic-row" role="row" key={t.topic}>
                        <span className="topic-name" role="cell">
                          {t.topic}
                          {ex && (
                            <a className="topic-example" href={ex.url} target="_blank" rel="noreferrer" title={ex.text}>
                              “{ex.text.replace(/\s+/g, " ").slice(0, 90)}{ex.text.length > 90 ? "…" : ""}”<External size={11} />
                            </a>
                          )}
                        </span>
                        <span role="cell" className="num">{fmtInt(t.count)}</span>
                        <span role="cell" className="share-cell" title={`${fmtPct(t.share)} of posts · ${t.split.positive} positive, ${t.split.neutral} neutral, ${t.split.negative} negative`}>
                          <span className="share" style={{ width: `${Math.max(4, (t.share / dash.topics[0]!.share) * 100)}%` }}>
                            <i className="pos" style={{ flexGrow: t.split.positive }} />
                            <i className="neu" style={{ flexGrow: t.split.neutral }} />
                            <i className="neg" style={{ flexGrow: t.split.negative }} />
                          </span>
                          <span className="share-pct">{fmtPct(t.share)}</span>
                        </span>
                        <span role="cell" className="num net"><span className={`net-dot ${netClass(t.net)}`} />{fmtNet(t.net)}</span>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {(dash.questions.length > 0 || dash.topPosts.length > 0) && (
              <div className="post-cols">
                {dash.questions.length > 0 && (
                  <section className="card">
                    <div className="card-head"><h2>Questions from investors</h2><span className="meta">Most engaged first</span></div>
                    <div className="posts">{dash.questions.map((p) => <PostItem key={p.id} post={p} />)}</div>
                  </section>
                )}
                {dash.topPosts.length > 0 && (
                  <section className="card">
                    <div className="card-head"><h2>Most engaged posts</h2></div>
                    <div className="posts">{dash.topPosts.map((p) => <PostItem key={p.id} post={p} />)}</div>
                  </section>
                )}
              </div>
            )}
          </div>

          <aside className="rail">
            <AskPanel ticker={company.ticker} companyName={company.name} days={days} />
            <section className="pipeline">
              <div className="pipeline-head"><Database size={14} />Data pipeline</div>
              <dl>
                <dt>Collected (all time)</dt><dd>{fmtInt(dash.pipeline.collected)}</dd>
                <dt>Filtered out as off-topic</dt><dd>{fmtInt(dash.pipeline.filteredOut)}</dd>
                <dt>Awaiting AI labelling</dt><dd>{fmtInt(dash.pipeline.pending)}</dd>
                <dt>Last collection</dt><dd>{dash.pipeline.lastRun ? fmtDateTime(dash.pipeline.lastRun) : "Never"}</dd>
              </dl>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}

function EmptyData({ pending, allFiltered }: { pending: number; allFiltered: boolean }) {
  return (
    <div className="empty">
      <h3>No labelled posts in this window yet</h3>
      <p>
        {pending > 0
          ? <>{pending} collected posts are waiting for AI labelling. Run <code>pnpm ingest</code> with an Anthropic API key configured.</>
          : allFiltered
            ? <>Every collected post was judged off-topic by the AI relevance filter.</>
            : <>Run <code>pnpm ingest</code> to collect and label posts.</>}
      </p>
    </div>
  );
}
