import type { ForecastHour } from "../../shared";
import { formatCalendarDate } from "@/lib/dates";
import { householdHourKey } from "@/lib/household-date";

/** Slice the hourly forecast down to the CURRENT household hour onward. Open-Meteo's
 * `hourly` block always starts at midnight of the requested day, so rendering the raw array
 * verbatim shows hours that already passed (at 21:45, the first 22 rows would be history).
 * `hour.time` is an offset-free household-local wall time (`YYYY-MM-DDTHH:mm`, per the port's
 * `timezone=<household IANA>` request), so it is compared as text with the current wall hour
 * in `timezone` — never parsed as browser-local time, since a kiosk's browser and the household
 * may be in different zones. A null `timezone` (no settings yet) falls back to the browser's.
 */
export function sliceUpcomingHours(
  hourly: readonly ForecastHour[],
  nowMs: number,
  timezone?: string | null
): ForecastHour[] {
  const currentHour = householdHourKey(nowMs, timezone);
  const index = hourly.findIndex((hour) => hour.time.slice(0, 13) >= currentHour);
  return index === -1 ? [] : hourly.slice(index);
}

/** `HH:mm` of an offset-free household-local wall time (`YYYY-MM-DDTHH:mm`). The text already is
 * household time, so it is read as text, never parsed in the browser's zone. Both household
 * languages write times as 24-hour `HH:mm`. */
export function formatHourLabel(iso: string, _language?: string): string {
  return iso.slice(11, 16);
}

/** Short weekday + day-of-month (e.g. "Fri 5" / "vie 5") of a calendar date in the household
 * language. */
export function formatDayLabel(dateOnly: string, language: string): string {
  return formatCalendarDate(dateOnly, language, "weekdayDay");
}
