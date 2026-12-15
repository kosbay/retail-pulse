import { getJson } from "./collectors/http";

/**
 * Share price for the dashboard. Prices are read live (cached in memory for 10 minutes) rather than
 * stored by the worker: they are public, cheap to fetch and only useful when fresh.
 *
 * Provider: Yahoo Finance's public chart endpoint. It needs no key but is unofficial and may be
 * delayed or rate-limited; production would swap in a licensed feed behind this same function.
 */
export interface PricePoint { date: string; close: number }
export interface PriceSeries {
  symbol: string;
  currency: string;
  exchange: string;
  price: number;
  /** Change vs the previous trading day's close. */
  dayChange: number;
  dayChangePct: number;
  asOf: string;
  /** Daily closes, oldest first, covering about three months. */
  history: PricePoint[];
  provider: string;
}

interface YahooChart {
  chart: {
    result?: {
      meta: { currency?: string; fullExchangeName?: string; regularMarketPrice?: number; regularMarketTime?: number };
      timestamp?: number[];
      indicators: { quote: { close?: (number | null)[] }[] };
    }[];
    error?: { description?: string } | null;
  };
}

const TTL_MS = 10 * 60_000;
const cache = new Map<string, { at: number; value: Promise<PriceSeries | null> }>();

export function getPriceSeries(symbol: string): Promise<PriceSeries | null> {
  const hit = cache.get(symbol);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const value = fetchYahoo(symbol).catch((err) => {
    console.warn(`[market] ${symbol}: ${(err as Error).message}`);
    cache.delete(symbol); // don't cache failures
    return null;
  });
  cache.set(symbol, { at: Date.now(), value });
  return value;
}

async function fetchYahoo(symbol: string): Promise<PriceSeries | null> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=3mo&interval=1d`;
  // Yahoo rejects non-browser user agents.
  const data = await getJson<YahooChart>(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; retail-pulse)" } });
  const r = data.chart.result?.[0];
  if (!r?.timestamp) return null;
  const closes = r.indicators.quote[0]?.close ?? [];
  const history: PricePoint[] = [];
  r.timestamp.forEach((t, i) => {
    const c = closes[i];
    if (typeof c === "number") history.push({ date: new Date(t * 1000).toISOString().slice(0, 10), close: round(c) });
  });
  const last = history.at(-1);
  if (!last) return null;
  const price = r.meta.regularMarketPrice ?? last.close;
  const asOf = new Date((r.meta.regularMarketTime ?? Date.now() / 1000) * 1000).toISOString();
  // If the latest bar is today's session, compare with the bar before it.
  const prev = last.date === asOf.slice(0, 10) ? history.at(-2) : last;
  const base = prev?.close ?? price;
  return {
    symbol,
    currency: r.meta.currency ?? "USD",
    exchange: r.meta.fullExchangeName ?? "",
    price,
    dayChange: round(price - base),
    dayChangePct: base ? (price - base) / base : 0,
    asOf,
    history,
    provider: "Yahoo Finance (unofficial, may be delayed)",
  };
}

const round = (n: number) => Math.round(n * 100) / 100;
