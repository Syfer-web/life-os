/**
 * Small health calculations that must be right, kept as pure functions so
 * they can be tested against hand-calculated numbers.
 */

/**
 * Minutes between bedtime and wake time, for a night that crosses midnight.
 *
 * "23:10" → "06:55" is 465 minutes. Times are HH:MM or HH:MM:SS as Postgres
 * returns them. If either time is missing or unparseable the answer is null,
 * so the caller can show "not recorded" rather than a wrong number.
 */
export function sleepDurationMinutes(
  bedtime: string | null | undefined,
  wakeTime: string | null | undefined,
): number | null {
  const toMinutes = (value: string | null | undefined): number | null => {
    if (!value) return null;
    const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(value.trim());
    if (!match) return null;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) return null;
    return hours * 60 + minutes;
  };

  const bed = toMinutes(bedtime);
  const wake = toMinutes(wakeTime);
  if (bed === null || wake === null) return null;

  // A night that ends earlier in the clock than it started crossed midnight.
  const span = wake >= bed ? wake - bed : 24 * 60 - bed + wake;
  return span;
}

/** HH:MM for display, from whatever Postgres returns (HH:MM or HH:MM:SS). */
export function shortTime(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
  return match ? `${match[1].padStart(2, "0")}:${match[2]}` : null;
}

/**
 * Whether a sleep entry counts as "last night". `slept_on` is the morning the
 * person woke up, so last night is today or yesterday.
 */
export function isLastNight(sleptOn: string | null | undefined, today: string): boolean {
  if (!sleptOn) return false;
  if (sleptOn === today) return true;
  const [y, m, d] = today.split("-").map(Number);
  const yesterday = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
  return sleptOn === yesterday;
}

/** "1 bill" / "2 bills" — the pluralisation the dashboard was missing. */
export function plural(count: number, singular: string, pluralForm?: string): string {
  const word = count === 1 ? singular : (pluralForm ?? `${singular}s`);
  return `${count} ${word}`;
}
