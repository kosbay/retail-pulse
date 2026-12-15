import Anthropic from "@anthropic-ai/sdk";
import { env } from "../env";

let client: Anthropic | undefined;

/**
 * Zero-arg constructor resolves credentials from the environment:
 * ANTHROPIC_API_KEY, or a local `ant auth login` profile in dev.
 */
export function anthropic(): Anthropic {
  client ??= new Anthropic();
  return client;
}

export const models = {
  /** Q&A and briefings: user-facing reasoning over many posts. */
  main: () => env("LLM_MODEL", "claude-opus-5-5"),
  /** Per-post labelling: high volume, simple task, run at low effort. */
  enrich: () => env("ENRICH_MODEL", "claude-haiku-5-5"),
};

/**
 * Server-side refusal fallback: if the model declines a request on policy grounds,
 * the API retries it on Anthropic's recommended fallback model within the same call.
 */
export const fallback = (): { betas: Anthropic.Beta.AnthropicBeta[]; fallbacks: Anthropic.Beta.Messages.BetaFallbacksParam } => ({
  betas: ["server-side-fallback-2026-07-01"],
  fallbacks: "default",
});

export class LlmRefusalError extends Error {
  constructor(public category: string | null | undefined) {
    super(`Model declined the request${category ? ` (${category})` : ""}`);
  }
}
