import { env } from "../env";
import type { RawPost } from "../types";
import type { Collector } from "./index";
import { getJson, htmlToText } from "./http";

interface Status {
  id: string;
  url: string | null;
  uri: string;
  created_at: string;
  content: string;
  account: { acct: string };
  favourites_count: number;
  reblogs_count: number;
  replies_count: number;
}

const PAGES_PER_TAG = 3;

/** Mastodon public hashtag timeline (one instance's federated view). No auth needed. */
export const mastodon: Collector = {
  source: "mastodon",
  enabled: () => true,
  async collect(company, since) {
    const base = env("MASTODON_BASE_URL", "https://mastodon.social");
    const out = new Map<string, RawPost>();
    for (const tag of company.hashtags) {
      let maxId: string | undefined;
      for (let page = 0; page < PAGES_PER_TAG; page++) {
        const qs = new URLSearchParams({ limit: "40" });
        if (maxId) qs.set("max_id", maxId);
        const statuses = await getJson<Status[]>(`${base}/api/v1/timelines/tag/${encodeURIComponent(tag)}?${qs}`);
        if (statuses.length === 0) break;
        let reachedSince = false;
        for (const s of statuses) {
          if (new Date(s.created_at) < since) { reachedSince = true; continue; }
          out.set(s.uri, {
            id: `${company.ticker}:mastodon:${s.uri}`,
            ticker: company.ticker,
            source: "mastodon",
            url: s.url ?? s.uri,
            author: s.account.acct,
            text: htmlToText(s.content),
            createdAt: new Date(s.created_at).toISOString(),
            engagement: s.favourites_count + s.reblogs_count + s.replies_count,
          });
        }
        maxId = statuses.at(-1)!.id;
        if (reachedSince) break;
      }
    }
    return [...out.values()].filter((p) => p.text.length > 0);
  },
};
