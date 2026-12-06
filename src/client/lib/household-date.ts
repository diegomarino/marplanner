/** Calculations on household time: today's business date, the time of day, a valid zone. Text for
 * people comes from `dates.ts`. Callers obtain the IANA timezone from the shared
 * `useHouseholdSettings` context — MealsManagement is the one remaining exception, still reading
 * it via its own ad-hoc `/api/settings` GET (it has a user-facing retry affordance the shared,
 * non-retrying context can't support) — after the admin surface has been unlocked.
 */

/** The browser's own zone: only a fallback until the household time zone is known. */
export function browserTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** The household time zone, or the browser's while the household one is not known yet. */
export function householdZoneOrBrowser(timezone: string | null | undefined): string {
  return timezone ?? browserTimezone();
}

/** True when `value` is an IANA time zone this browser can format in. */
export function isUsableTimezone(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
}

/** The household's current business date, `YYYY-MM-DD`. Without a zone, the browser's own day. */
export function todayInHouseholdTimezone(timezone: string | null | undefined): string {
  return new Intl.DateTimeFormat("en-CA", timezone ? { timeZone: timezone } : {}).format(
    new Date()
  );
}

function wallClockParts(now: Date, timezone: string | null | undefined): Record<string, string> {
  return Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      ...(timezone ? { timeZone: timezone } : {}),
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value])
  );
}

/** Wall-clock minutes since midnight in the household `timezone`. */
export function householdMinutesOfDay(timezone: string, now: Date = new Date()): number {
  const parts = wallClockParts(now, timezone);
  return Number(parts.hour) * 60 + Number(parts.minute);
}

/** The household's current hour as `YYYY-MM-DDTHH`, the prefix of a local forecast hour. */
export function householdHourKey(nowMs: number, timezone: string | null | undefined): string {
  const parts = wallClockParts(new Date(nowMs), timezone);
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}`;
}

/** The instant a household wall-clock time (`YYYY-MM-DDTHH:mm`, as a `datetime-local` input
 * gives it) names in the household `timezone`, or null for anything else. Across a clock change
 * the earlier of two matching instants is used, and a skipped time moves forward by the gap. */
export function householdWallTimeToInstant(value: string, timezone: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute] = match.map(Number);
  const asUtc = Date.UTC(year, month - 1, day, hour, minute);
  // The zone's offset at a moment: what its wall clock reads, taken as UTC, minus the moment.
  const offsetAt = (instant: number) => {
    const parts = wallClockParts(new Date(instant), timezone);
    return (
      Date.UTC(
        Number(parts.year),
        Number(parts.month) - 1,
        Number(parts.day),
        Number(parts.hour),
        Number(parts.minute)
      ) - instant
    );
  };
  const first = asUtc - offsetAt(asUtc);
  return asUtc - offsetAt(first);
}
