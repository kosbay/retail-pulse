import { env } from "../env";
import type { RawPost } from "../types";
import type { Collector } from "./index";
import { getJson } from "./http";

interface Listing {
  data: {
    children: {
      data: {
        id: string;
        title: string;
        selftext: string;
        author: string;
        created_utc: number;
        score: number;
        num_comments: number;
        permalink: string;
        subreddit_name_prefixed: string;
      };
    }[];
  };
}

let token: { value: string; expires: number } | undefined;

/** App-only OAuth (client credentials). Reddit blocks anonymous API traffic. */
async function accessToken(): Promise<string> {
  if (token && token.expires > Date.now() + 60_000) return token.value;
  const basic = Buffer.from(`${env("REDDIT_CLIENT_ID")}:${env("REDDIT_CLIENT_SECRET")}`).toString("base64");
  const res = await getJson<{ access_token: string; expires_in: number }>("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    headers: { authorization: `Basic ${basic}`, "content-type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  token = { value: res.access_token, expires: Date.now() + res.expires_in * 1000 };
  return token.value;
}

/** Reddit search (posts). Optional: only enabled when credentials are configured. */
export const reddit: Collector = {
  source: "reddit",
  enabled: () => Boolean(env("REDDIT_CLIENT_ID") && env("REDDIT_CLIENT_SECRET")),
  async collect(company, since) {
    const auth = { authorization: `Bearer ${await accessToken()}` };
    const out = new Map<string, RawPost>();
    for (const term of company.searchTerms) {
      const qs = new URLSearchParams({ q: term, sort: "new", t: "month", limit: "100", type: "link" });
      const res = await getJson<Listing>(`https://oauth.reddit.com/search?${qs}`, { headers: auth });
      for (const { data: d } of res.data.children) {
        const createdAt = new Date(d.created_utc * 1000);
        if (createdAt < since) continue;
        out.set(d.id, {
          id: `${company.ticker}:reddit:${d.id}`,
          ticker: company.ticker,
          source: "reddit",
          url: `https://www.reddit.com${d.permalink}`,
          author: `u/${d.author} · ${d.subreddit_name_prefixed}`,
          text: [d.title, d.selftext].filter(Boolean).join("\n\n").slice(0, 4000),
          createdAt: createdAt.toISOString(),
          engagement: d.score + d.num_comments,
        });
      }
    }
    return [...out.values()];
  },
};
