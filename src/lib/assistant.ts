/**
 * "Ask your data" - questions answered from the person's own rows.
 *
 * This is deliberately not a language model. Every answer here is calculated
 * from stored rows by code that can be read and tested, so a wrong answer is a
 * bug rather than a guess. Free-form questions that are not covered say so
 * instead of inventing something.
 */

import type { TodayData } from "@/lib/dashboard";
import { money } from "@/lib/date";
import { plural } from "@/lib/health";

export type Answer = {
  /** The question this answers, so the history reads as a conversation. */
  question: string;
  text: string;
  /** What the answer was based on, shown under the reply. */
  basis: string;
  matched: boolean;
};

export const SUGGESTED_QUESTIONS = [
  "What is my net worth?",
  "How much have I spent this month?",
  "How is my weight trending?",
  "What is due in the next week?",
  "How are my goals going?",
  "How did I sleep?",
];

type Intent = {
  id: string;
  /** Lower-case keywords; a question matches if any of them appear. */
  keywords: string[];
  answer: (d: TodayData) => { text: string; basis: string };
};

const INTENTS: Intent[] = [
  {
    id: "net-worth",
    keywords: ["net worth", "networth", "how much am i worth", "total money", "assets"],
    answer: (d) => ({
      text:
        d.finance.accountsCount === 0 && d.finance.debtCount === 0
          ? "You have no accounts or debts recorded yet, so there is no net worth to report."
          : `Your net worth is ${money(d.finance.netWorth, d.currency)}. That is ${money(
              d.finance.assets,
              d.currency,
            )} in assets, ${money(d.finance.liabilities, d.currency)} owed on liability accounts and ${money(
              d.finance.totalDebt,
              d.currency,
            )} of debt in total.`,
      basis: `${plural(d.finance.accountsCount, "account")} and ${plural(d.finance.debtCount, "debt")} in your data`,
    }),
  },
  {
    id: "spending",
    keywords: ["spent", "spend", "spending", "expenses", "outgoings"],
    answer: (d) => ({
      text: `You have spent ${money(d.finance.monthExpenses, d.currency)} this month and received ${money(
        d.finance.monthIncome,
        d.currency,
      )}.`,
      basis: `income and expense entries dated in ${d.today.slice(0, 7)}`,
    }),
  },
  {
    id: "income",
    keywords: ["income", "earned", "salary", "paid in"],
    answer: (d) => ({
      text: `You have received ${money(d.finance.monthIncome, d.currency)} this month.`,
      basis: `income entries dated in ${d.today.slice(0, 7)}`,
    }),
  },
  {
    id: "weight",
    keywords: ["weight", "weigh", "kg", "losing", "gaining"],
    answer: (d) => {
      if (!d.weight.hasData || d.weight.latestKg === null) {
        return { text: "You have no weight entries yet.", basis: "weight entries" };
      }
      const trend = d.weight.trend;
      const first = trend[0];
      const change = trend.length > 1 ? d.weight.latestKg - first.kg : null;
      return {
        text:
          `Your latest weight is ${d.weight.latestKg.toFixed(1)} kg` +
          (change !== null
            ? `, ${change >= 0 ? "up" : "down"} ${Math.abs(change).toFixed(1)} kg over your last ${trend.length} entries`
            : "") +
          (d.weight.targetKg ? `. Your target is ${d.weight.targetKg.toFixed(0)} kg.` : "."),
        basis: `${plural(trend.length, "weight entry", "weight entries")}${
          first ? ` since ${first.on}` : ""
        }`,
      };
    },
  },
  {
    id: "food",
    keywords: ["calories", "kcal", "protein", "eaten", "food", "macros"],
    answer: (d) => ({
      text: d.nutrition.hasData
        ? `Today you have logged ${d.nutrition.kcal.toLocaleString("en-GB")} kcal and ${d.nutrition.proteinG} g of protein${
            d.nutrition.targetsSet
              ? `, against a target of ${d.nutrition.kcalTarget.toLocaleString("en-GB")} kcal and ${d.nutrition.proteinTargetG} g`
              : ""
          }.`
        : "Nothing is logged in your food diary today.",
      basis: `${plural(d.nutrition.entryCount, "food entry", "food entries")} today`,
    }),
  },
  {
    id: "steps",
    keywords: ["steps", "walk", "walked", "active"],
    answer: (d) => ({
      text:
        d.activity.stepsRemaining > 0
          ? `You are on ${d.activity.steps.toLocaleString("en-GB")} steps, ${d.activity.stepsRemaining.toLocaleString("en-GB")} short of today's target.`
          : `You have reached your step target with ${d.activity.steps.toLocaleString("en-GB")} steps.`,
      basis: `today's step entry against a target of ${d.activity.stepTarget.toLocaleString("en-GB")}`,
    }),
  },
  {
    id: "due",
    keywords: ["due", "bills", "bill", "upcoming", "next week", "pay"],
    answer: (d) => ({
      text:
        d.bills.dueSoon.length === 0
          ? "Nothing is due in the next seven days."
          : `${plural(d.bills.dueSoon.length, "bill")} due in the next seven days: ${d.bills.dueSoon
              .map((b) => `${b.name} (${money(b.amount, d.currency)}, ${b.nextDueOn})`)
              .join("; ")}.`,
      basis: "bills and household bills with a date inside the next seven days",
    }),
  },
  {
    id: "goals",
    keywords: ["goal", "goals", "target", "progress", "aim"],
    answer: (d) => ({
      text:
        d.goals.active.length === 0
          ? "You have no active goals recorded yet."
          : d.goals.active
              .map((g) =>
                g.target
                  ? `${g.title}: ${g.current ?? 0} of ${g.target}${g.unit ? ` ${g.unit}` : ""}${
                      g.deadline ? ` by ${g.deadline}` : ""
                    }`
                  : `${g.title}${g.deadline ? ` (by ${g.deadline})` : ""}`,
              )
              .join("; ") + ".",
      basis: `${plural(d.goals.active.length, "goal")} in your data`,
    }),
  },
  {
    id: "sleep",
    keywords: ["sleep", "slept", "bed", "rest"],
    answer: (d) => ({
      text: !d.sleep.hasData
        ? "You have no sleep entries yet."
        : d.sleep.isLastNight
          ? `Last night you slept ${formatDuration(d.sleep.durationMin)}, against a target of ${d.sleep.targetHours} hours.`
          : `Your most recent sleep entry is from ${d.sleep.sleptOn}, not last night (${formatDuration(
              d.sleep.durationMin,
            )}).`,
      basis: "your most recent sleep entry",
    }),
  },
  {
    id: "tasks",
    keywords: ["task", "tasks", "to do", "todo", "today"],
    answer: (d) => ({
      text:
        d.tasks.tasks.length === 0
          ? "You have no tasks for today."
          : `${d.tasks.tasks.filter((t) => !t.done).length} of ${d.tasks.tasks.length} tasks are still open today.`,
      basis: "today's task list",
    }),
  },
];

function formatDuration(minutes: number | null): string {
  if (minutes === null) return "an unrecorded amount";
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/**
 * Answer a question from the person's own data.
 *
 * Pure, so the behaviour can be tested against a fixed set of rows.
 */
export function answerQuestion(question: string, d: TodayData): Answer {
  const q = question.trim().toLowerCase();
  for (const intent of INTENTS) {
    if (intent.keywords.some((k) => q.includes(k))) {
      const { text, basis } = intent.answer(d);
      return { question, text, basis, matched: true };
    }
  }
  return {
    question,
    text:
      "I can answer questions about your net worth, spending, income, weight, food, steps, sleep, goals, tasks and what is due. I only answer from the rows in your account, so I cannot give general advice.",
    basis: "no matching question",
    matched: false,
  };
}
