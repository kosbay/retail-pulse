import type { RawPost } from "../types";
import type { Collector } from "./index";
import { getJson, htmlToText } from "./http";

interface Hit {
  objectID: string;
  created_at: string;
  author: string;
  title: string | null;
  story_title: string | null;
  story_text: string | null;
  comment_text: string | null;
  points: number | null;
  num_comments: number | null;
}

/** Hacker News via the Algolia search API. Stories and comments; no auth needed. */
export const hackernews: Collector = {
  source: "hackernews",
  enabled: () => true,
  async collect(company, since) {
    // Cashtags mean nothing on HN; search the company names only, as exact phrases.
    const terms = company.searchTerms.filter((t) => !t.startsWith("$"));
    const out = new Map<string, RawPost>();
    for (const term of terms) {
      const qs = new URLSearchParams({
        query: `"${term}"`,
        tags: "(story,comment)",
        hitsPerPage: "100",
        typoTolerance: "false",
        numericFilters: `created_at_i>${Math.floor(since.getTime() / 1000)}`,
      });
      const res = await getJson<{ hits: Hit[] }>(`https://hn.algolia.com/api/v1/search_by_date?${qs}`);
      for (const h of res.hits) {
        const body = h.comment_text ?? h.story_text ?? "";
        const title = h.title ?? (h.story_title ? `Re: ${h.story_title}` : "");
        const text = [title, htmlToText(body)].filter(Boolean).join("\n\n");
        if (!text) continue;
        out.set(h.objectID, {
          id: `${company.ticker}:hackernews:${h.objectID}`,
          ticker: company.ticker,
          source: "hackernews",
          url: `https://news.ycombinator.com/item?id=${h.objectID}`,
          author: h.author,
          text,
          createdAt: new Date(h.created_at).toISOString(),
          engagement: (h.points ?? 0) + (h.num_comments ?? 0),
        });
      }
    }
    return [...out.values()];
  },
};
