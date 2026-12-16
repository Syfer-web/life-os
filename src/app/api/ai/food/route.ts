import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { todayIn } from "@/lib/date";
import {
  AI_LIMITS,
  AiError,
  callModel,
  parseJsonArray,
  parseJsonObject,
  splitFoodEntries,
  type FoodProposal,
} from "@/lib/ai";

export const dynamic = "force-dynamic";

/**
 * Turn a spoken or typed description of a meal into PROPOSED diary entries.
 *
 * Like the weight parse, this route never writes. It returns entries the
 * owner checks, and the save goes through the same validated server action
 * the manual form uses. The model is good at understanding a messy note but
 * it is not the authority on what went in the owner's mouth, so it gets no
 * write access.
 *
 * Web search is on by default here, because a restaurant menu item and a
 * supermarket product have no nutrition figures anyone could recall. The
 * searches that ran are returned with the entries so the owner can see where
 * the numbers came from. The number of searches is capped, both in the
 * instructions and in the client, because each one costs money and an
 * uncapped model will look up every item one by one and never answer.
 */

/**
 * Searches allowed for one food note. Each search is billed separately, and
 * an uncapped model will look up every item one at a time and never answer.
 */
const FOOD_SEARCH_CAP = 3;

const SYSTEM = `You convert a note about food the owner ate into a list of food diary entries.

Today is {TODAY} and the owner's time zone is {TZ}. Resolve relative dates ("today", "yesterday", "this morning") against today. A date with no year is the most recent one that is not in the future. If the note covers more than one day, give each entry its own date.

Fields, all required for every entry:
  logged_on      YYYY-MM-DD
  meal_category  one of: breakfast, lunch, afternoon_snack, dinner, snack
  name           what the food was, in the owner's own words where possible
  quantity       number: how much was actually eaten
  unit           the unit that quantity is in
  kcal           calories for that amount
  protein_g      grams of protein for that amount
  carbs_g        grams of carbs for that amount
  fat_g          grams of fat for that amount
  note           short text worth keeping, or null

Rules:
- One entry per food. "a roti with veggie sausage and egg" becomes three entries: the roti, the veggie sausage, the egg. Each gets its own nutrition figures.
- Do NOT split a dish that is eaten as one thing. A lamb salad curry is one entry, not a curry plus a salad.
- Portions are the amount actually eaten, not the amount served.
  - "a third of a box of pasta" -> quantity 0.33, unit "portion"
  - "one and a half chicken thighs" -> quantity 1.5, unit "thigh"
  - "two scoops of protein powder" -> quantity 2, unit "scoop"
  - "three quarters of a naan" -> quantity 0.75, unit "naan"
  - "a banana" -> quantity 1, unit "banana"
- MONEY IS NOT A PORTION. "13 pounds", "£13", "ten quid" is what the meal COST. Never use a money figure as a quantity or a weight. Put the price in note, like "cost £13".
- Calories and macros are for the amount actually eaten, scaled down from any figures you find.
- Look things up sparingly. You may run at most {SEARCH_CAP} searches for the whole note, so you must choose. Search only for items you genuinely cannot estimate from knowledge: a specific restaurant dish, or a branded supermarket product. Do not search for ordinary food such as pasta, chicken thigh, naan, banana, or protein powder - you know those.
- When you do search, put every item you need into one query rather than one query per item.
- If you cannot find figures for something, estimate from comparable food and say so in note, like "estimated".
- EVERY figure is an estimate unless a source confirmed it. Say so in note whenever you estimated rather than looked up.
- If a word in the note is unclear, do not quietly pick a meaning. Say what you read it as, and what else it could be, in note, like "read 'lamb salad so curry' as lamb saag curry - could be another lamb curry".
- If the owner contradicts themselves, say so rather than picking one silently, like "said a quarter and then a third of the box - used a third".
- Keep a name close to the words the owner used, so they can recognise it.
- Do not add anything the owner did not mention, and do not drop anything they did.
- A food or drink with no meaningful nutrition, like a glass of water, is not an entry.

Reply with JSON only, in this shape: {"entries": [...]}. No prose, no code fence.`;

/**
 * Read a list of entries out of a model reply.
 *
 * The reply can be the object that was asked for, a bare array, or an object
 * with the entries somewhere else, and the numbers can arrive as strings.
 * What is not negotiable is the shape of each entry: a proposal that could
 * not be saved is refused here rather than at the point of saving.
 */
function readProposal(
  text: string,
  today: string,
): { ok: true; proposal: FoodProposal; dropped: number } | { ok: false } {
  let raw: unknown;
  try {
    raw = parseJsonObject(text);
  } catch {
    try {
      raw = parseJsonArray(text);
    } catch {
      return { ok: false };
    }
  }
  const { entries, dropped } = splitFoodEntries(raw, today);
  if (entries.length === 0) {
    console.error("[ai] food proposal had nothing usable in it");
    return { ok: false };
  }
  if (dropped > 0) {
    console.error(`[ai] ${dropped} food entries could not be read and were left out`);
  }
  return { ok: true, proposal: { entries }, dropped };
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  let body: { text?: unknown };
  try {
    body = (await request.json()) as { text?: unknown };
  } catch {
    return NextResponse.json({ error: "Say what you ate." }, { status: 400 });
  }

  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) {
    return NextResponse.json({ error: "Say what you ate." }, { status: 400 });
  }
  if (text.length > 2000) {
    return NextResponse.json(
      { error: "That is too long. Keep it under 2000 characters, or split it into two notes." },
      { status: 400 },
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", user.id)
    .maybeSingle();
  const timezone = (profile?.timezone as string) || "Europe/London";
  const today = todayIn(timezone);

  const { data: allowed, error: usageError } = await supabase.rpc("bump_ai_usage", {
    p_kind: "food",
    p_limit: AI_LIMITS.food,
  });
  if (usageError) {
    console.error("[ai] usage check failed", usageError.message);
    return NextResponse.json(
      { error: "Could not check the daily limit. Try again." },
      { status: 500 },
    );
  }
  if (allowed !== true) {
    return NextResponse.json(
      { error: `That is ${AI_LIMITS.food} food notes for today. The limit resets overnight.` },
      { status: 429 },
    );
  }

  try {
    // Search is billed per search and the model decides how many to run, so
    // the tally is read before the call and the tool is switched off once the
    // budget is gone, rather than trusted to stay small.
    const { data: searchesUsed, error: searchError } = await supabase.rpc("ai_searches_today");
    if (searchError) {
      console.error("[ai] search budget check failed", searchError.message);
      return NextResponse.json(
        { error: "Could not check the daily search limit. Try again." },
        { status: 500 },
      );
    }
    const maySearch = AI_LIMITS.search - (typeof searchesUsed === "number" ? searchesUsed : 0) > 0;

    const system = SYSTEM.replace("{TODAY}", today)
      .replace("{TZ}", timezone)
      .replace("{SEARCH_CAP}", String(FOOD_SEARCH_CAP));

    const reply = await callModel({
      system,
      messages: [{ role: "user", content: text }],
      // More room than a weight parse: a day of food can be a dozen entries,
      // each with six fields, and the reasoning shares this budget.
      maxTokens: 6000,
      webSearch: maySearch,
      maxSearches: FOOD_SEARCH_CAP,
      searchMaxUses: FOOD_SEARCH_CAP,
      timeoutMs: 180_000,
    });

    if (reply.searches.length > 0) {
      const { error: recordError } = await supabase.rpc("record_ai_searches", {
        p_count: reply.searches.length,
      });
      if (recordError) console.error("[ai] could not record searches", recordError.message);
    }

    // The answer may be the object that was asked for, a bare array, or an
    // object with the entries somewhere else. All three are read.
    const first = readProposal(reply.text, today);
    let proposal = first.ok ? first.proposal : null;
    let dropped = first.ok ? first.dropped : 0;

    // A long note can run the answer out of room part way through the JSON.
    // Rather than losing the day, one repair call is made with no search
    // allowance, which costs a fraction of a penny and asks only for the
    // finished list.
    if (!proposal && reply.stopReason === "max_tokens") {
      console.error("[ai] food answer was cut off, repairing");
      try {
        const repaired = await callModel({
          system:
            "Convert the note into food diary entries. Reply with JSON only, in this shape: {\"entries\": [...]} . Keep every note short so the whole list fits. No prose, no code fence.",
          messages: [
            {
              role: "user",
              content: `Note:\n${text}\n\nA first attempt was cut off here:\n${reply.text.slice(0, 4000)}\n\nGive the complete list of entries now.`,
            },
          ],
          maxTokens: 6000,
          webSearch: false,
          timeoutMs: 120_000,
        });
        const second = readProposal(repaired.text, today);
        if (second.ok) {
          proposal = second.proposal;
          dropped = second.dropped;
        }
      } catch (err) {
        console.error("[ai] repair call failed", err instanceof Error ? err.message : "unknown");
      }
    }

    if (!proposal) {
      console.error("[ai] food reply was not usable", reply.text.slice(0, 200));
      return NextResponse.json(
        { error: "The assistant could not turn that into entries. Try saying it more plainly." },
        { status: 422 },
      );
    }

    return NextResponse.json({
      proposal,
      dropped,
      searchedWeb: reply.searches.length > 0,
      searches: reply.searches,
      searchBudgetSpent: !maySearch,
    });
  } catch (err) {
    const message =
      err instanceof AiError ? err.userMessage : "The assistant could not answer just now.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
