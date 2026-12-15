import type { Topic } from "./config";

export const SOURCES = ["bluesky", "mastodon", "hackernews", "youtube", "reddit"] as const;
export type Source = (typeof SOURCES)[number];

export const SOURCE_LABEL: Record<Source, string> = {
  bluesky: "Bluesky",
  mastodon: "Mastodon",
  hackernews: "Hacker News",
  youtube: "YouTube",
  reddit: "Reddit",
};

/** A post as returned by a collector, normalised across platforms. */
export interface RawPost {
  /** Stable per (ticker, platform post) so re-collecting is idempotent. */
  id: string;
  ticker: string;
  source: Source;
  url: string;
  author: string;
  text: string;
  createdAt: string; // ISO 8601
  /** Likes + reposts + replies (or points + comments): a rough reach signal comparable within a platform. */
  engagement: number;
}

export type Sentiment = "positive" | "neutral" | "negative";
export type Stance = "bullish" | "bearish" | "neutral";

export interface Post extends RawPost {
  relevant: boolean | null;
  sentiment: Sentiment | null;
  stance: Stance | null;
  topics: Topic[];
  isQuestion: boolean;
}
