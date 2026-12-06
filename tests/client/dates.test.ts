import { describe, expect, it } from "vitest";

import {
  dateLocale,
  formatCalendarDate,
  formatCalendarRange,
  formatDeviceTime,
  formatInstant,
  formatRelative,
  sentenceCase,
} from "@/lib/dates";
import {
  browserTimezone,
  householdZoneOrBrowser,
  householdHourKey,
  householdMinutesOfDay,
  householdWallTimeToInstant,
  isUsableTimezone,
  todayInHouseholdTimezone,
} from "@/lib/household-date";

describe("lib/dates", () => {
  it("writes Spanish as es-ES and every other language as en-GB", () => {
    expect(dateLocale("es")).toBe("es-ES");
    expect(dateLocale("en")).toBe("en-GB");
    expect(dateLocale(null)).toBe("en-GB");
  });

  it("formats a calendar date as the day it names in every style", () => {
    expect(formatCalendarDate("2026-12-05", "es", "long")).toBe("sábado, 5 de diciembre");
    expect(formatCalendarDate("2026-12-05", "en", "long")).toBe("Saturday 5 December");
    expect(formatCalendarDate("2026-12-05", "es", "short")).toBe("sáb, 5 dic");
    expect(formatCalendarDate("2026-12-05", "en", "dayMonth")).toBe("5 Dec");
    expect(formatCalendarDate("2026-12-05", "en", "dayMonthYear")).toBe("5 Dec 2026");
    expect(formatCalendarDate("2026-12-05", "en", "weekday")).toBe("Saturday");
    expect(formatCalendarDate("2026-12-05", "en", "weekdayShort")).toBe("Sat");
    expect(formatCalendarDate("2026-12-05", "es", "weekdayDay")).toBe("sáb 5");
    expect(formatCalendarDate("2026-12-05", "en", "day")).toBe("5");
    expect(formatCalendarDate("2026-12-05", "es", "monthYear")).toBe("diciembre de 2026");
  });

  it("writes a range of calendar dates with an en dash", () => {
    expect(formatCalendarRange("2026-11-30", "2026-12-06", "es")).toBe("30 nov – 6 dic");
  });

  it("shows an instant in the household time zone, not UTC or the browser's", () => {
    const instant = Date.parse("2026-12-05T23:30:00Z");
    expect(formatInstant(instant, "en", "Europe/Madrid", "time")).toBe("00:30");
    expect(formatInstant(instant, "en", "America/New_York", "time")).toBe("18:30");
    expect(formatInstant(instant, "es", "Europe/Madrid", "date")).toBe("6 dic 2026");
    expect(formatInstant(instant, "en", "Europe/Madrid", "dateTime")).toBe("6 Dec 2026, 00:30");
    expect(formatInstant(instant, "en", "Europe/Madrid", "weekdayDate")).toBe("Sun 6 Dec");
  });

  it("formats the device clock without a time zone of its own", () => {
    expect(formatDeviceTime(new Date(2026, 11, 5, 7, 5), "es")).toBe("07:05");
  });

  it("says how long ago or how far ahead an instant is", () => {
    const now = Date.parse("2026-12-05T12:00:00Z");
    expect(formatRelative(now - 20_000, now, "en")).toBe("now");
    expect(formatRelative(now - 3 * 60_000, now, "es")).toBe("hace 3 minutos");
    expect(formatRelative(now + 2 * 3_600_000, now, "en")).toBe("in 2 hours");
    expect(formatRelative(now - 86_400_000, now, "en")).toBe("yesterday");
  });

  it("upper-cases only the first letter of a sentence", () => {
    expect(sentenceCase("sábado, 5 de diciembre", "es")).toBe("Sábado, 5 de diciembre");
    expect(sentenceCase("")).toBe("");
  });
});

describe("lib/household-date", () => {
  it("reads the household business date, time of day and hour", () => {
    const now = new Date("2026-12-05T23:30:00Z");
    expect(householdMinutesOfDay("Europe/Madrid", now)).toBe(30);
    expect(householdMinutesOfDay("America/New_York", now)).toBe(18 * 60 + 30);
    expect(householdHourKey(now.getTime(), "Europe/Madrid")).toBe("2026-12-06T00");
    expect(householdHourKey(now.getTime(), null)).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}$/);
    expect(todayInHouseholdTimezone("Pacific/Kiritimati")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(todayInHouseholdTimezone(null)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("accepts only time zones this browser can use", () => {
    expect(isUsableTimezone("Europe/Madrid")).toBe(true);
    expect(isUsableTimezone("Mars/Olympus")).toBe(false);
    expect(isUsableTimezone("")).toBe(false);
    expect(isUsableTimezone(42)).toBe(false);
    expect(isUsableTimezone(browserTimezone())).toBe(true);
    expect(householdZoneOrBrowser("Europe/Madrid")).toBe("Europe/Madrid");
    expect(householdZoneOrBrowser(null)).toBe(browserTimezone());
  });

  it("turns a household wall-clock time into the instant it names, across clock changes", () => {
    expect(householdWallTimeToInstant("2026-12-06T10:00", "Europe/Madrid")).toBe(
      Date.parse("2026-12-06T09:00:00Z")
    );
    expect(householdWallTimeToInstant("2026-07-06T10:00", "Europe/Madrid")).toBe(
      Date.parse("2026-07-06T08:00:00Z")
    );
    expect(householdWallTimeToInstant("2026-12-06T10:00", "America/New_York")).toBe(
      Date.parse("2026-12-06T15:00:00Z")
    );
    // A time the spring change skips moves forward by the gap, east and west of UTC.
    expect(householdWallTimeToInstant("2026-03-29T02:30", "Europe/Madrid")).toBe(
      Date.parse("2026-03-29T01:30:00Z") // 03:30 CEST
    );
    expect(householdWallTimeToInstant("2026-03-08T02:30", "America/New_York")).toBe(
      Date.parse("2026-03-08T07:30:00Z") // 03:30 EDT
    );
    // A time the autumn change repeats is the earlier of the two, east and west of UTC.
    expect(householdWallTimeToInstant("2026-10-25T02:30", "Europe/Madrid")).toBe(
      Date.parse("2026-10-25T00:30:00Z") // 02:30 CEST, not 02:30 CET
    );
    expect(householdWallTimeToInstant("2026-11-01T01:30", "America/New_York")).toBe(
      Date.parse("2026-11-01T05:30:00Z") // 01:30 EDT, not 01:30 EST
    );
    // A zone ahead of UTC across the date line.
    expect(householdWallTimeToInstant("2026-12-06T10:00", "Pacific/Kiritimati")).toBe(
      Date.parse("2026-12-05T20:00:00Z")
    );
    expect(householdWallTimeToInstant("", "Europe/Madrid")).toBeNull();
    expect(householdWallTimeToInstant("12/06/2026", "Europe/Madrid")).toBeNull();
  });
});
