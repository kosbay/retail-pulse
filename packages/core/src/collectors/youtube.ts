import { env } from "../env";
import type { RawPost } from "../types";
import type { Collector } from "./index";
import { getJson, htmlToText, HttpError } from "./http";

/**
 * YouTube Data API v3: recent videos that mention the company, plus their comments. Retail investors
 * talk about stocks heavily in YouTube comments, and the API is free with a key (10,000 quota units/day).
 *
 * Quota per company: one search per term (100 units each) + one videos.list (1) + one commentThreads
 * call per video (1 each), so roughly 3 terms × 3 companies ≈ 1,000 units a run.
 */
const API = "https://www.googleapis.com/youtube/v3";
const VIDEOS_WITH_COMMENTS = 15;
const COMMENTS_PER_VIDEO = 50;

interface SearchRes { items: { id: { videoId?: string } }[] }
interface VideosRes {
  items: {
    id: string;
    snippet: { title: string; description: string; channelTitle: string; publishedAt: string };
    statistics: { viewCount?: string; likeCount?: string; commentCount?: string };
  }[];
}
interface CommentsRes {
  items: {
    id: string;
    snippet: {
      totalReplyCount: number;
      topLevelComment: { snippet: { textDisplay: string; authorDisplayName: string; likeCount: number; publishedAt: string } };
    };
  }[];
}

const num = (s?: string) => Number(s ?? 0) || 0;

export const youtube: Collector = {
  source: "youtube",
  enabled: () => Boolean(env("YOUTUBE_API_KEY")),
  async collect(company, since) {
    const key = env("YOUTUBE_API_KEY");
    const ids = new Set<string>();
    for (const term of company.searchTerms) {
      const qs = new URLSearchParams({
        key, part: "id", type: "video", order: "date", maxResults: "50",
        q: term.includes(" ") ? `"${term}"` : term,
        publishedAfter: since.toISOString(),
      });
      const res = await getJson<SearchRes>(`${API}/search?${qs}`);
      for (const it of res.items) if (it.id.videoId) ids.add(it.id.videoId);
    }
    if (!ids.size) return [];

    const videos: VideosRes["items"] = [];
    const all = [...ids];
    for (let i = 0; i < all.length; i += 50) {
      const qs = new URLSearchParams({ key, part: "snippet,statistics", id: all.slice(i, i + 50).join(",") });
      videos.push(...(await getJson<VideosRes>(`${API}/videos?${qs}`)).items);
    }

    const out: RawPost[] = [];
    for (const v of videos) {
      out.push({
        id: `${company.ticker}:youtube:${v.id}`,
        ticker: company.ticker,
        source: "youtube",
        url: `https://www.youtube.com/watch?v=${v.id}`,
        author: v.snippet.channelTitle,
        text: [v.snippet.title, v.snippet.description.slice(0, 1500)].filter(Boolean).join("\n\n"),
        createdAt: v.snippet.publishedAt,
        // Views dwarf every other platform's numbers, so count likes + comments, like the other sources.
        engagement: num(v.statistics.likeCount) + num(v.statistics.commentCount),
      });
    }

    // Comments are where viewers (often retail holders) react; read them on the most-discussed videos.
    const discussed = videos
      .filter((v) => num(v.statistics.commentCount) > 0)
      .sort((a, b) => num(b.statistics.commentCount) - num(a.statistics.commentCount))
      .slice(0, VIDEOS_WITH_COMMENTS);
    for (const v of discussed) {
      const qs = new URLSearchParams({ key, part: "snippet", videoId: v.id, order: "relevance", maxResults: String(COMMENTS_PER_VIDEO), textFormat: "plainText" });
      let res: CommentsRes;
      try {
        res = await getJson<CommentsRes>(`${API}/commentThreads?${qs}`);
      } catch (err) {
        if (err instanceof HttpError && err.status === 403) continue; // comments disabled on this video
        throw err;
      }
      for (const c of res.items) {
        const s = c.snippet.topLevelComment.snippet;
        if (new Date(s.publishedAt) < since) continue;
        out.push({
          id: `${company.ticker}:youtube:${c.id}`,
          ticker: company.ticker,
          source: "youtube",
          url: `https://www.youtube.com/watch?v=${v.id}&lc=${c.id}`,
          author: `${s.authorDisplayName} · on "${v.snippet.title.slice(0, 60)}"`,
          // The video title gives the LLM the context a bare comment ("this is going to 50") lacks.
          text: `Re: ${v.snippet.title}\n\n${htmlToText(s.textDisplay)}`.slice(0, 4000),
          createdAt: s.publishedAt,
          engagement: s.likeCount + c.snippet.totalReplyCount,
        });
      }
    }
    return out;
  },
};
