import { describe, expect, it } from "vitest";
import { isLastNight, plural, shortTime, sleepDurationMinutes } from "@/lib/health";
import { dateTimeIn, localDateOf, localDateTimeIn, nextDueDate, zonedToUtc } from "@/lib/date";

describe("sleepDurationMinutes", () => {
  it("measures a night that crosses midnight", () => {
    expect(sleepDurationMinutes("23:10", "06:55")).toBe(465);
  });

  it("measures a night that does not cross midnight", () => {
    expect(sleepDurationMinutes("01:00", "08:30")).toBe(450);
  });

  it("accepts the seconds Postgres returns", () => {
    expect(sleepDurationMinutes("23:10:00", "06:55:00")).toBe(465);
  });

  it("is zero when the two times are the same", () => {
    expect(sleepDurationMinutes("07:00", "07:00")).toBe(0);
  });

  it("returns null rather than a wrong number when a time is missing", () => {
    expect(sleepDurationMinutes(null, "06:55")).toBeNull();
    expect(sleepDurationMinutes("23:10", null)).toBeNull();
    expect(sleepDurationMinutes("", "06:55")).toBeNull();
  });

  it("returns null for a value that is not a time", () => {
    expect(sleepDurationMinutes("half ten", "06:55")).toBeNull();
    expect(sleepDurationMinutes("25:00", "06:55")).toBeNull();
    expect(sleepDurationMinutes("23:99", "06:55")).toBeNull();
  });
});

describe("shortTime", () => {
  it("drops the seconds", () => {
    expect(shortTime("23:10:00")).toBe("23:10");
    expect(shortTime("06:55")).toBe("06:55");
  });

  it("pads a single-digit hour", () => {
    expect(shortTime("6:55")).toBe("06:55");
  });

  it("returns null when there is no time", () => {
    expect(shortTime(null)).toBeNull();
  });
});

describe("isLastNight", () => {
  it("counts this morning", () => {
    expect(isLastNight("2026-12-07", "2026-12-07")).toBe(true);
  });

  it("counts yesterday morning", () => {
    expect(isLastNight("2026-12-06", "2026-12-07")).toBe(true);
  });

  it("crosses a month boundary", () => {
    expect(isLastNight("2026-11-30", "2026-12-01")).toBe(true);
  });

  it("does not count an older night", () => {
    expect(isLastNight("2026-12-01", "2026-12-07")).toBe(false);
  });

  it("does not count a missing night", () => {
    expect(isLastNight(null, "2026-12-07")).toBe(false);
  });
});

describe("time zone aware rendering", () => {
  it("reads an instant as the user's own date, not UTC", () => {
    // 23:30 on the 6th in London is still the 6th, though UTC has rolled over.
    expect(localDateOf("2026-12-06T23:30:00Z", "Europe/London")).toBe("2026-12-06");
    // The same instant is already the 7th in Tokyo.
    expect(localDateOf("2026-12-06T23:30:00Z", "Asia/Tokyo")).toBe("2026-12-07");
  });

  it("shows a time in the user's own zone", () => {
    expect(dateTimeIn("2026-12-07T08:00:00Z", "Europe/London")).toContain("08:00");
    expect(dateTimeIn("2026-12-07T08:00:00Z", "Asia/Tokyo")).toContain("17:00");
  });

  it("does not throw on a bad value", () => {
    expect(localDateOf("not a date", "Europe/London")).toBe("not a date");
    expect(dateTimeIn("not a date", "Mars/Olympus")).toBe("not a date");
  });
});

describe("zonedToUtc", () => {
  it("keeps a London winter time as the same wall clock", () => {
    // 18:30 in London in December is 18:30 UTC.
    expect(zonedToUtc("2026-12-10T18:30", "Europe/London")).toBe("2026-12-10T18:30:00.000Z");
  });

  it("shifts a London summer time by one hour", () => {
    // 18:30 in London in July is 17:30 UTC.
    expect(zonedToUtc("2026-07-10T18:30", "Europe/London")).toBe("2026-07-10T17:30:00.000Z");
  });

  it("handles a zone ahead of UTC", () => {
    // 09:00 in Tokyo is 00:00 UTC the same day.
    expect(zonedToUtc("2026-12-10T09:00", "Asia/Tokyo")).toBe("2026-12-10T00:00:00.000Z");
  });

  it("handles a zone behind UTC, crossing to the previous day", () => {
    // 21:00 in New York in December is 02:00 UTC the next day.
    expect(zonedToUtc("2026-12-10T21:00", "America/New_York")).toBe("2026-12-11T02:00:00.000Z");
  });

  it("round-trips a local time back to the same wall clock", () => {
    // An edit pre-fills from the stored instant and must not shift the time.
    for (const zone of ["Europe/London", "Asia/Tokyo", "America/New_York"]) {
      const local = "2026-07-10T18:30";
      const instant = zonedToUtc(local, zone)!;
      expect(localDateTimeIn(instant, zone)).toBe(local);
    }
  });

  it("returns an empty value for something that is not a date", () => {
    expect(localDateTimeIn("not a date", "Europe/London")).toBe("");
  });

  it("returns null for anything that is not a local date and time", () => {
    expect(zonedToUtc("tomorrow", "Europe/London")).toBeNull();
    expect(zonedToUtc("", "Europe/London")).toBeNull();
  });
});

describe("nextDueDate", () => {
  it("adds a month for a monthly bill", () => {
    expect(nextDueDate("2026-12-10", "monthly")).toBe("2027-01-10");
  });

  it("clamps a day that does not exist in the target month", () => {
    // The 31st becomes the 28th in February, not the 3rd of March.
    expect(nextDueDate("2027-01-31", "monthly")).toBe("2027-02-28");
    // And the 29th in a non-leap year.
    expect(nextDueDate("2027-01-29", "monthly")).toBe("2027-02-28");
  });

  it("handles a leap year", () => {
    expect(nextDueDate("2028-01-31", "monthly")).toBe("2028-02-29");
  });

  it("adds a week, a quarter and a year", () => {
    expect(nextDueDate("2026-12-10", "weekly")).toBe("2026-12-17");
    expect(nextDueDate("2026-12-10", "quarterly")).toBe("2027-03-10");
    expect(nextDueDate("2026-12-10", "annual")).toBe("2027-12-10");
  });

  it("crosses a year boundary", () => {
    expect(nextDueDate("2026-12-20", "monthly")).toBe("2027-01-20");
    expect(nextDueDate("2026-12-30", "weekly")).toBe("2027-01-06");
  });

  it("returns nothing for a one-off bill", () => {
    expect(nextDueDate("2026-12-10", "one_off")).toBeNull();
  });

  it("returns nothing for a value that is not a date", () => {
    expect(nextDueDate("soon", "monthly")).toBeNull();
  });
});

describe("plural", () => {
  it("uses the singular for one", () => {
    expect(plural(1, "bill")).toBe("1 bill");
  });

  it("uses the plural for none and for many", () => {
    expect(plural(0, "bill")).toBe("0 bills");
    expect(plural(3, "bill")).toBe("3 bills");
  });

  it("takes an irregular plural", () => {
    expect(plural(2, "family commitment")).toBe("2 family commitments");
    expect(plural(1, "application", "applications")).toBe("1 application");
  });
});
