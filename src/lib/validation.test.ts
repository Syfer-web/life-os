import { describe, expect, it } from "vitest";
import {
  blankToUndefined,
  isValidCurrency,
  isValidTimeZone,
  moduleKeySchema,
  profileInputFrom,
  profileSchema,
  stepsSchema,
  taskModuleSchema,
} from "@/lib/validation";
import { money, safeTimeZone, todayIn } from "@/lib/date";
import { isModuleKey } from "@/lib/modules";

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return fd;
};

describe("blankToUndefined", () => {
  it("turns an untouched field into undefined", () => {
    expect(blankToUndefined("")).toBeUndefined();
    expect(blankToUndefined("   ")).toBeUndefined();
    expect(blankToUndefined(null)).toBeUndefined();
  });

  it("keeps a value, trimmed", () => {
    expect(blankToUndefined(" 95.8 ")).toBe("95.8");
  });
});

describe("profileSchema", () => {
  it("accepts a profile with every optional field blank", () => {
    const parsed = profileSchema.safeParse(profileInputFrom(form({})));
    expect(parsed.success).toBe(true);
  });

  it("writes a cleared field as NULL rather than leaving the old value", () => {
    const parsed = profileSchema.safeParse(
      profileInputFrom(form({ age: "", height_cm: "", sex: "", timezone: "", currency: "" })),
    );
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      // cleared, so the column must be set to NULL
      expect(parsed.data.age).toBeNull();
      expect(parsed.data.height_cm).toBeNull();
      expect(parsed.data.sex).toBeNull();
      // not nullable, so a blank leaves the stored value alone
      expect(parsed.data.timezone).toBeUndefined();
      expect(parsed.data.currency).toBeUndefined();
    }
  });

  it("accepts a profile where every field was cleared", () => {
    const parsed = profileSchema.safeParse(
      profileInputFrom(
        form({
          display_name: "",
          age: "",
          sex: "",
          height_cm: "",
          starting_weight_kg: "",
          target_weight_kg: "",
          calorie_target: "",
          protein_target_g: "",
          water_target_ml: "",
          step_target: "",
          sleep_target_hours: "",
          timezone: "",
          currency: "",
        }),
      ),
    );
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.age).toBeNull();
      expect(parsed.data.sex).toBeNull();
      expect(parsed.data.height_cm).toBeNull();
    }
  });

  it("keeps the values that were filled in", () => {
    const parsed = profileSchema.safeParse(
      profileInputFrom(
        form({ age: "32", sex: "male", height_cm: "178", timezone: "Europe/London", currency: "GBP" }),
      ),
    );
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.age).toBe(32);
      expect(parsed.data.sex).toBe("male");
      expect(parsed.data.height_cm).toBe(178);
    }
  });

  it("rejects an unknown time zone", () => {
    const parsed = profileSchema.safeParse(profileInputFrom(form({ timezone: "Mars/Olympus" })));
    expect(parsed.success).toBe(false);
  });

  it("rejects a currency code that is not a currency", () => {
    const parsed = profileSchema.safeParse(profileInputFrom(form({ currency: "ZZZ" })));
    expect(parsed.success).toBe(false);
  });

  it("rejects a sex that is not one of the options", () => {
    const parsed = profileSchema.safeParse(profileInputFrom(form({ sex: "unknown" })));
    expect(parsed.success).toBe(false);
  });

  it("rejects a zero typed into a numeric field", () => {
    const parsed = profileSchema.safeParse(profileInputFrom(form({ age: "0" })));
    expect(parsed.success).toBe(false);
  });
});

describe("stepsSchema", () => {
  it("accepts a step count with no walk minutes", () => {
    const parsed = stepsSchema.safeParse({ steps: "6200", walk_minutes: undefined });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.walk_minutes).toBe(0);
  });

  it("rejects negative walk minutes", () => {
    expect(stepsSchema.safeParse({ steps: "6200", walk_minutes: "-5" }).success).toBe(false);
  });

  it("rejects more walk minutes than a day has", () => {
    expect(stepsSchema.safeParse({ steps: "6200", walk_minutes: "2000" }).success).toBe(false);
  });

  it("rejects a fractional step count", () => {
    expect(stepsSchema.safeParse({ steps: "6200.5", walk_minutes: "0" }).success).toBe(false);
  });

  it("rejects negative steps", () => {
    expect(stepsSchema.safeParse({ steps: "-1", walk_minutes: "0" }).success).toBe(false);
  });
});

describe("module keys", () => {
  it("accepts a real module", () => {
    expect(moduleKeySchema.safeParse("fitness").success).toBe(true);
    expect(taskModuleSchema.safeParse("core").success).toBe(true);
  });

  it("rejects an invented module", () => {
    expect(moduleKeySchema.safeParse("yachts").success).toBe(false);
    expect(taskModuleSchema.safeParse("yachts").success).toBe(false);
  });

  it("rejects names that only exist on Object.prototype", () => {
    // `value in obj` is true for these, which used to make /constructor throw
    // a 500 instead of returning a 404.
    for (const name of ["constructor", "toString", "valueOf", "hasOwnProperty", "__proto__"]) {
      expect(isModuleKey(name)).toBe(false);
      expect(moduleKeySchema.safeParse(name).success).toBe(false);
    }
  });
});

describe("time zone and currency helpers", () => {
  it("recognises real values", () => {
    expect(isValidTimeZone("Europe/London")).toBe(true);
    expect(isValidCurrency("gbp")).toBe(true);
  });

  it("keeps pence so a small amount is not shown as zero", () => {
    expect(money(0.49, "GBP")).toBe("£0.49");
    expect(money(12.5, "GBP")).toBe("£12.50");
  });

  it("still shows whole amounts without pence", () => {
    expect(money(8010, "GBP")).toBe("£8,010");
  });

  it("falls back instead of throwing on a bad value", () => {
    expect(safeTimeZone("Mars/Olympus")).toBe("Europe/London");
    expect(safeTimeZone(null)).toBe("Europe/London");
    expect(() => todayIn("Mars/Olympus")).not.toThrow();
    expect(() => money(1240, "ZZZ")).not.toThrow();
    expect(money(1240, "ZZZ")).toBe("1,240");
  });
});
