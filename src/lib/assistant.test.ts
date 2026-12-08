import { describe, expect, it } from "vitest";
import { answerQuestion } from "@/lib/assistant";
import type { TodayData } from "@/lib/dashboard";

/**
 * A fixed set of rows, so the answers can be checked by hand. Nothing here
 * comes from the live database.
 */
function data(overrides: Partial<TodayData> = {}): TodayData {
  const base = {
    today: "2026-12-07",
    timezone: "Europe/London",
    currency: "GBP",
    greeting: "Good morning",
    displayName: "Reviewer",
    enabledModules: [],
    errors: [],
    briefing: [],
    weight: {
      hasData: true,
      latestKg: 95.5,
      latestOn: "2026-12-07",
      previousKg: 95.8,
      startingKg: 96,
      targetKg: 80,
      lostKg: 0.5,
      remainingKg: 15.5,
      progressPct: 3,
      trend: [
        { on: "2026-11-28", kg: 96 },
        { on: "2026-12-07", kg: 95.5 },
      ],
    },
    nutrition: {
      hasData: true,
      kcal: 1008,
      proteinG: 91,
      carbsG: 83,
      fatG: 31,
      fibreG: 14,
      kcalTarget: 2000,
      proteinTargetG: 160,
      targetsSet: true,
      kcalRemaining: 992,
      proteinRemainingG: 69,
      entryCount: 3,
    },
    activity: {
      hasData: true,
      steps: 7300,
      stepTarget: 6000,
      stepsRemaining: 0,
      walkMinutes: 0,
      activeMinutes: 0,
    },
    water: { hasData: true, ml: 1750, targetMl: 2500 },
    sleep: {
      hasData: true,
      isLastNight: true,
      durationMin: 465,
      targetHours: 8,
      bedtime: "23:10:00",
      wakeTime: "06:55:00",
      quality: null,
      sleptOn: "2026-12-07",
    },
    workout: { hasData: true, name: "Session", completed: true, durationMin: 40, exercisesLogged: 0 },
    finance: {
      hasData: true,
      assets: 9000,
      liabilities: 500,
      netWorth: 8010,
      monthIncome: 3400,
      monthExpenses: 1467,
      totalDebt: 0,
      debtCount: 0,
      accountsCount: 2,
    },
    bills: {
      hasData: true,
      monthlyTotal: 0,
      dueSoon: [{ id: "b1", name: "Council tax", amount: 180, nextDueOn: "2026-12-10" }],
    },
    family: { hasData: false, upcoming: [], membersCount: 0 },
    goals: {
      hasData: true,
      active: [
        {
          id: "g1",
          title: "Get below 90 kg",
          category: "health",
          target: 90,
          current: 95.5,
          unit: "kg",
          deadline: "2027-02-05",
        },
      ],
    },
    career: { hasData: false, currentRole: null, employer: null, openApplications: 0, activeProjects: 0 },
    tasks: { hasData: true, tasks: [{ id: "t1", title: "Walk", moduleKey: "core", done: true, timeBlock: null }] },
    reminders: { hasData: false, items: [] },
  };
  return { ...(base as unknown as TodayData), ...overrides };
}

describe("answerQuestion", () => {
  it("answers a net worth question with the real figures", () => {
    const a = answerQuestion("What is my net worth?", data());
    expect(a.matched).toBe(true);
    expect(a.text).toContain("£8,010");
    expect(a.text).toContain("£9,000");
    expect(a.basis).toContain("2 accounts");
  });

  it("says so when there is no net worth to report", () => {
    const d = data();
    d.finance.accountsCount = 0;
    d.finance.debtCount = 0;
    const a = answerQuestion("net worth?", d);
    expect(a.text).toContain("no accounts or debts");
  });

  it("answers a spending question from this month's entries", () => {
    const a = answerQuestion("how much have I spent this month?", data());
    expect(a.text).toContain("£1,467");
    expect(a.text).toContain("£3,400");
  });

  it("describes a weight trend from the stored entries", () => {
    const a = answerQuestion("how is my weight trending?", data());
    expect(a.text).toContain("95.5 kg");
    expect(a.text).toContain("down 0.5 kg");
    expect(a.basis).toContain("2 weight entries");
  });

  it("lists what is due with amounts and dates", () => {
    const a = answerQuestion("what is due?", data());
    expect(a.text).toContain("Council tax");
    expect(a.text).toContain("£180");
    expect(a.text).toContain("2026-12-10");
  });

  it("says nothing is due when nothing is", () => {
    const d = data();
    d.bills.dueSoon = [];
    expect(answerQuestion("what is due?", d).text).toContain("Nothing is due");
  });

  it("reports a stale sleep entry instead of calling it last night", () => {
    const d = data();
    d.sleep.isLastNight = false;
    d.sleep.sleptOn = "2026-12-01";
    const a = answerQuestion("how did I sleep?", d);
    expect(a.text).toContain("2026-12-01");
    expect(a.text).toContain("not last night");
  });

  it("refuses an unsupported question instead of guessing", () => {
    const a = answerQuestion("should I buy a car?", data());
    expect(a.matched).toBe(false);
    expect(a.text).toContain("I can answer questions about");
    expect(a.basis).toBe("no matching question");
  });

  it("never invents a figure for an empty area", () => {
    const d = data();
    d.weight.hasData = false;
    d.weight.latestKg = null;
    d.weight.trend = [];
    expect(answerQuestion("weight?", d).text).toContain("no weight entries");
  });
});
