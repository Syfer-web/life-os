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
   * Food notes per day.
   *
   * A food note is a heavier call than a weight parse: it looks up menu items
   * and branded products on the web, so it gets its own allowance instead of
   * competing with weight parses for the same budget.
   */
  food: 20,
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
  /**
   * Why the model stopped. `max_tokens` means the answer was cut off part
   * way through, which is a different problem from a wrong answer and is
   * worth telling apart.
   */
  stopReason: string | null;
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
/**
 * Read the lookup results out of a model reply.
 *
 * MiniMax answers a search with a `web_search_tool_result` block holding
 * the pages it found: a title, a url and a passage. They are turned into
 * plain text so they can be handed back to the model without replaying the
 * tool blocks, which the API refuses.
 */
function readSearchResults(blocks: ContentBlock[]): string {
  const lines: string[] = [];
  for (const b of blocks) {
    if (b.type !== "web_search_tool_result") continue;
    const items = Array.isArray(b.content) ? (b.content as Array<Record<string, unknown>>) : [];
    for (const item of items) {
      const title = typeof item.title === "string" ? item.title : "";
      const url = typeof item.url === "string" ? item.url : "";
      const passage = typeof item.content === "string" ? item.content : "";
      if (!passage && !title) continue;
      lines.push(`- ${title}${url ? ` (${url})` : ""}: ${passage.slice(0, 700)}`);
    }
  }
  return lines.join("\n");
}

export async function callModel({
  system,
  messages,
  maxTokens = 600,
  webSearch = false,
  maxSearches,
  searchMaxUses,
  timeoutMs = 60_000,
}: {
  system: string;
  messages: Array<{ role: "user" | "assistant"; content: string | ContentBlock[] }>;
  maxTokens?: number;
  webSearch?: boolean;
  /**
   * How many searches this call may run at most.
   *
   * MiniMax ignores the tool's own `max_uses`, and the model decides when to
   * stop. Left alone it will look up every item one by one and never reach an
   * answer - one food note ran fifteen searches and still returned nothing.
   * The cap is applied here, by removing the tool once it is reached, so the
   * search count is bounded by this code rather than by the model's judgement.
   */
  maxSearches?: number;
  /**
   * How many searches the server tool may run in one request.
   *
   * This is the ceiling that actually holds. MiniMax honours `max_uses` on
   * the tool but not exactly - a ceiling of 2 still let four searches run -
   * so it is a firm bound in practice and the code-level `maxSearches` is
   * the backstop for a model that keeps searching across turns.
   */
  searchMaxUses?: number;
  timeoutMs?: number;
}): Promise<ModelReply> {
  const key = process.env.MINIMAX_API_KEY;
  if (!key) throw new AiError("The assistant is not configured on this server.");

  /**
   * Ceiling on the retry, so a model that will not stop thinking cannot run
   * the bill up. `max_tokens` is a ceiling and not a charge, so a generous
   * one costs nothing unless the model actually uses it - and the model
   * thinks before it answers, so a tight ceiling costs the answer.
   */
  const MAX_BUDGET = 16_000;

  const baseTurns = [...messages];
  let turns = [...baseTurns];
  const searches: string[] = [];
  let lastText = "";
  let stopReason: string | null = null;
  let budget = maxTokens;

  for (let attempt = 0; attempt < 4; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    // Once the cap is reached the tool is not offered at all, so the model
    // cannot spend another penny searching and has to answer with what it has.
    const searchesLeft = maxSearches === undefined ? Infinity : maxSearches - searches.length;
    const toolAllowed = webSearch && searchesLeft > 0;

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
          ...(toolAllowed
            ? {
                tools: [
                  {
                    type: "web_search_20250305",
                    name: "web_search",
                    ...(searchMaxUses === undefined ? {} : { max_uses: searchMaxUses }),
                  },
                ],
              }
            : {}),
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
    stopReason = body.stop_reason ?? null;

    for (const b of blocks) {
      if (b.type === "server_tool_use" && b.input?.query) searches.push(b.input.query);
    }
    const texts = blocks.filter((b) => b.type === "text" && b.text).map((b) => b.text as string);
    if (texts.length > 0 && body.stop_reason !== "pause_turn") lastText = texts[texts.length - 1];

    // Ran out of budget mid-thought and produced no answer. Retry the same
    // turns with more room; appending the thinking would only make it think
    // about the thinking.
    if (body.stop_reason === "max_tokens" && !lastText) {
      if (budget >= MAX_BUDGET) break;
      budget = Math.min(budget * 4, MAX_BUDGET);
      continue;
    }

    if (body.stop_reason !== "pause_turn") break;

    // The model spent its whole lookup allowance in one turn and asked for
    // another. The tool blocks are not replayed: MiniMax issues fresh tool
    // ids on every request, so a replayed result points at an id the server
    // has never heard of and the request is rejected. The findings are read
    // out of the reply as text instead, and the answer is asked for with the
    // tool switched off, which also means one call can never spend more than
    // its own search allowance.
    const found = readSearchResults(blocks);
    lastText = "";
    // The second request has no tool, so the model has to think the answer
    // through from the notes it already has. At the first request's budget it
    // spent the whole thing thinking and still answered nothing.
    budget = Math.max(budget, 12_000);
    turns = [
      ...baseTurns,
      {
        role: "user",
        content: found
          ? `These are the pages you found:\n\n${found}\n\nYou have used your lookup allowance. Give the final answer now, using these figures and estimating anything they do not cover.`
          : "You have used your lookup allowance. Give the final answer now, using what you already found and estimating anything you did not find.",
      },
    ];
  }

  if (!lastText) throw new AiError("The assistant returned nothing. Try rephrasing.");
  return { text: lastText.trim(), searches, stopReason };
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
 * Pull a JSON array out of a model reply.
 *
 * Some answers come back as a bare list rather than an object. The array is
 * located first so that a reply with a sentence wrapped around it still
 * parses, and a reply that is genuinely not JSON is refused rather than
 * half-understood.
 */
export function parseJsonArray(raw: string): unknown {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : raw).trim();
  const start = candidate.indexOf("[");
  const end = candidate.lastIndexOf("]");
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

/**
 * What one proposed food entry is allowed to be.
 *
 * The bounds mirror the table's CHECK constraints - a meal category from the
 * allowed set, a quantity above zero, and nutrition figures that cannot run
 * away - so a proposal that would be refused on save is refused while the
 * owner is still looking at it.
 */
export const foodEntrySchema = z.object({
  logged_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD"),
  meal_category: z.enum(["breakfast", "lunch", "afternoon_snack", "dinner", "snack"]),
  name: z.string().trim().min(1).max(160),
  // Models sometimes quote their numbers. Coercing accepts "450" as well as
  // 450, and a missing value still lands on 0, which is what the table
  // stores for a nutrient that was not worked out.
  quantity: z.coerce.number().gt(0).max(5000),
  unit: z.string().trim().min(1).max(12),
  kcal: z.coerce.number().min(0).max(20000),
  protein_g: z.coerce.number().min(0).max(2000),
  carbs_g: z.coerce.number().min(0).max(2000),
  fat_g: z.coerce.number().min(0).max(2000),
  note: z.string().max(500).nullable(),
});

/**
 * A whole note turns into a list, because one sentence can cover a meal.
 */
export const foodProposalSchema = z
  .object({
    entries: z.array(foodEntrySchema).min(1).max(20),
  })
  .refine(
    (v) => v.entries.every((e) => Number.isFinite(e.quantity) && e.quantity > 0),
    { message: "every entry needs an amount above zero" },
  );

export const FOOD_MEAL_CATEGORIES = [
  "breakfast",
  "lunch",
  "afternoon_snack",
  "dinner",
  "snack",
] as const;

/** Keep a model's text inside the length the table takes. */
function clampText(value: unknown, max: number): string {
  const text = String(value ?? "").trim();
  return text.length > max ? text.slice(0, max) : text;
}

/** Keep a model's number inside the range the table takes. */
function clampNumber(value: unknown, max: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  if (n < 0) return 0;
  return n > max ? max : n;
}

/**
 * Read a date the model wrote.
 *
 * The owner writes dates the UK way round, so "16/12/2026" is the 16th of
 * December. A date that cannot be read is left empty, and the route fills it
 * in with today rather than dropping the entry.
 */
function readDate(value: unknown): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const uk = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (uk) {
    const day = Number(uk[1]);
    const month = Number(uk[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${uk[3]}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  return "";
}

/**
 * Put a model's food answer into the shape the table expects.
 *
 * A meal category can come back as "Afternoon snack" or "afternoon_snack",
 * and an entry can come back as a bare object rather than in the envelope
 * that was asked for. Both are corrected here rather than refused, because
 * the numbers in the entry are the part worth keeping.
 *
 * Text and numbers are clamped to what the table accepts. One over-long
 * note must not cost the owner the whole day of food.
 */
export function normaliseFoodEntries(raw: unknown): { entries: unknown[] } | null {
  let list: unknown[];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    list = Array.isArray(obj.entries) ? obj.entries : [obj];
  } else {
    return null;
  }

  const entries = list
    .filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    .map((item: Record<string, unknown>) => {
      const meal = String(item.meal_category ?? "")
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, "_");
      const note = item.note === undefined || item.note === null ? null : clampText(item.note, 500);
      return {
        ...item,
        logged_on: readDate(item.logged_on),
        name: clampText(item.name, 160),
        unit: clampText(item.unit, 12),
        meal_category: (FOOD_MEAL_CATEGORIES as readonly string[]).includes(meal)
          ? meal
          : "snack",
        quantity: clampNumber(item.quantity, 5000),
        kcal: clampNumber(item.kcal, 20000),
        protein_g: clampNumber(item.protein_g, 2000),
        carbs_g: clampNumber(item.carbs_g, 2000),
        fat_g: clampNumber(item.fat_g, 2000),
        note,
      };
    });

  return entries.length > 0 ? { entries } : null;
}

/**
 * Check a model's entries one at a time.
 *
 * One entry that cannot be saved must not cost the owner the rest of the
 * day, so each is checked on its own. The ones that pass are kept, the ones
 * that do not are counted so the owner can be told what was left out, and a
 * note that did not say which day it was about is logged for today.
 */
export function splitFoodEntries(
  raw: unknown,
  today: string,
): { entries: FoodEntry[]; dropped: number } {
  const candidate = normaliseFoodEntries(raw);
  if (!candidate) return { entries: [], dropped: 0 };
  const entries: FoodEntry[] = [];
  let dropped = 0;
  for (const item of candidate.entries) {
    const row = item as Record<string, unknown>;
    const parsed = foodEntrySchema.safeParse({ ...row, logged_on: row.logged_on || today });
    if (parsed.success) {
      entries.push(parsed.data);
    } else {
      dropped += 1;
    }
  }
  // The table holds twenty entries in a note. Anything past that is cut and
  // counted as dropped, so the owner is not quietly given a partial day.
  if (entries.length > 20) {
    dropped += entries.length - 20;
    entries.length = 20;
  }
  return { entries, dropped };
}

export type FoodEntry = z.infer<typeof foodEntrySchema>;
export type FoodProposal = z.infer<typeof foodProposalSchema>;
