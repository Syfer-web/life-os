import { describe, expect, it } from "vitest";
import { mergeBills, netWorthFrom, nextDueFromDay } from "@/lib/finance";

describe("netWorthFrom", () => {
  it("subtracts a liability however the balance was typed", () => {
    const negative = netWorthFrom(
      [
        { balance: 2850.4, is_asset: true },
        { balance: 6400, is_asset: true },
        { balance: -1240, is_asset: false },
      ],
      [],
    );
    const positive = netWorthFrom(
      [
        { balance: 2850.4, is_asset: true },
        { balance: 6400, is_asset: true },
        { balance: 1240, is_asset: false },
      ],
      [],
    );
    expect(negative.netWorth).toBe(8010.4);
    expect(positive.netWorth).toBe(8010.4);
    expect(negative.liabilities).toBe(1240);
  });

  it("subtracts a debt that is not attached to an account", () => {
    const result = netWorthFrom([{ balance: 5000, is_asset: true }], [
      { balance: 1500, account_id: null },
    ]);
    expect(result.netWorth).toBe(3500);
    expect(result.debtsTotal).toBe(1500);
  });

  it("does not count a debt twice when it is attached to a liability account", () => {
    const accountId = "a1";
    const result = netWorthFrom(
      [
        { balance: 5000, is_asset: true },
        { balance: -1500, is_asset: false },
      ],
      [{ balance: 1500, account_id: accountId }],
    );
    expect(result.netWorth).toBe(3500);
    expect(result.debtsTotal).toBe(1500);
    expect(result.unlinkedDebts).toBe(0);
  });

  it("is zero when there is nothing recorded", () => {
    expect(netWorthFrom([], []).netWorth).toBe(0);
  });
});

describe("nextDueFromDay", () => {
  it("uses this month when the day has not passed", () => {
    expect(nextDueFromDay(15, "2026-12-07")).toBe("2026-12-15");
  });

  it("rolls into next month when the day has passed", () => {
    expect(nextDueFromDay(1, "2026-12-07")).toBe("2027-01-01");
  });

  it("counts a bill due today as due today", () => {
    expect(nextDueFromDay(7, "2026-12-07")).toBe("2026-12-07");
  });

  it("clamps to the last day of a short month", () => {
    expect(nextDueFromDay(31, "2026-02-10")).toBe("2026-02-28");
  });

  it("rejects a day that is not a day of the month", () => {
    expect(nextDueFromDay(0, "2026-12-07")).toBeNull();
    expect(nextDueFromDay(32, "2026-12-07")).toBeNull();
  });
});

describe("mergeBills", () => {
  const today = "2026-12-07";
  const horizon = "2026-12-14";

  it("shows a bill from either module", () => {
    const result = mergeBills(
      [{ id: "f1", name: "Gym", amount: 30, next_due_on: "2026-12-10", frequency: "monthly" }],
      [{ id: "h1", name: "Council tax", amount: 165, due_day: 12, frequency: "monthly" }],
      today,
      horizon,
    );
    expect(result.all).toHaveLength(2);
    expect(result.dueSoon.map((b) => b.name)).toEqual(["Gym", "Council tax"]);
    expect(result.monthlyTotal).toBe(195);
  });

  it("counts the same real-world bill once when it is in both modules", () => {
    const result = mergeBills(
      [{ id: "f1", name: "Broadband", amount: 32, next_due_on: "2026-12-20", frequency: "monthly" }],
      [{ id: "h1", name: "  broadband ", amount: 32, due_day: 12, frequency: "monthly" }],
      today,
      horizon,
    );
    expect(result.all).toHaveLength(1);
    expect(result.monthlyTotal).toBe(32);
    // the earliest of the two due dates wins
    expect(result.all[0].nextDueOn).toBe("2026-12-12");
  });

  it("leaves bills with the same name but different amounts alone", () => {
    const result = mergeBills(
      [],
      [
        { id: "h1", name: "Energy", amount: 95, due_day: 12, frequency: "monthly" },
        { id: "h2", name: "Energy", amount: 120, due_day: 12, frequency: "monthly" },
      ],
      today,
      horizon,
    );
    expect(result.all).toHaveLength(2);
    expect(result.monthlyTotal).toBe(215);
  });

  it("leaves out a bill whose stored date has already passed", () => {
    const result = mergeBills(
      [{ id: "f1", name: "Old bill", amount: 40, next_due_on: "2026-01-05", frequency: "monthly" }],
      [],
      today,
      horizon,
    );
    expect(result.dueSoon).toHaveLength(0);
    expect(result.monthlyTotal).toBe(40);
  });

  it("leaves out bills due after the horizon", () => {
    const result = mergeBills(
      [{ id: "f1", name: "Rent", amount: 1150, next_due_on: "2027-01-01", frequency: "monthly" }],
      [],
      today,
      horizon,
    );
    expect(result.dueSoon).toHaveLength(0);
    expect(result.monthlyTotal).toBe(1150);
  });
});
