"use client";

import { useState } from "react";
import type { CompanyEvent, DayPoint, PricePoint } from "@retail-pulse/core";
import { fmtDate, fmtMoney, fmtSignedPct } from "./format";

const W = 720;
const PAD = { left: 44, right: 6 };
const FLAG_Y = 4; // event flags sit in a lane above the price panel
const PRICE = { top: 52, h: 120 };
const BARS = { top: PRICE.top + PRICE.h + 22, h: 110 };
const AXIS_Y = BARS.top + BARS.h + 16;
const H = AXIS_Y + 6;
const GAP = 1.5;

/**
 * Two panels on one date axis: share price (line) above daily conversation volume (bars stacked by sentiment).
 * Separate y-scales in separate panels, never a dual axis. One hover shows both for the same day.
 */
export function VolumeChart({ data, prices, currency, events = [] }: { data: DayPoint[]; prices?: PricePoint[]; currency?: string; events?: CompanyEvent[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const innerW = W - PAD.left - PAD.right;
  const step = innerW / data.length;
  const cx = (i: number) => PAD.left + (i + 0.5) * step;
  const barW = Math.min(16, Math.max(3, step * 0.6));
  const hasPrice = !!prices && prices.length > 1;
  // Events inside the window, placed on their day.
  const dayIndex = new Map(data.map((d, i) => [d.date, i]));
  const marks = hasPrice ? events.flatMap((e) => (dayIndex.has(e.date) ? [{ ...e, i: dayIndex.get(e.date)! }] : [])) : [];
  // Collapse what isn't needed: the flag lane without events, the price panel without prices.
  const top = !hasPrice ? PRICE.top + PRICE.h + 8 : marks.length ? 0 : PRICE.top - 24;
  const vb = { y: top, h: H - top };

  // --- price panel
  const byDate = new Map((prices ?? []).map((p) => [p.date, p.close]));
  const pts = data.map((d, i) => ({ i, close: byDate.get(d.date) })).filter((p): p is { i: number; close: number } => p.close !== undefined);
  const closes = pts.map((p) => p.close);
  const pMin = Math.min(...closes), pMax = Math.max(...closes);
  const pad = (pMax - pMin || pMax * 0.02) * 0.12;
  const lo = pMin - pad, hi = pMax + pad;
  const py = (v: number) => PRICE.top + PRICE.h - ((v - lo) / (hi - lo)) * PRICE.h;
  const line = pts.map((p, k) => `${k ? "L" : "M"}${cx(p.i).toFixed(1)},${py(p.close).toFixed(1)}`).join("");
  const area = pts.length ? `${line}L${cx(pts.at(-1)!.i)},${PRICE.top + PRICE.h}L${cx(pts[0]!.i)},${PRICE.top + PRICE.h}Z` : "";
  const priceTicks = [hi - pad, (hi + lo) / 2, lo + pad];

  // --- volume panel
  const vMax = niceMax(Math.max(4, ...data.map((d) => d.total))); // at least 4 so ticks stay whole numbers
  const vy = (v: number) => (v / vMax) * BARS.h;
  const labelEvery = Math.ceil(data.length / 6);


  const h = hover === null ? null : data[hover]!;
  const hEvents = h ? marks.filter((m) => m.date === h.date) : [];
  const hClose = h ? byDate.get(h.date) : undefined;
  const prevClose = hover !== null ? [...pts].reverse().find((p) => p.i < hover)?.close : undefined;

  return (
    <div className="chart" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 ${vb.y} ${W} ${vb.h}`} role="img" aria-label={hasPrice ? "Daily share price and post volume by sentiment" : "Daily post volume by sentiment"}>
        <defs>
          <linearGradient id="price-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--ink)" stopOpacity="0.08" />
            <stop offset="1" stopColor="var(--ink)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {hasPrice && (
          <g>
            <text x={PAD.left} y={PRICE.top - 8} className="panel-label">Share price</text>
            {priceTicks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={W - PAD.right} y1={py(t)} y2={py(t)} className="gridline" />
                <text x={PAD.left - 8} y={py(t) + 3.5} textAnchor="end" className="tick">{fmtMoney(t, currency, true)}</text>
              </g>
            ))}
            <path d={area} fill="url(#price-fill)" />
            <path d={line} className="price-line" />
            {pts.length > 0 && <circle cx={cx(pts.at(-1)!.i)} cy={py(pts.at(-1)!.close)} r="3.5" className="price-dot" />}
            {hover !== null && hClose !== undefined && <circle cx={cx(hover)} cy={py(hClose)} r="4" className="price-dot hover" />}
          </g>
        )}

        <text x={PAD.left} y={BARS.top - 6} className="panel-label">Posts per day</text>
        {[0, vMax / 2, vMax].map((t) => {
          const ty = BARS.top + BARS.h - vy(t);
          return (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={ty} y2={ty} className={t === 0 ? "axis" : "gridline"} />
              <text x={PAD.left - 8} y={ty + 3.5} textAnchor="end" className="tick">{t}</text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const x = cx(i) - barW / 2;
          let base = BARS.top + BARS.h;
          const segs = [
            { v: d.negative, c: "var(--neg)" },
            { v: d.neutral, c: "var(--neu)" },
            { v: d.positive, c: "var(--pos)" },
          ].filter((s) => s.v > 0);
          return (
            <g key={d.date} className={hover !== null && hover !== i ? "dim" : undefined}>
              {segs.map((s, j) => {
                const segH = Math.max(0, vy(s.v) - (j > 0 ? GAP : 0));
                base -= vy(s.v);
                return <path key={j} d={barPath(x, base, barW, segH, j === segs.length - 1 ? 2.5 : 0)} fill={s.c} />;
              })}
              {i % labelEvery === 0 && <text x={cx(i)} y={AXIS_Y} textAnchor="middle" className="tick">{fmtDate(d.date)}</text>}
            </g>
          );
        })}

        {marks.map((m) => {
          const x = cx(m.i);
          const label = m.kind === "earnings" ? "Results" : m.title;
          const w = label.length * 6.2 + 26;
          const right = x + w > W - PAD.right; // flip the flag left near the edge
          const fx = right ? x - w : x;
          return (
            <g key={m.date + m.title} className={`event ${m.kind}`}>
              <line x1={x} x2={x} y1={FLAG_Y + 18} y2={BARS.top + BARS.h} className="event-line" />
              <rect x={fx} y={FLAG_Y} width={w} height={18} rx={9} className="event-flag" />
              <circle cx={fx + 10} cy={FLAG_Y + 9} r={3} className="event-dot" />
              <text x={fx + 18} y={FLAG_Y + 12.5} className="event-text">{label}</text>
            </g>
          );
        })}

        {hover !== null && <line x1={cx(hover)} x2={cx(hover)} y1={hasPrice ? PRICE.top : BARS.top} y2={BARS.top + BARS.h} className="crosshair" />}
        {data.map((d, i) => (
          <rect key={d.date} x={PAD.left + i * step} y={vb.y} width={step} height={vb.h} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
      </svg>

      {h && hover !== null && (
        <div className={`tooltip${hover > data.length * 0.7 ? " left" : ""}`} style={{ left: `${(cx(hover) / W) * 100}%` }} role="status">
          <div className="tooltip-title">{fmtDate(h.date)}</div>
          {hEvents.map((e) => (
            <div key={e.title} className="tooltip-event">{e.kind === "earnings" ? "Earnings: " : ""}{e.title}{e.note ? <span> · {e.note}</span> : null}</div>
          ))}
          {hasPrice && (
            <div className="tooltip-row price">
              Close
              <b>
                {hClose !== undefined ? fmtMoney(hClose, currency) : "No trading"}
                {hClose !== undefined && prevClose !== undefined && (
                  <span className={hClose >= prevClose ? "up" : "down"}> {fmtSignedPct((hClose - prevClose) / prevClose)}</span>
                )}
              </b>
            </div>
          )}
          <div className="tooltip-row">Posts<b>{h.total}</b></div>
          <div className="tooltip-row"><i style={{ background: "var(--pos)" }} />Positive<b>{h.positive}</b></div>
          <div className="tooltip-row"><i style={{ background: "var(--neu)" }} />Neutral<b>{h.neutral}</b></div>
          <div className="tooltip-row"><i style={{ background: "var(--neg)" }} />Negative<b>{h.negative}</b></div>
        </div>
      )}
    </div>
  );
}

/** Rect with only the top corners rounded. */
function barPath(x: number, yTop: number, w: number, h: number, r: number) {
  if (h <= 0) return "";
  const rr = Math.min(r, w / 2, h);
  return `M${x},${yTop + h}V${yTop + rr}Q${x},${yTop} ${x + rr},${yTop}H${x + w - rr}Q${x + w},${yTop} ${x + w},${yTop + rr}V${yTop + h}Z`;
}

function niceMax(v: number) {
  const pow = 10 ** Math.floor(Math.log10(v));
  const nice = [1, 2, 3, 4, 5, 6, 8, 10].find((x) => v / pow <= x) ?? 10;
  return nice * pow;
}
