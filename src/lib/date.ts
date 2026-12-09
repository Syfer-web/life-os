/**
 * Dates are the user's local dates, never the server's.
 *
 * A weight logged at 23:30 in London is "today" in London even when the
 * server has already rolled over to tomorrow in UTC. Every daily log in the
 * database stores a `date`, and that date is produced here.
 *
 * Every helper takes an untrusted time zone and falls back rather than
 * throwing: a bad value in the profile must not take the page down.
 */

const FALLBACK_TIME_ZONE = "Europe/London";
const CURRENCY_CODES = new Set<string>(Intl.supportedValuesOf("currency"));

export function safeTimeZone(timeZone: string | null | undefined): string {
  if (!timeZone) return FALLBACK_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone });
    return timeZone;
  } catch {
    return FALLBACK_TIME_ZONE;
  }
}

export function todayIn(timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTimeZone(timeZone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function startOfMonth(isoDate: string): string {
  return `${isoDate.slice(0, 7)}-01`;
}

export function greetingIn(timeZone: string): "Good morning" | "Good afternoon" | "Good evening" {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: safeTimeZone(timeZone),
      hour: "numeric",
      hour12: false,
    }).format(new Date()),
  );
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function longDateIn(isoDate: string, timeZone: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: safeTimeZone(timeZone),
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(y, m - 1, d, 12)));
}

/** The user's local date for an instant, as YYYY-MM-DD. */
export function localDateOf(iso: string, timeZone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTimeZone(timeZone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** "7 Dec 2026, 09:00" in the user's own time zone. */
export function dateTimeIn(iso: string, timeZone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 16).replace("T", " ");
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: safeTimeZone(timeZone),
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

/**
 * Convert a wall-clock date and time in the user's own time zone into the
 * instant to store.
 *
 * `datetime-local` inputs give "2026-12-10T18:30" with no offset. Parsing that
 * on the server would read it as UTC, which silently shifts every event by the
 * user's offset.
 */
export function zonedToUtc(local: string, timeZone: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local.trim());
  if (!match) return null;
  const [y, m, d, hh, mm] = match.slice(1).map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  return new Date(guess - zoneOffsetMs(new Date(guess), timeZone)).toISOString();
}

/** How far ahead of UTC a zone is at a given instant, in milliseconds. */
function zoneOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTimeZone(timeZone),
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") % 24,
    get("minute"),
    get("second"),
  );
  return asUtc - date.getTime();
}

/**
 * The wall-clock date and time in the user's zone, as a `datetime-local`
 * value. The inverse of `zonedToUtc`, so an edited event keeps its instant.
 */
export function localDateTimeIn(iso: string, timeZone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTimeZone(timeZone),
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}-${get("month")}-${get("day")}T${hour}:${get("minute")}`;
}

/**
 * The date a recurring bill falls due next, from the one it was due on.
 *
 * The day is clamped to the length of the target month, so a bill due on the
 * 31st becomes the 28th in February rather than rolling into March.
 */
export function nextDueDate(current: string, frequency: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(current);
  if (!match) return null;
  const [y, m, d] = match.slice(1).map(Number);

  if (frequency === "one_off") return null;
  if (frequency === "weekly") return shiftDays(y, m, d, 7);
  const months = frequency === "quarterly" ? 3 : frequency === "annual" ? 12 : 1;

  const targetMonth = m - 1 + months;
  const year = y + Math.floor(targetMonth / 12);
  const month = ((targetMonth % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = Math.min(d, lastDay);
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function shiftDays(y: number, m: number, d: number, days: number): string {
  const next = new Date(Date.UTC(y, m - 1, d + days));
  return next.toISOString().slice(0, 10);
}

export function money(amount: number | null | undefined, currency = "GBP"): string {
  if (amount === null || amount === undefined) return "—";
  const code = CURRENCY_CODES.has(currency.toUpperCase()) ? currency.toUpperCase() : null;
  // Whole amounts read better without pence, but rounding £0.49 to "£0" is a
  // lie, so anything with pence keeps two decimal places.
  const hasPence = !Number.isInteger(amount);
  // An unrecognised code must not put a made-up symbol on screen: show the
  // number on its own rather than "ZZZ 1,240".
  return new Intl.NumberFormat(
    "en-GB",
    code
      ? {
          style: "currency",
          currency: code,
          minimumFractionDigits: hasPence ? 2 : 0,
          maximumFractionDigits: 2,
        }
      : { maximumFractionDigits: 2 },
  ).format(amount);
}
