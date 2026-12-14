import { describe, expect, it } from "vitest";
import { parseJsonObject, weightProposalSchema } from "./ai";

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
