/** The one place that turns dates and times into text (pattern contract F-1).
 *
 * Two kinds of value, never mixed:
 * - a calendar date (`YYYY-MM-DD`: a business date, an all-day event, a meal day) is formatted as
 *   the day it names, in UTC, so no time zone can shift it to the previous or next day;
 * - an instant (epoch ms, ISO timestamp, `Date`) is shown in the household time zone, never the
 *   browser's (FR-003). The device clock beside the weather is the one deliberate exception and
 *   says so in its name.
 *
 * Wording follows the household language: Spanish as `es-ES`, everything else as `en-GB`.
 * Calculations on household time (today's date, minutes since midnight) live in
 * `household-date.ts`.
 */

export function dateLocale(language: string | null | undefined): string {
  return language === "es" ? "es-ES" : "en-GB";
}

/** Upper-cases the first letter only, so "sábado, 5 de diciembre" can open a heading without the
 * CSS `capitalize` that turns it into "Sábado, 5 De Diciembre". */
export function sentenceCase(text: string, language?: string | null): string {
  return text ? text.charAt(0).toLocaleUpperCase(dateLocale(language)) + text.slice(1) : text;
}

export type CalendarDateStyle =
  /** "sábado, 5 de diciembre" · "Saturday 5 December" */
  | "long"
  /** "sáb, 5 dic" · "Sat 5 Dec" */
  | "short"
  /** "5 dic" · "5 Dec" */
  | "dayMonth"
  /** "5 dic 2026" · "5 Dec 2026" */
  | "dayMonthYear"
  /** "sábado" · "Saturday" */
  | "weekday"
  /** "sáb" · "Sat" */
  | "weekdayShort"
  /** "sáb 5" · "Sat 5" */
  | "weekdayDay"
  /** "5" */
  | "day"
  /** "diciembre de 2026" · "December 2026" */
  | "monthYear";

const CALENDAR_DATE_OPTIONS: Record<CalendarDateStyle, Intl.DateTimeFormatOptions> = {
  long: { weekday: "long", day: "numeric", month: "long" },
  short: { weekday: "short", day: "numeric", month: "short" },
  dayMonth: { day: "numeric", month: "short" },
  dayMonthYear: { day: "numeric", month: "short", year: "numeric" },
  weekday: { weekday: "long" },
  weekdayShort: { weekday: "short" },
  weekdayDay: { weekday: "short", day: "numeric" },
  day: { day: "numeric" },
  monthYear: { month: "long", year: "numeric" },
};

/** A calendar date (`YYYY-MM-DD`) as the day it names, whatever the time zone. */
export function formatCalendarDate(
  date: string,
  language: string | null | undefined,
  style: CalendarDateStyle
): string {
  return new Intl.DateTimeFormat(dateLocale(language), {
    ...CALENDAR_DATE_OPTIONS[style],
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));
}

/** "30 nov – 6 dic" · "30 Nov – 6 Dec": the first and last day of a range. */
export function formatCalendarRange(
  from: string,
  to: string,
  language: string | null | undefined
): string {
  return `${formatCalendarDate(from, language, "dayMonth")} – ${formatCalendarDate(to, language, "dayMonth")}`;
}

export type InstantStyle =
  /** "14:35" */
  | "time"
  /** "5 dic 2026" · "5 Dec 2026" */
  | "date"
  /** "5 dic 2026, 14:35" · "5 Dec 2026, 14:35" */
  | "dateTime"
  /** "sáb, 5 dic" · "Sat 5 Dec" */
  | "weekdayDate";

const INSTANT_OPTIONS: Record<InstantStyle, Intl.DateTimeFormatOptions> = {
  time: { hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  date: { day: "numeric", month: "short", year: "numeric" },
  dateTime: {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  },
  weekdayDate: { weekday: "short", day: "numeric", month: "short" },
};

/** An instant in the household time zone. */
export function formatInstant(
  instant: number | string | Date,
  language: string | null | undefined,
  timezone: string,
  style: InstantStyle
): string {
  return new Intl.DateTimeFormat(dateLocale(language), {
    ...INSTANT_OPTIONS[style],
    timeZone: timezone,
  }).format(new Date(instant));
}

/** The device's own wall-clock time ("14:35"). Only for a control that says it shows device
 * time; everything else uses `formatInstant` with the household time zone. */
export function formatDeviceTime(instant: number | Date, language: string | null | undefined) {
  return new Intl.DateTimeFormat(dateLocale(language), INSTANT_OPTIONS.time).format(
    new Date(instant)
  );
}

const RELATIVE_STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
];

/** "hace 3 minutos" · "3 minutes ago", "en 2 horas" · "in 2 hours"; under a minute, "ahora" ·
 * "now". */
export function formatRelative(
  instantMs: number,
  nowMs: number,
  language: string | null | undefined
): string {
  const elapsed = instantMs - nowMs;
  const format = new Intl.RelativeTimeFormat(dateLocale(language), { numeric: "auto" });
  for (const [unit, ms] of RELATIVE_STEPS) {
    if (Math.abs(elapsed) >= ms) return format.format(Math.trunc(elapsed / ms), unit);
  }
  return format.format(0, "second");
}
