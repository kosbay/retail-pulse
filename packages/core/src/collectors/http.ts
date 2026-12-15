import { env } from "../env";

export class HttpError extends Error {
  constructor(public status: number, url: string) {
    super(`HTTP ${status} for ${new URL(url).host}${new URL(url).pathname}`);
  }
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * fetch + JSON with a timeout, an identifying User-Agent and one retry on 429/5xx.
 * `retryOn` adds platform-specific throttling statuses (Bluesky answers bursts with 403).
 */
export async function getJson<T>(url: string, init: RequestInit & { retryOn?: number[] } = {}, attempt = 0): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "user-agent": env("HTTP_USER_AGENT", "retail-pulse/0.1"), accept: "application/json", ...init.headers },
    signal: AbortSignal.timeout(15_000),
  });
  const retryable = res.status === 429 || res.status >= 500 || (init.retryOn ?? []).includes(res.status);
  if (retryable && attempt === 0) {
    const wait = Number(res.headers.get("retry-after")) || 5;
    await sleep(Math.min(wait, 30) * 1000);
    return getJson<T>(url, init, 1);
  }
  if (!res.ok) throw new HttpError(res.status, url);
  return (await res.json()) as T;
}

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&#x27;": "'", "&#x2F;": "/", "&nbsp;": " " };

/** Mastodon and HN return HTML; we store plain text. */
export function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot|nbsp|#39|#x27|#x2F);/g, (m) => ENTITIES[m] ?? m)
    .trim();
}
