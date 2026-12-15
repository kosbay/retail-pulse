"use client";

import { useRef, useState } from "react";
import type { AskEvent, AskSource } from "@retail-pulse/core";
import { Send, Sparkle, Stop } from "./icons";

const SUGGESTIONS = [
  "What are investors most worried about?",
  "What changed in the conversation this week?",
  "Which questions should we address in our next update?",
];

type Status = "idle" | "streaming" | "done" | "error";

/** Renders the answer's light markdown (paragraphs, bullets, **bold**) and turns [n] into source links. No HTML injection. */
function Answer({ text, sources }: { text: string; sources: AskSource[] }) {
  const byN = new Map(sources.map((s) => [s.n, s]));
  const inline = (line: string, key: string) =>
    line.split(/(\*\*[^*]+\*\*|\[\d+\])/g).map((part, i) => {
      const cite = part.match(/^\[(\d+)\]$/);
      if (cite) {
        const s = byN.get(Number(cite[1]));
        return s ? (
          <a key={`${key}-${i}`} className="cite" href={s.url} target="_blank" rel="noreferrer" title={`${s.author}: ${s.text}`}>{s.n}</a>
        ) : null; // drop citations to posts that weren't provided
      }
      if (part.startsWith("**") && part.endsWith("**")) return <strong key={`${key}-${i}`}>{part.slice(2, -2)}</strong>;
      return part;
    });

  const blocks: React.ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length) blocks.push(<ul key={`ul-${blocks.length}`}>{bullets.map((b, i) => <li key={i}>{inline(b, `li-${blocks.length}-${i}`)}</li>)}</ul>);
    bullets = [];
  };
  for (const line of text.split("\n")) {
    const bullet = line.match(/^\s*[-*•]\s+(.*)/);
    if (bullet) bullets.push(bullet[1]!);
    else {
      flush();
      if (line.trim()) blocks.push(<p key={`p-${blocks.length}`}>{inline(line, `p-${blocks.length}`)}</p>);
    }
  }
  flush();
  return <>{blocks}</>;
}

export function AskPanel({ ticker, companyName, days }: { ticker: string; companyName: string; days: number }) {
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState("");
  const [answer, setAnswer] = useState("");
  const [sources, setSources] = useState<AskSource[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [model, setModel] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  async function submit(q: string) {
    const trimmed = q.trim();
    if (trimmed.length < 3 || status === "streaming") return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setAsked(trimmed);
    setQuestion("");
    setAnswer("");
    setSources([]);
    setError(null);
    setModel(null);
    setStatus("streaming");

    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ticker, question: trimmed, days }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `Request failed (${res.status})`);
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let failed = false;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line) as AskEvent;
          if (ev.type === "sources") setSources(ev.sources);
          else if (ev.type === "delta") setAnswer((a) => a + ev.text);
          else if (ev.type === "done") setModel(ev.model);
          else if (ev.type === "error") { setError(ev.message); failed = true; }
        }
      }
      setStatus(failed ? "error" : "done");
    } catch (err) {
      if (ctrl.signal.aborted) { setStatus("idle"); return; }
      setError((err as Error).message);
      setStatus("error");
    }
  }

  const active = Boolean(asked);
  return (
    <section className="card ask" aria-labelledby="ask-title">
      <div className="ask-head">
        <div className="ai-label" id="ask-title"><Sparkle size={14} />Ask AI</div>
        <span className="meta">about {companyName}, last {days} days</span>
      </div>

      <div className="ask-body" aria-live="polite">
        {!active && (
          <div className="ask-intro">
            <p>Ask anything about what retail investors are saying. Answers use only the collected posts and cite them.</p>
            <div className="suggestions">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" className="suggestion" onClick={() => submit(s)}>{s}<span aria-hidden>→</span></button>
              ))}
            </div>
          </div>
        )}
        {asked && <div className="bubble">{asked}</div>}
        {(answer || status === "streaming") && (
          <div className="answer">
            {!answer && <span className="thinking">Reading {sources.length || "the"} posts…</span>}
            <Answer text={answer} sources={sources} />
            {status === "streaming" && answer && <span className="caret" />}
          </div>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        {status === "done" && sources.length > 0 && (
          <details className="sources">
            <summary>{sources.length} posts given to the model{model ? ` · ${model}` : ""}</summary>
            <ol>
              {sources.map((s) => (
                <li key={s.n}>
                  <a href={s.url} target="_blank" rel="noreferrer">{s.author}</a>: {s.text.slice(0, 160)}{s.text.length > 160 ? "…" : ""}
                </li>
              ))}
            </ol>
          </details>
        )}
      </div>

      <form className="ask-form" onSubmit={(e) => { e.preventDefault(); submit(question); }}>
        <label htmlFor="q" className="sr-only">Question</label>
        <textarea
          id="q"
          rows={2}
          value={question}
          maxLength={500}
          placeholder={`Ask about ${companyName}…`}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(question); } }}
        />
        {status === "streaming" ? (
          <button type="button" className="icon-btn" onClick={() => abortRef.current?.abort()} aria-label="Stop"><Stop /></button>
        ) : (
          <button type="submit" className="icon-btn" disabled={question.trim().length < 3} aria-label="Ask"><Send /></button>
        )}
      </form>
      <p className="disclaimer">AI-generated from public social posts. May be incomplete; not investment advice.</p>
    </section>
  );
}
