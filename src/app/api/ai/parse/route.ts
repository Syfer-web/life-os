import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { todayIn } from "@/lib/date";
import {
  AI_LIMITS,
  AiError,
  callModel,
  parseJsonObject,
  weightProposalSchema,
} from "@/lib/ai";

export const dynamic = "force-dynamic";

/**
 * Turn a typed or spoken note into a PROPOSED weight entry.
 *
 * This route never writes. It returns a proposal the owner confirms, and the
 * confirm goes through the same validated action the manual form uses. A model
 * that could write directly would be one hallucinated number away from
 * corrupting the history this app exists to keep.
 */

const SYSTEM = `You convert a short note about a day's weight and calories into one JSON object.

Today is {TODAY} and the owner's time zone is {TZ}. Resolve relative dates ("today", "yesterday", "last Monday") against today. A date with no year is the most recent one that is not in the future.

Fields, all required:
  logged_on  YYYY-MM-DD
  weight_kg  number, or null if no weight was given
  kcal_min   integer, or null
  kcal_max   integer, or null
  note       string, or null

Rules:
- A calorie range goes in kcal_min and kcal_max.
- A single calorie figure goes in BOTH kcal_min and kcal_max.
- "about 1800" is a single figure, so it goes in both.
- Words like "incomplete", "not sure", "partial" mean there is no usable figure: leave both null and put the words in note.
- Do not invent a weight or a calorie figure the owner did not state. Null is correct when it is missing.
- Keep note to the owner's own words. Do not rewrite or expand them.

Reply with the JSON object only. No prose, no code fence.`;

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
    return NextResponse.json({ error: "Send a note to parse." }, { status: 400 });
  }

  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) {
    return NextResponse.json({ error: "Send a note to parse." }, { status: 400 });
  }
  if (text.length > 500) {
    return NextResponse.json({ error: "That note is too long. Keep it under 500 characters." }, { status: 400 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", user.id)
    .maybeSingle();
  const timezone = (profile?.timezone as string) || "Europe/London";
  const today = todayIn(timezone);

  // Bumped before the call, so a model error still costs against the cap.
  const { data: allowed, error: usageError } = await supabase.rpc("bump_ai_usage", {
    p_kind: "parse",
    p_limit: AI_LIMITS.parse,
  });
  if (usageError) {
    console.error("[ai] usage check failed", usageError.message);
    return NextResponse.json({ error: "Could not check the daily limit. Try again." }, { status: 500 });
  }
  if (allowed !== true) {
    return NextResponse.json(
      { error: `That is ${AI_LIMITS.parse} parses for today. The limit resets overnight.` },
      { status: 429 },
    );
  }

  try {
    const reply = await callModel({
      system: SYSTEM.replace("{TODAY}", today).replace("{TZ}", timezone),
      messages: [{ role: "user", content: text }],
      // This model reasons before it answers and the reasoning shares this
      // budget. At 400 tokens the whole budget went on thinking and no answer
      // ever came back; 2000 leaves room for the JSON, which is ~100 tokens.
      maxTokens: 2000,
      webSearch: false,
    });

    const parsed = weightProposalSchema.safeParse(parseJsonObject(reply.text));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "The assistant could not turn that into an entry. Try saying it more plainly." },
        { status: 422 },
      );
    }

    return NextResponse.json({ proposal: parsed.data });
  } catch (err) {
    const message = err instanceof AiError ? err.userMessage : "The assistant could not answer just now.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
