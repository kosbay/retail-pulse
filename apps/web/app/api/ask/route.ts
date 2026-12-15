import Anthropic from "@anthropic-ai/sdk";
import { ask, getCompany, type AskEvent } from "@retail-pulse/core";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_QUESTION = 500;

/** Maps failures to messages that are safe to show; details go to the server log only. */
function publicError(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) return "The AI service isn't configured (missing or invalid API credentials).";
  if (err instanceof Anthropic.RateLimitError) return "The AI service is busy right now. Please try again in a moment.";
  if (err instanceof Anthropic.APIError) return "The AI service returned an error. Please try again.";
  if (err instanceof Error && /credentials|api key|authentication/i.test(err.message)) return "The AI service isn't configured (missing API credentials).";
  return "Something went wrong while answering.";
}

/** POST { ticker, question, days? } -> NDJSON stream of AskEvent. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { ticker?: unknown; question?: unknown; days?: unknown } | null;
  const ticker = typeof body?.ticker === "string" ? body.ticker : "";
  const question = typeof body?.question === "string" ? body.question.trim() : "";
  const days = body?.days === 7 ? 7 : 30;

  if (!getCompany(ticker)) return Response.json({ error: "Unknown company" }, { status: 400 });
  if (question.length < 3 || question.length > MAX_QUESTION)
    return Response.json({ error: `Question must be 3-${MAX_QUESTION} characters` }, { status: 400 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: AskEvent) => controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      try {
        for await (const event of ask(ticker, question, days, req.signal)) send(event);
      } catch (err) {
        if (!req.signal.aborted) {
          console.error("[ask] failed", err);
          send({ type: "error", message: publicError(err) });
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
  });
}
