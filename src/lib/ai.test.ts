import { afterEach, describe, expect, it } from "vitest";
import {
  callModel,
  foodProposalSchema,
  normaliseFoodEntries,
  parseJsonArray,
  splitFoodEntries,
  parseJsonObject,
  weightProposalSchema,
} from "./ai";

/**
 * The model is told to reply with JSON and will sometimes wrap it in a fence
 * or add a sentence anyway. These tests pin the recovery, because a parse that
 * fails on a good reply would show the owner an error instead of a form.
 */
describe("parseJsonObject", () => {
  it("reads a bare object", () => {
    expect(parseJsonObject('{"weight_kg":95.3}')).toEqual({ weight_kg: 95.3 });
  });

  it("reads a fenced object", () => {
    expect(parseJsonObject('```json\n{"weight_kg":95.3}\n```')).toEqual({ weight_kg: 95.3 });
  });

  it("reads an object with a sentence around it", () => {
    const raw = 'Here you go:\n{"weight_kg":95.3,"note":null}\nHope that helps.';
    expect(parseJsonObject(raw)).toEqual({ weight_kg: 95.3, note: null });
  });

  it("keeps a nested brace inside a string value", () => {
    expect(parseJsonObject('{"note":"ate {a} lot"}')).toEqual({ note: "ate {a} lot" });
  });

  it("throws rather than returning junk when there is no object", () => {
    expect(() => parseJsonObject("I could not understand that.")).toThrow();
  });

  it("throws on malformed JSON", () => {
    expect(() => parseJsonObject('{"weight_kg": }')).toThrow();
  });
});

/**
 * A model that answers with a bare list instead of the object it was asked
 * for still has good numbers in it. These pin the recovery.
 */
describe("parseJsonArray", () => {
  it("reads a bare array", () => {
    expect(parseJsonArray('[{"name":"roti"}]')).toEqual([{ name: "roti" }]);
  });

  it("reads a fenced array", () => {
    expect(parseJsonArray('```json\n[{"name":"roti"}]\n```')).toEqual([{ name: "roti" }]);
  });

  it("reads an array with a sentence around it", () => {
    expect(parseJsonArray('Here it is: [{"name":"roti"}] done.')).toEqual([{ name: "roti" }]);
  });

  it("throws rather than returning junk when there is no array", () => {
    expect(() => parseJsonArray("I could not understand that.")).toThrow();
  });

  it("throws on malformed JSON", () => {
    expect(() => parseJsonArray("[{name:}]")).toThrow();
  });
});

/**
 * A model writes "Afternoon snack" where the table wants
 * "afternoon_snack", and sometimes answers with a bare list. These pin the
 * corrections, because a proposal refused over a formatting slip loses good
 * numbers the owner wanted.
 */
describe("splitFoodEntries", () => {
  const good = {
    logged_on: "2026-12-16",
    meal_category: "lunch",
    name: "cheese pasta",
    quantity: 0.33,
    unit: "portion",
    kcal: 400,
    protein_g: 15,
    carbs_g: 55,
    fat_g: 12,
    note: null,
  };

  it("keeps an entry that can be saved", () => {
    const out = splitFoodEntries({ entries: [good] }, "2026-12-16");
    expect(out.entries).toHaveLength(1);
    expect(out.dropped).toBe(0);
  });

  it("keeps the rest of the day when one entry cannot be saved", () => {
    const out = splitFoodEntries(
      { entries: [good, { ...good, name: "no amount" , quantity: 0 }] },
      "2026-12-16",
    );
    expect(out.entries).toHaveLength(1);
    expect(out.dropped).toBe(1);
  });

  it("logs for today when the note did not say which day", () => {
    const out = splitFoodEntries(
      { entries: [{ ...good, logged_on: "" }] },
      "2026-12-16",
    );
    expect(out.entries[0].logged_on).toBe("2026-12-16");
  });

  it("reads a date the model wrote the UK way round", () => {
    const out = splitFoodEntries(
      { entries: [{ ...good, logged_on: "16/12/2026" }] },
      "2026-12-16",
    );
    expect(out.entries[0].logged_on).toBe("2026-12-16");
  });

  it("cuts a note down to what the table takes rather than losing the day", () => {
    const out = splitFoodEntries(
      { entries: [{ ...good, note: "x".repeat(900) }] },
      "2026-12-16",
    );
    expect(out.entries).toHaveLength(1);
    expect(out.entries[0].note).toHaveLength(500);
  });

  it("cuts a name down to what the table takes", () => {
    const out = splitFoodEntries(
      { entries: [{ ...good, name: "y".repeat(400) }] },
      "2026-12-16",
    );
    expect(out.entries).toHaveLength(1);
    expect(out.entries[0].name).toHaveLength(160);
  });

  it("counts the entries past the limit the table takes", () => {
    const many = Array.from({ length: 24 }, () => good);
    const out = splitFoodEntries({ entries: many }, "2026-12-16");
    expect(out.entries).toHaveLength(20);
    expect(out.dropped).toBe(4);
  });
});

describe("normaliseFoodEntries", () => {
  it("reads the envelope it was asked for", () => {
    const out = normaliseFoodEntries({ entries: [{ name: "roti" }] });
    expect(out?.entries).toHaveLength(1);
  });

  it("reads a bare list", () => {
    const out = normaliseFoodEntries([{ name: "roti" }]);
    expect(out?.entries).toHaveLength(1);
  });

  it("reads a single object", () => {
    const out = normaliseFoodEntries({ name: "roti" });
    expect(out?.entries).toHaveLength(1);
  });

  it("lower-cases a meal category and swaps the space for an underscore", () => {
    const out = normaliseFoodEntries({ entries: [{ meal_category: "Afternoon snack" }] });
    expect((out?.entries[0] as { meal_category: string }).meal_category).toBe("afternoon_snack");
  });

  it("falls back to a snack for a category the table does not allow", () => {
    const out = normaliseFoodEntries({ entries: [{ meal_category: "brunch" }] });
    expect((out?.entries[0] as { meal_category: string }).meal_category).toBe("snack");
  });

  it("turns a missing note into null", () => {
    const out = normaliseFoodEntries({ entries: [{ name: "roti" }] });
    expect((out?.entries[0] as { note: unknown }).note).toBeNull();
  });

  it("keeps a note that is there", () => {
    const out = normaliseFoodEntries({ entries: [{ name: "roti", note: "cost £13" }] });
    expect((out?.entries[0] as { note: string }).note).toBe("cost £13");
  });

  it("returns nothing for a reply that is not a list", () => {
    expect(normaliseFoodEntries("I could not understand that.")).toBeNull();
    expect(normaliseFoodEntries({ entries: [] })).toBeNull();
  });
});

/**
 * A food entry is refused here, while the owner is looking at it, rather than
 * being rejected by the database after they press Save. The bounds are the
 * table's own CHECK constraints.
 */
describe("foodProposalSchema", () => {
  const good = {
    logged_on: "2026-12-16",
    meal_category: "breakfast",
    name: "roti",
    quantity: 1,
    unit: "roti",
    kcal: 320,
    protein_g: 11,
    carbs_g: 58,
    fat_g: 6,
    note: null,
  };

  it("accepts a full entry", () => {
    expect(foodProposalSchema.safeParse({ entries: [good] }).success).toBe(true);
  });

  it("accepts a fraction of a portion", () => {
    expect(
      foodProposalSchema.safeParse({ entries: [{ ...good, quantity: 0.33, unit: "portion" }] })
        .success,
    ).toBe(true);
  });

  it("accepts numbers written as strings", () => {
    expect(
      foodProposalSchema.safeParse({
        entries: [{ ...good, kcal: "320", protein_g: "11" }],
      }).success,
    ).toBe(true);
  });

  it("accepts a note", () => {
    expect(
      foodProposalSchema.safeParse({ entries: [{ ...good, note: "cost £13" }] }).success,
    ).toBe(true);
  });

  it("rejects an empty list", () => {
    expect(foodProposalSchema.safeParse({ entries: [] }).success).toBe(false);
  });

  it("rejects a missing meal category", () => {
    expect(
      foodProposalSchema.safeParse({ entries: [{ ...good, meal_category: undefined }] }).success,
    ).toBe(false);
  });

  it("rejects a meal category the table does not allow", () => {
    expect(
      foodProposalSchema.safeParse({ entries: [{ ...good, meal_category: "brunch" }] }).success,
    ).toBe(false);
  });

  it("rejects a date that is not a date", () => {
    expect(foodProposalSchema.safeParse({ entries: [{ ...good, logged_on: "16/12/2026" }] }).success).toBe(
      false,
    );
  });

  it("rejects an amount of nothing", () => {
    expect(foodProposalSchema.safeParse({ entries: [{ ...good, quantity: 0 }] }).success).toBe(false);
  });

  it("rejects a negative amount", () => {
    expect(foodProposalSchema.safeParse({ entries: [{ ...good, quantity: -1 }] }).success).toBe(false);
  });

  it("rejects an impossible calorie figure", () => {
    expect(foodProposalSchema.safeParse({ entries: [{ ...good, kcal: 90000 }] }).success).toBe(false);
  });

  it("rejects an entry with no name", () => {
    expect(foodProposalSchema.safeParse({ entries: [{ ...good, name: "" }] }).success).toBe(false);
  });

  it("rejects more entries than a day could hold", () => {
    expect(foodProposalSchema.safeParse({ entries: Array(25).fill(good) }).success).toBe(false);
  });
});

/**
 * A proposal is refused here, while the owner is looking at it, rather than
 * being rejected by the database after they press Save.
 */
describe("weightProposalSchema", () => {
  const good = {
    logged_on: "2026-12-14",
    weight_kg: 94.95,
    kcal_min: 1774,
    kcal_max: 2269,
    note: null,
  };

  it("accepts a full entry", () => {
    expect(weightProposalSchema.safeParse(good).success).toBe(true);
  });

  it("accepts weight with no calories", () => {
    expect(
      weightProposalSchema.safeParse({ ...good, kcal_min: null, kcal_max: null }).success,
    ).toBe(true);
  });

  it("accepts calories with no weight", () => {
    expect(weightProposalSchema.safeParse({ ...good, weight_kg: null }).success).toBe(true);
  });

  it("rejects half a calorie range", () => {
    expect(weightProposalSchema.safeParse({ ...good, kcal_max: null }).success).toBe(false);
    expect(weightProposalSchema.safeParse({ ...good, kcal_min: null }).success).toBe(false);
  });

  it("rejects a high figure below the low one", () => {
    expect(
      weightProposalSchema.safeParse({ ...good, kcal_min: 2000, kcal_max: 1800 }).success,
    ).toBe(false);
  });

  it("accepts an equal low and high, which is a single figure", () => {
    expect(weightProposalSchema.safeParse({ ...good, kcal_min: 1800, kcal_max: 1800 }).success).toBe(
      true,
    );
  });

  it("rejects an impossible weight", () => {
    expect(weightProposalSchema.safeParse({ ...good, weight_kg: 0 }).success).toBe(false);
    expect(weightProposalSchema.safeParse({ ...good, weight_kg: 900 }).success).toBe(false);
  });

  it("rejects an impossible calorie figure", () => {
    expect(weightProposalSchema.safeParse({ ...good, kcal_min: -5, kcal_max: 100 }).success).toBe(
      false,
    );
    expect(weightProposalSchema.safeParse({ ...good, kcal_min: 10, kcal_max: 99999 }).success).toBe(
      false,
    );
  });

  it("rejects a date that is not a date", () => {
    expect(weightProposalSchema.safeParse({ ...good, logged_on: "yesterday" }).success).toBe(false);
    expect(weightProposalSchema.safeParse({ ...good, logged_on: "14/12/2026" }).success).toBe(false);
  });

  it("rejects a non-integer calorie figure", () => {
    expect(weightProposalSchema.safeParse({ ...good, kcal_min: 1774.5 }).success).toBe(false);
  });

  it("rejects an entry with nothing in it", () => {
    expect(
      weightProposalSchema.safeParse({
        logged_on: "2026-12-14",
        weight_kg: null,
        kcal_min: null,
        kcal_max: null,
        note: null,
      }).success,
    ).toBe(false);
  });

  it("accepts a note-only entry", () => {
    expect(
      weightProposalSchema.safeParse({
        logged_on: "2026-12-14",
        weight_kg: null,
        kcal_min: null,
        kcal_max: null,
        note: "food log incomplete",
      }).success,
    ).toBe(true);
  });

  it("rejects an over-long note", () => {
    expect(weightProposalSchema.safeParse({ ...good, note: "x".repeat(501) }).success).toBe(false);
  });
});

/**
 * The model reasons before it answers and the reasoning shares the max_tokens
 * budget, so a small budget comes back as a lone `thinking` block with
 * `stop_reason: "max_tokens"` and nothing to show. That must be retried with
 * more room, not reported to the owner as "the assistant returned nothing".
 */
describe("callModel when the budget is spent on thinking", () => {
  const originalFetch = globalThis.fetch;

  function reply(blocks: unknown[], stopReason: string) {
    return {
      ok: true,
      json: async () => ({ content: blocks, stop_reason: stopReason }),
      text: async () => "",
    } as Response;
  }

  afterEach(() => {
    globalThis.fetch = originalFetch;
    delete process.env.MINIMAX_API_KEY;
  });

  it("retries with a bigger budget and returns the answer", async () => {
    process.env.MINIMAX_API_KEY = "test-key";
    const budgets: number[] = [];

    globalThis.fetch = (async (_url: unknown, init?: { body?: string }) => {
      budgets.push(JSON.parse(init?.body ?? "{}").max_tokens);
      if (budgets.length === 1) {
        return reply([{ type: "thinking", thinking: "..." }], "max_tokens");
      }
      return reply([{ type: "text", text: '{"weight_kg":95.2}' }], "end_turn");
    }) as typeof fetch;

    const out = await callModel({
      system: "s",
      messages: [{ role: "user", content: "95.2" }],
      maxTokens: 400,
    });

    expect(out.text).toBe('{"weight_kg":95.2}');
    expect(budgets).toEqual([400, 1600]);
  });

  it("does not retry when the answer arrived normally", async () => {
    process.env.MINIMAX_API_KEY = "test-key";
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      return reply([{ type: "text", text: "hello" }], "end_turn");
    }) as typeof fetch;

    const out = await callModel({
      system: "s",
      messages: [{ role: "user", content: "hi" }],
      maxTokens: 400,
    });

    expect(out.text).toBe("hello");
    expect(calls).toBe(1);
  });

  it("gives up rather than looping forever when the model never stops thinking", async () => {
    process.env.MINIMAX_API_KEY = "test-key";
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      return reply([{ type: "thinking", thinking: "..." }], "max_tokens");
    }) as typeof fetch;

    await expect(
      callModel({ system: "s", messages: [{ role: "user", content: "hi" }], maxTokens: 400 }),
    ).rejects.toThrow();

    // Bounded: 400 -> 1600 -> 6400 -> 8000 (ceiling), then it stops.
    expect(calls).toBeLessThanOrEqual(4);
  });

  it("still collects searches from a turn that also answered", async () => {
    process.env.MINIMAX_API_KEY = "test-key";
    globalThis.fetch = (async () =>
      reply(
        [
          { type: "server_tool_use", input: { query: "basmati calories" } },
          { type: "text", text: "about 120 kcal" },
        ],
        "end_turn",
      )) as typeof fetch;

    const out = await callModel({
      system: "s",
      messages: [{ role: "user", content: "calories?" }],
      webSearch: true,
    });

    expect(out.searches).toEqual(["basmati calories"]);
    expect(out.text).toBe("about 120 kcal");
  });
});
