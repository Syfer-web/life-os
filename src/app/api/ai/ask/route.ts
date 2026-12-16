import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { AI_LIMITS, AiError, callModel } from "@/lib/ai";
import { buildAiContext } from "@/lib/ai-context";

export const dynamic = "force-dynamic";

/**
 * Answer a question about the owner's own data, with optional web search.
 *
 * Read-only. Nothing here writes to the database, and the model is given no
 * way to write. It receives a text snapshot of the owner's rows and replies
 * with prose.
 *
 * Search is a decision the model makes per question, not a mode the owner
 * toggles. Asking "how much did I spend" should not pay for a search, and
 * asking "calories in basmati rice" cannot be answered without one.
 */

const SYSTEM = `You answer questions for the owner of a personal life tracker. You have two sources.

SOURCE 1 - the owner's own records, below. This is the only source for anything about their weight, food, sleep, steps, workouts, money, goals, tasks or reminders.

SOURCE 2 - web search, a tool you can call. Use it only for facts from outside their records: nutrition figures for a food they did not log, current guidance, prices, dates, anything that has changed since training.

Rules:
- For a question about their own data, answer from SOURCE 1 and do not search.
- Never guess a figure the records do not contain. If a day has no entry, say so plainly. A missing entry is not a zero.
- Do not treat a partial food log as a low-calorie day. Say the log is incomplete.
- When you search, name the source and give the URL.
- Mark web results clearly, so the owner can tell what came from the internet and what came from their own records.
- {SEARCH_RULE}
- Plain English, short. No headers, no tables, no bullet walls. Two or three sentences unless asked for more.
- Never claim to have changed anything. You cannot edit their records.

The owner's records:
{CONTEXT}`;

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  let body: { question?: unknown };
  try {
    body = (await request.json()) as { question?: unknown };
  } catch {
    return NextResponse.json({ error: "Ask a question." }, { status: 400 });
  }

  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (!question) {
    return NextResponse.json({ error: "Ask a question." }, { status: 400 });
  }
  if (question.length > 400) {
    return NextResponse.json({ error: "That question is too long. Keep it under 400 characters." }, { status: 400 });
  }

  const { data: allowed, error: usageError } = await supabase.rpc("bump_ai_usage", {
    p_kind: "ask",
    p_limit: AI_LIMITS.ask,
  });
  if (usageError) {
    console.error("[ai] usage check failed", usageError.message);
    return NextResponse.json({ error: "Could not check the daily limit. Try again." }, { status: 500 });
  }
  if (allowed !== true) {
    return NextResponse.json(
      { error: `That is ${AI_LIMITS.ask} questions for today. The limit resets overnight.` },
      { status: 429 },
    );
  }

  try {
    const { context, basis } = await buildAiContext(supabase, user.id);

    // Search is billed per search, not per call, and the model decides how many
    // to run. So the tally is read before the call and the tool is switched off
    // once the budget is gone, rather than trusted to stay small.
    const { data: searchesUsed, error: searchError } = await supabase.rpc("ai_searches_today");
    if (searchError) {
      console.error("[ai] search budget check failed", searchError.message);
      return NextResponse.json(
        { error: "Could not check the daily search limit. Try again." },
        { status: 500 },
      );
    }
    const budgetLeft = AI_LIMITS.search - (typeof searchesUsed === "number" ? searchesUsed : 0);
    const maySearch = budgetLeft > 0;

    const system = SYSTEM.replace("{CONTEXT}", context).replace(
      "{SEARCH_RULE}",
      maySearch
        ? "You may search. Use as few searches as will answer the question - one if one will do."
        : "Searching is switched off for the rest of today because the daily search budget is spent. Answer only from the owner's records, and if the question needs outside facts, say plainly that you cannot look them up today.",
    );

    const reply = await callModel({
      system,
      messages: [{ role: "user", content: question }],
      // Reasoning shares this budget with the answer, and a search-heavy turn
      // has more to reason about. 2000 keeps a normal answer inside one call.
      maxTokens: 2000,
      webSearch: maySearch,
      // A question should not be able to spend the day's whole search budget
      // on one turn. Three is enough to answer a question properly, and the
      // ceiling is what keeps one turn from costing many searches.
      maxSearches: 4,
      searchMaxUses: 3,
      timeoutMs: 90_000,
    });

    // Count what actually ran. If this fails the answer is still good, so the
    // failure is logged rather than turned into an error for the owner.
    if (reply.searches.length > 0) {
      const { error: recordError } = await supabase.rpc("record_ai_searches", {
        p_count: reply.searches.length,
      });
      if (recordError) console.error("[ai] could not record searches", recordError.message);
    }

    return NextResponse.json({
      answer: reply.text,
      searchedWeb: reply.searches.length > 0,
      searches: reply.searches,
      basedOn: basis,
      searchBudgetSpent: !maySearch,
    });
  } catch (err) {
    const message = err instanceof AiError ? err.userMessage : "The assistant could not answer just now.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
