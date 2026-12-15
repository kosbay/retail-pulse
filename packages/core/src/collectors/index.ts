import type { Company } from "../config";
import type { RawPost, Source } from "../types";
import { bluesky } from "./bluesky";
import { hackernews } from "./hackernews";
import { mastodon } from "./mastodon";
import { reddit } from "./reddit";
import { youtube } from "./youtube";

/** One platform. Adding a platform = implementing this and adding it to COLLECTORS. */
export interface Collector {
  source: Source;
  /** False when required credentials are missing; the worker skips it and says so. */
  enabled(): boolean;
  collect(company: Company, since: Date): Promise<RawPost[]>;
}

export const COLLECTORS: Collector[] = [bluesky, mastodon, hackernews, youtube, reddit];
