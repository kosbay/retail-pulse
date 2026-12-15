import type { RawPost } from "../types";
import type { Collector } from "./index";
import { getJson, sleep } from "./http";

interface SearchResponse {
  posts: {
    uri: string;
    author: { handle: string };
    record: { text?: string; createdAt?: string };
    likeCount?: number;
    repostCount?: number;
    replyCount?: number;
    indexedAt: string;
  }[];
}

const PAGES_PER_TERM = 3;
/** The public AppView throttles bursts (with a 403), so space requests out. */
const REQUEST_GAP_MS = 1200;

/** Bluesky public AppView search. No auth needed; paginated with a cursor. */
export const bluesky: Collector = {
  source: "bluesky",
  enabled: () => true,
  async collect(company, since) {
    const out = new Map<string, RawPost>();
    const toPost = (p: SearchResponse["posts"][number]): RawPost => {
      const rkey = p.uri.split("/").pop()!;
      return {
        id: `${company.ticker}:bluesky:${p.uri}`,
        ticker: company.ticker,
        source: "bluesky",
        url: `https://bsky.app/profile/${p.author.handle}/post/${rkey}`,
        author: p.author.handle,
        text: p.record.text ?? "",
        createdAt: new Date(p.record.createdAt ?? p.indexedAt).toISOString(),
        engagement: (p.likeCount ?? 0) + (p.repostCount ?? 0) + (p.replyCount ?? 0),
      };
    };

    for (const term of company.searchTerms) {
      // Multi-word names are searched as an exact phrase; unquoted, Bluesky matches the words anywhere
      // ("secure" + "trust" + "bank" returns generic banking posts).
      const q = term.includes(" ") ? `"${term}"` : term;
      // Unauthenticated cursor paging is refused (403), so page backwards in time with `until`.
      let until: string | undefined;
      for (let page = 0; page < PAGES_PER_TERM; page++) {
        const qs = new URLSearchParams({ q, sort: "latest", limit: "100", since: since.toISOString() });
        if (until) qs.set("until", until);
        await sleep(REQUEST_GAP_MS);
        const res = await getJson<SearchResponse>(`https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?${qs}`, { retryOn: [403] });
        for (const p of res.posts) if (p.record.text) out.set(p.uri, toPost(p));
        if (res.posts.length < 100) break;
        const oldest = res.posts.map((p) => p.record.createdAt ?? p.indexedAt).sort()[0]!;
        if (oldest === until) break;
        until = oldest;
      }
    }
    return [...out.values()];
  },
};
