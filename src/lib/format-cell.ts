import { money } from "@/lib/date";
import { shortTime } from "@/lib/health";
import type { ViewColumn } from "@/lib/module-views";

/**
 * How one stored value is shown in a record table.
 *
 * Shared by the server page and the client row, so a value cannot be
 * formatted one way when listed and another way when edited.
 */
export function formatCell(
  value: unknown,
  format: ViewColumn["format"],
  currency: string,
): string {
  if (value === null || value === undefined || value === "") return "—";
  switch (format) {
    case "money":
      return money(Number(value), currency);
    case "number":
      return Number(value).toLocaleString("en-GB");
    case "date":
      return String(value).slice(0, 10);
    case "time":
      return shortTime(String(value)) ?? String(value);
    case "bool":
      return value ? "Yes" : "No";
    default:
      return String(value);
  }
}
