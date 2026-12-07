/**
 * Money and bills.
 *
 * These are the rules the dashboard totals follow, kept as pure functions so
 * they can be tested against hand-calculated numbers instead of being buried
 * inside the page that renders them.
 */

export type AccountRow = {
  balance: unknown;
  is_asset: unknown;
  account_type?: unknown;
};

export type DebtRow = {
  balance: unknown;
  /** Set when the debt is already represented by a liability account. */
  account_id?: unknown;
};

export type BillRow = {
  id: string;
  name: string;
  amount: unknown;
  next_due_on?: string | null;
  due_day?: number | null;
  frequency?: string | null;
};

const num = (v: unknown): number => (typeof v === "number" ? v : Number(v ?? 0) || 0);

/**
 * Net worth.
 *
 * assets        - the balance of every account marked as an asset
 * liabilities   - what is owed on accounts marked as liabilities. The balance
 *                 may be typed either way round (some people enter -1,240,
 *                 others 1,240), so the amount owed is the magnitude.
 * unlinkedDebts - debts recorded in the debts table that are NOT attached to a
 *                 liability account. A debt attached to an account is already
 *                 counted through that account's balance, so counting it again
 *                 would understate net worth twice over.
 *
 * Net worth is assets - liabilities - unlinkedDebts.
 */
export function netWorthFrom(accounts: AccountRow[], debts: DebtRow[]) {
  const assets = accounts
    .filter((a) => a.is_asset)
    .reduce((sum, a) => sum + num(a.balance), 0);
  const liabilities = accounts
    .filter((a) => !a.is_asset)
    .reduce((sum, a) => sum + Math.abs(num(a.balance)), 0);
  const debtsTotal = debts.reduce((sum, d) => sum + num(d.balance), 0);
  const unlinkedDebts = debts
    .filter((d) => !d.account_id)
    .reduce((sum, d) => sum + num(d.balance), 0);

  return {
    assets,
    liabilities,
    debtsTotal,
    unlinkedDebts,
    netWorth: assets - liabilities - unlinkedDebts,
  };
}

/**
 * Next date a monthly bill falls due, given the day of the month it is paid on.
 * Clamps to the last day of short months, so a bill due on the 31st still shows
 * in February.
 */
export function nextDueFromDay(dueDay: number, today: string): string | null {
  if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) return null;
  const [year, month, day] = today.split("-").map(Number);
  const clamp = (y: number, m: number) => {
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return new Date(Date.UTC(y, m - 1, Math.min(dueDay, daysInMonth)));
  };
  let due = clamp(year, month);
  if (due.getUTCDate() < day) due = clamp(year, month + 1);
  return due.toISOString().slice(0, 10);
}

export type MergedBill = {
  id: string;
  name: string;
  amount: number;
  nextDueOn: string | null;
  frequency: string;
  source: "finance" | "home";
  duplicateOf: string | null;
};

const normaliseName = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Bills can be entered in two places: the finance module (`bills`, which stores
 * a next due date) and the home module (`home_bills`, which stores a day of the
 * month). Both are shown, but the same real-world bill must not be counted
 * twice, so entries that share a name and an amount are treated as one bill and
 * the earliest due date wins.
 *
 * This is a stopgap. The proper fix is a single bill record that both modules
 * display, which belongs with the finance module build.
 */
export function mergeBills(
  financeBills: BillRow[],
  homeBills: BillRow[],
  today: string,
  horizon: string,
) {
  const rows: MergedBill[] = [
    ...financeBills.map((b) => ({
      id: b.id,
      name: b.name,
      amount: num(b.amount),
      nextDueOn: b.next_due_on ?? nextDueFromDay(Number(b.due_day), today),
      frequency: b.frequency ?? "monthly",
      source: "finance" as const,
      duplicateOf: null as string | null,
    })),
    ...homeBills.map((b) => ({
      id: b.id,
      name: b.name,
      amount: num(b.amount),
      nextDueOn: nextDueFromDay(Number(b.due_day), today),
      frequency: b.frequency ?? "monthly",
      source: "home" as const,
      duplicateOf: null as string | null,
    })),
  ];

  const byKey = new Map<string, MergedBill>();
  for (const row of rows) {
    const key = `${normaliseName(row.name)}|${row.amount.toFixed(2)}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, row);
      continue;
    }
    row.duplicateOf = existing.id;
    if (row.nextDueOn && (!existing.nextDueOn || row.nextDueOn < existing.nextDueOn)) {
      existing.nextDueOn = row.nextDueOn;
    }
  }

  const all = [...byKey.values()];
  const dueSoon = all
    // A stored date that has already passed is overdue, not "due soon"; the
    // app never advances next_due_on, so without the lower bound a stale bill
    // would sit in this list forever.
    .filter((b) => b.nextDueOn && b.nextDueOn >= today && b.nextDueOn <= horizon)
    .sort((a, b) => (a.nextDueOn as string).localeCompare(b.nextDueOn as string))
    .slice(0, 5);
  const monthlyTotal = all
    .filter((b) => b.frequency === "monthly")
    .reduce((sum, b) => sum + b.amount, 0);

  return { all, dueSoon, monthlyTotal };
}
