import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useState } from "react";

import {
  changedDayPeriods,
  DayPeriodRows,
  dayPeriodSaveOrder,
  dayPeriodsProblem,
  saveDayPeriods,
  useDayPeriods,
  type DayPeriodDrafts,
} from "@/admin/DayPeriodsManagement";
import { messages } from "@/i18n/messages";
import { HouseholdSettingsProvider } from "@/lib/householdSettings";
import { LanguageProvider } from "@/i18n";
import type { DayPeriodDTO } from "../../src/shared";

/** The day periods as rows of the Settings page: loading, the rows, the checks on a set of edits
 * and the order of the writes. Settings' own suite covers the one save bar around them.
 *
 * review (P3-a): fences that the "active now" badge is computed
 * from the household timezone in the shared `useHouseholdSettings` context (* retrofit), not the component's own `useState<string>("Europe/Madrid")` fallback default —
 * a distinctive, non-UTC/non-"Europe/Madrid" zone (Pacific/Kiritimati, UTC+14) at an instant
 * that resolves to a DIFFERENT active period in UTC than in the household zone makes a
 * mutation that drops the context wire-up highlight the WRONG period, not one that happens
 * to coincide with the fallback.
 */
vi.mock("@/lib/adminUnlock", () => ({
  useAdminUnlock: () => ({ unlocked: true, setUnlocked: vi.fn() }),
}));

type FetchCall = Parameters<typeof globalThis.fetch>;

const HOUSEHOLD_TIMEZONE = "Pacific/Kiritimati"; // UTC+14

const PERIODS: DayPeriodDTO[] = [
  { id: "morning", labelKey: "dayPeriod.morning", start: "05:00", sortOrder: 0 },
  { id: "afternoon", labelKey: "dayPeriod.afternoon", start: "12:00", sortOrder: 1 },
  { id: "evening", labelKey: "dayPeriod.evening", start: "18:00", sortOrder: 2 },
  { id: "night", labelKey: "dayPeriod.night", start: "21:00", sortOrder: 3 },
];

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

/** A fetch stub for the periods list and the per-period PATCH. `failFirstList` makes the first
 * list call a 500; each PATCH is recorded as `[id, body]` and applied to the stored list.
 */
function stubPeriods({ failFirstList = false }: { failFirstList?: boolean } = {}) {
  let stored: DayPeriodDTO[] = PERIODS.map((p) => ({ ...p }));
  let listCalls = 0;
  const patches: [string, unknown][] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/settings") {
        return jsonResponse({
          locale: { timezone: "Europe/Madrid", language: "en", weekStartDay: 1 },
        });
      }
      if (url === "/api/day-periods") {
        listCalls += 1;
        if (failFirstList && listCalls === 1) return jsonResponse({ message: "boom" }, 500);
        return jsonResponse(stored);
      }
      const match = /^\/api\/day-periods\/(\w+)$/.exec(url);
      if (match && init?.method === "PATCH") {
        const body = JSON.parse(String(init.body)) as { start: string };
        patches.push([match[1], body]);
        stored = stored.map((p) => (p.id === match[1] ? { ...p, start: body.start } : p));
        return jsonResponse(stored.find((p) => p.id === match[1]));
      }
      throw new Error(`unexpected fetch: ${url}`);
    })
  );
  return { patches };
}

/** The rows as Settings draws them, with their own drafts. */
function Rows() {
  const { periods, loadFailed, reload, activePeriodId } = useDayPeriods();
  const [drafts, setDrafts] = useState<DayPeriodDrafts>({});
  if (loadFailed)
    return (
      <button type="button" onClick={() => void reload()}>
        Retry
      </button>
    );
  if (!periods) return null;
  return (
    <DayPeriodRows
      periods={periods}
      drafts={drafts}
      activePeriodId={activePeriodId}
      disabled={false}
      onChange={(id, start) => setDrafts((current) => ({ ...current, [id]: start }))}
    />
  );
}

function renderManagement() {
  render(
    <HouseholdSettingsProvider>
      <LanguageProvider>
        <Rows />
      </LanguageProvider>
    </HouseholdSettingsProvider>
  );
}

describe("Day periods — household timezone drives the active-period badge (#648)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    cleanup();
  });

  it("highlights the period active in the HOUSEHOLD timezone, not the one active in UTC", async () => {
    // Freeze "now" at 20:00 UTC — evening (18:00) is the active period in UTC, but
    // Pacific/Kiritimati (UTC+14) has already wrapped to 10:00 the next day, where morning
    // (05:00) is active. Sanity-check this premise so the test can't pass vacuously.
    const FROZEN_NOW = new Date("2026-01-15T20:00:00.000Z");
    const utcMinutes = FROZEN_NOW.getUTCHours() * 60 + FROZEN_NOW.getUTCMinutes();
    const householdParts = new Intl.DateTimeFormat("en-GB", {
      timeZone: HOUSEHOLD_TIMEZONE,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(FROZEN_NOW);
    const householdHour = parseInt(householdParts.find((p) => p.type === "hour")?.value ?? "0", 10);
    const householdMinute = parseInt(
      householdParts.find((p) => p.type === "minute")?.value ?? "0",
      10
    );
    const householdMinutes = householdHour * 60 + householdMinute;
    expect(utcMinutes).toBeGreaterThanOrEqual(18 * 60); // evening in UTC
    expect(utcMinutes).toBeLessThan(21 * 60);
    expect(householdMinutes).toBeGreaterThanOrEqual(5 * 60); // morning in the household tz
    expect(householdMinutes).toBeLessThan(12 * 60);

    // Only Date is faked — setTimeout/setInterval stay real so findByTestId's internal
    // polling (and the component's own next-minute alignment timer) keep working normally
    // (meals-board.test.tsx precedent).
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(FROZEN_NOW);

    vi.stubGlobal(
      "fetch",
      vi.fn(async (...args: FetchCall) => {
        const [input] = args;
        const url = String(input);
        if (url === "/api/settings") {
          return jsonResponse({
            locale: { timezone: HOUSEHOLD_TIMEZONE, language: "en", weekStartDay: 1 },
          });
        }
        if (url === "/api/day-periods") return jsonResponse(PERIODS);
        throw new Error(`unexpected fetch: ${url}`);
      })
    );

    renderManagement();

    await waitFor(() => {
      expect(screen.getByTestId("day-period-morning")).toHaveTextContent("Active now");
    });
    expect(screen.getByTestId("day-period-evening")).not.toHaveTextContent("Active now");
  });
});

describe("Day periods — rows and writes", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  it("shows each period's editable start and the end that follows from the next start", async () => {
    stubPeriods();
    renderManagement();
    const morning = await screen.findByTestId("day-period-morning");
    expect(morning).toHaveTextContent("– 12:00");
    fireEvent.change(screen.getByTestId("day-periods-start-input-afternoon"), {
      target: { value: "13:00" },
    });
    // The end of the period before moves with the edited start.
    expect(screen.getByTestId("day-period-morning")).toHaveTextContent("– 13:00");
    expect(screen.getByLabelText("Start of Afternoon")).toHaveValue("13:00");
  });

  it("offers Retry when the list cannot be loaded", async () => {
    stubPeriods({ failFirstList: true });
    renderManagement();
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    expect(await screen.findByTestId("day-period-night")).toBeInTheDocument();
  });

  it("counts only the starts that differ from the stored ones", () => {
    expect(changedDayPeriods(PERIODS, { morning: "05:00", evening: "19:00" })).toEqual(["evening"]);
  });

  it("says in words why a set of starts cannot be saved", () => {
    const t = (key: keyof typeof messages.en) => messages.en[key];
    expect(dayPeriodsProblem(PERIODS, { evening: "19:00" }, t)).toBeNull();
    expect(dayPeriodsProblem(PERIODS, { afternoon: "04:00" }, t)).toBe(
      "Afternoon must start after Morning."
    );
    expect(dayPeriodsProblem(PERIODS, { evening: "12:00" }, t)).toBe(
      "Afternoon and Evening cannot start at the same time."
    );
    expect(dayPeriodsProblem(PERIODS, { night: "" }, t)).toBe(
      messages.en["dayPeriods.action.saveError"]
    );
  });

  it("writes moved periods in an order that keeps the stored ones in order after each write", () => {
    // Morning moving past the stored afternoon start must wait for afternoon to move first.
    expect(dayPeriodSaveOrder(PERIODS, { morning: "12:30", afternoon: "13:00" })).toEqual([
      "afternoon",
      "morning",
    ]);
    expect(dayPeriodSaveOrder(PERIODS, { evening: "19:00" })).toEqual(["evening"]);
  });

  it("writes each changed start with one PATCH and stops at the first refusal", async () => {
    const changed = vi.fn();
    window.addEventListener("marplanner:day-periods-changed", changed);
    const { patches } = stubPeriods();
    await saveDayPeriods(PERIODS, { morning: "12:30", afternoon: "13:00" });
    expect(patches).toEqual([
      ["afternoon", { start: "13:00" }],
      ["morning", { start: "12:30" }],
    ]);
    expect(changed).toHaveBeenCalledTimes(1);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ message: "no" }, 400))
    );
    await expect(saveDayPeriods(PERIODS, { night: "22:00" })).rejects.toThrow();
    // Nothing was written, so nothing is announced.
    expect(changed).toHaveBeenCalledTimes(1);

    // A write that lands before a refusal is announced, so night dimming follows it.
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        ++calls === 1 ? jsonResponse(PERIODS[1]) : jsonResponse({ message: "no" }, 400)
      )
    );
    await expect(
      saveDayPeriods(PERIODS, { morning: "12:30", afternoon: "13:00" })
    ).rejects.toThrow();
    expect(changed).toHaveBeenCalledTimes(2);
    window.removeEventListener("marplanner:day-periods-changed", changed);
  });
});
