import type { Briefing } from "@retail-pulse/core";
import { fmtDateTime } from "./format";
import { Sparkle } from "./icons";

function Cites({ refs, sources }: { refs: string[]; sources: Briefing["sources"] }) {
  const valid = refs.filter((r) => sources[r]);
  if (!valid.length) return null;
  const items = valid.slice(0, MAX_CITES);
  const more = valid.length - items.length;
  return (
    <span className="cites">
      {items.map((r) => {
        const s = sources[r]!;
        return (
          <a key={r} className="cite" href={s.url} target="_blank" rel="noreferrer" title={`${s.author}: ${s.text}`} aria-label={`Source ${r.slice(1)}: post by ${s.author}`}>
            {r.slice(1)}
          </a>
        );
      })}
      {more > 0 && <span className="cite more" title={`${more} more source posts`}>+{more}</span>}
    </span>
  );
}

const MAX_CITES = 4;

/** The model sometimes writes refs inline, e.g. "(P2, P4)". Turn those into citation chips. */
function WithRefs({ text, sources }: { text: string; sources: Briefing["sources"] }) {
  return text.split(/\s*\(((?:P\d+)(?:\s*,\s*P\d+)*)\)/g).map((part, i) =>
    i % 2 === 1 ? <Cites key={i} refs={part.split(/\s*,\s*/)} sources={sources} /> : part,
  );
}

const SENT_LABEL = { positive: "Positive", mixed: "Mixed", negative: "Negative" } as const;

export function BriefingCard({ briefing, pending, collected, filteredOut }: { briefing: Briefing | null; pending: number; collected: number; filteredOut: number }) {
  if (!briefing) {
    return (
      <section className="card briefing">
        <div className="ai-label"><Sparkle size={14} />AI briefing</div>
        <div className="empty">
          <h3>No briefing yet</h3>
          <p>
            {pending > 0 ? (
              <>{pending} collected posts are waiting for AI labelling. Briefings are written after labelling: run <code>pnpm ingest</code> with an Anthropic API key configured.</>
            ) : collected > 0 && filteredOut === collected ? (
              <>All {collected} collected posts were judged off-topic for this company, so there is nothing to summarise. Check the company&apos;s search terms in the config.</>
            ) : (
              <>Briefings are written by the worker after posts are labelled. Run <code>pnpm ingest</code>.</>
            )}
          </p>
        </div>
      </section>
    );
  }
  const { body, sources } = briefing;
  return (
    <section className="card briefing" aria-labelledby="briefing-title">
      <div className="briefing-top">
        <div className="ai-label"><Sparkle size={14} />AI briefing · last {briefing.windowDays} days</div>
        <span className="meta">Generated {fmtDateTime(briefing.generatedAt)}</span>
      </div>
      <h2 id="briefing-title" className="briefing-headline">{body.headline}</h2>
      <p className="briefing-summary"><WithRefs text={body.summary} sources={sources} /></p>

      {body.themes.length > 0 && (
        <>
          <h3 className="section-label">What people are talking about</h3>
          <div className="themes">
            {body.themes.map((t) => (
              <div className="theme" key={t.title}>
                <span className={`theme-sent ${t.sentiment}`}><span className={`net-dot ${t.sentiment === "positive" ? "pos" : t.sentiment === "negative" ? "neg" : "mix"}`} />{SENT_LABEL[t.sentiment]}</span>
                <h4>{t.title}</h4>
                <p><WithRefs text={t.detail} sources={sources} /><Cites refs={t.refs} sources={sources} /></p>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="briefing-cols">
        {body.concerns.length > 0 && (
          <div>
            <h3 className="section-label">Concerns &amp; misconceptions</h3>
            <ul className="blist">
              {body.concerns.map((c) => <li key={c.text}>{c.text}<Cites refs={c.refs} sources={sources} /></li>)}
            </ul>
          </div>
        )}
        {body.questions.length > 0 && (
          <div>
            <h3 className="section-label">Questions investors are asking</h3>
            <ul className="blist">
              {body.questions.map((q) => <li key={q.text}>{q.text}<Cites refs={q.refs} sources={sources} /></li>)}
            </ul>
          </div>
        )}
      </div>

      {body.actions.length > 0 && (
        <div className="actions">
          <h3 className="section-label">Suggested next steps for IR</h3>
          <ol>
            {body.actions.map((a, i) => <li key={a}><span className="step">{i + 1}</span>{a}</li>)}
          </ol>
        </div>
      )}

      <p className="footnote">
        {body.caveats.replace(/\.\s*$/, "")}. Numbered chips link to the source posts. Written by {briefing.model} from public posts; not investment advice.
      </p>
    </section>
  );
}
