import { z } from "zod";

/**
 * Server-only client for the MiniMax Messages API.
 *
 * Everything here runs on the server. `MINIMAX_API_KEY` has no `NEXT_PUBLIC_`
 * prefix and must never be imported into a client component - a key in a
 * browser bundle is a key anyone can read and spend.
 *
 * The model is a plain text generator. It can only reason about what it is
 * sent, which is why the answer endpoint has to fetch the owner's rows first.
 * The one exception is `web_search`, a tool MiniMax runs on its own servers,
 * so no separate search provider or key is needed.
 */

const ENDPOINT = "https://api.minimax.io/anthropic/v1/messages";

/** Cheap by default. Override with MINIMAX_MODEL if the cost is acceptable. */
const MODEL = process.env.MINIMAX_MODEL || "MiniMax-M3.1-Flash";

export const AI_LIMITS = {
  parse: 40,
  ask: 30,
  /**
   * Searches per day, counted apart from calls.
   *
   * MiniMax bills search per search and the model chooses how many to run, so
   * the ask limit above does not bound the bill on its own - one question ran
   * four searches in testing. This is the budget that does.
   */
  search: 60,
} as const;

/** The kinds gated before a call runs. Search is counted after, not before. */
export type AiKind = "parse" | "ask";

export class AiError extends Error {
  /** Safe to show the owner. Never contains the key. */
  readonly userMessage: string;
  constructor(userMessage: string, cause?: unknown) {
    super(userMessage);
    this.name = "AiError";
    this.userMessage = userMessage;
    if (cause !== undefined) (this as { cause?: unknown }).cause = cause;
  }
}

type ContentBlock = {
  type: string;
  text?: string;
  input?: { query?: string };
  content?: unknown;
};

export type ModelReply = {
  /** The final answer. Earlier text blocks are the model narrating its search. */
  text: string;
  /** Queries the model actually ran, so the UI can show what it looked up. */
  searches: string[];
};

/**
 * Call the model once, following one `pause_turn` continuation.
 *
 * A search-heavy turn can stop part-way with `stop_reason: "pause_turn"` and no
 * final answer. The documented recovery is to append the returned content as an
 * assistant message and ask again, which is what the loop below does.
 *
 * There is a second way to come back with nothing. This model reasons before it
 * answers, and the reasoning comes out of the same `max_tokens` budget. A small
 * budget is therefore spent entirely on thinking, the reply is a lone `thinking`
 * block with `stop_reason: "max_tokens"`, and there is no text to show. That is
 * not a model failure and not the owner's fault, so it is retried with more
 * room rather than reported as "the assistant returned nothing".
 */
export async function callModel({
  system,
  messages,
  maxTokens = 600,
  webSearch = false,
  timeoutMs = 60_000,
}: {
  system: string;
  messages: Array<{ role: "user" | "assistant"; content: string | ContentBlock[] }>;
  maxTokens?: number;
  webSearch?: boolean;
  timeoutMs?: number;
}): Promise<ModelReply> {
  const key = process.env.MINIMAX_API_KEY;
  if (!key) throw new AiError("The assistant is not configured on this server.");

  /** Ceiling on the retry, so a model that will not stop thinking cannot run the bill up. */
  const MAX_BUDGET = 8_000;

  const turns = [...messages];
  const searches: string[] = [];
  let lastText = "";
  let budget = maxTokens;

  for (let attempt = 0; attempt < 4; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let res: Response;
    try {
      res = await fetch(ENDPOINT, {
        method: "POST",
        headers: {
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: MODEL,
          max_tokens: budget,
          system,
          messages: turns,
          ...(webSearch ? { tools: [{ type: "web_search_20250305", name: "web_search" }] } : {}),
        }),
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      const aborted = err instanceof Error && err.name === "AbortError";
      throw new AiError(
        aborted ? "The assistant took too long to reply. Try again." : "Could not reach the assistant.",
        err,
      );
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) {
      // Read the body for the status only. It can echo request detail, and it
      // must never reach the owner's screen.
      const detail = await res.text().catch(() => "");
      console.error("[ai] model call failed", res.status, detail.slice(0, 300));
      if (res.status === 401 || res.status === 403) {
        throw new AiError("The assistant's API key is not valid on this server.");
      }
      if (res.status === 429) {
        throw new AiError("The assistant is busy. Wait a moment and try again.");
      }
      throw new AiError("The assistant could not answer just now. Try again.");
    }

    const body = (await res.json()) as { content?: ContentBlock[]; stop_reason?: string };
    const blocks = body.content ?? [];

    for (const b of blocks) {
      if (b.type === "server_tool_use" && b.input?.query) searches.push(b.input.query);
    }
    const texts = blocks.filter((b) => b.type === "text" && b.text).map((b) => b.text as string);
    if (texts.length > 0) lastText = texts[texts.length - 1];

    // Ran out of budget mid-thought and produced no answer. Retry the same
    // turns with more room; appending the thinking would only make it think
    // about the thinking.
    if (body.stop_reason === "max_tokens" && !lastText) {
      if (budget >= MAX_BUDGET) break;
      budget = Math.min(budget * 4, MAX_BUDGET);
      continue;
    }

    if (body.stop_reason !== "pause_turn") break;

    turns.push({ role: "assistant", content: blocks });
    turns.push({ role: "user", content: "Continue and give the final answer." });
  }

  if (!lastText) throw new AiError("The assistant returned nothing. Try rephrasing.");
  return { text: lastText.trim(), searches };
}

/**
 * Pull a JSON object out of a model reply.
 *
 * Even told to reply with JSON only, a model will sometimes wrap it in a fence
 * or add a sentence. Parsing the raw string then fails on a reply that is
 * perfectly good, so the object is located first.
 */
export function parseJsonObject(raw: string): unknown {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : raw).trim();
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    throw new AiError("The assistant did not return a usable answer. Try rephrasing.");
  }
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    throw new AiError("The assistant did not return a usable answer. Try rephrasing.");
  }
}

/**
 * What a parsed weight entry is allowed to be.
 *
 * These bounds mirror the table's own CHECK constraints, so a proposal that
 * would be rejected on save is refused here, while the person is still looking
 * at it, instead of after they press Confirm.
 */
export const weightProposalSchema = z
  .object({
    logged_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD"),
    weight_kg: z.number().gt(20).lt(400).nullable(),
    kcal_min: z.number().int().min(0).max(20000).nullable(),
    kcal_max: z.number().int().min(0).max(20000).nullable(),
    note: z.string().max(500).nullable(),
  })
  .refine((v) => (v.kcal_min === null) === (v.kcal_max === null), {
    message: "a calorie range needs both figures or neither",
  })
  .refine((v) => v.kcal_min === null || v.kcal_max === null || v.kcal_max >= v.kcal_min, {
    message: "the high calorie figure cannot be below the low one",
  })
  .refine((v) => v.weight_kg !== null || v.kcal_min !== null || (v.note ?? "") !== "", {
    message: "there is nothing to save",
  });

export type WeightProposal = z.infer<typeof weightProposalSchema>;
