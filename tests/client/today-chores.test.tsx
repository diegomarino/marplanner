import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ChoresBoard } from "@/chores/ChoresBoard";
import { TodayChores } from "@/home/TodayChores";
import { LanguageProvider } from "@/i18n";
import { HouseholdSettingsProvider } from "@/lib/householdSettings";
import type { BoardChore } from "../../src/shared";

function json(body: unknown, status = 200): Response {
  return new Response(body === null ? null : JSON.stringify(body), { status });
}

const PERIODS = [
  { id: "morning", labelKey: "dayPeriod.morning", start: "05:00", sortOrder: 0 },
  { id: "afternoon", labelKey: "dayPeriod.afternoon", start: "12:00", sortOrder: 1 },
  { id: "evening", labelKey: "dayPeriod.evening", start: "18:00", sortOrder: 2 },
  { id: "night", labelKey: "dayPeriod.night", start: "21:00", sortOrder: 3 },
];

function column(
  memberId: string,
  displayName: string,
  chores: Array<Omit<BoardChore, "icon"> & { icon?: string | null }> = [],
  streak: number | null = null,
  todayProgress: { completed: number; total: number } | null = null
) {
  return {
    memberId,
    displayName,
    streak,
    todayProgress,
    dayPeriods: [
      {
        id: "morning",
        labelKey: "dayPeriod.morning",
        chores: chores.map((chore) => ({ icon: null, ...chore })),
      },
      { id: "afternoon", labelKey: "dayPeriod.afternoon", chores: [] },
      { id: "evening", labelKey: "dayPeriod.evening", chores: [] },
      { id: "night", labelKey: "dayPeriod.night", chores: [] },
    ],
  };
}

/** A column with one chore in every period, so every period row is shown. */
function everyPeriod(memberId: string, displayName: string) {
  const result = column(memberId, displayName);
  for (const period of result.dayPeriods) {
    period.chores = [
      {
        id: `${memberId}-${period.id}`,
        name: `${displayName} ${period.id}`,
        icon: null,
        completed: false,
      },
    ];
  }
  return result;
}

function renderToday(
  columns: unknown[],
  periods: unknown = PERIODS,
  toggle = () => json(null, 204),
  timezone = "UTC"
) {
  const fetch = vi.fn((input: string | URL, init?: Parameters<typeof globalThis.fetch>[1]) => {
    const url = String(input);
    if (url.includes("/api/settings"))
      return Promise.resolve(json({ locale: { timezone, language: "en" } }));
    if (url.startsWith("/api/chores/board")) return Promise.resolve(json(columns));
    if (url.includes("/api/day-periods"))
      return Promise.resolve(periods instanceof Response ? periods : json(periods));
    if (url.includes("/completions")) return Promise.resolve(toggle());
    throw new Error(`unexpected fetch: ${url} (${init?.method ?? "GET"})`);
  });
  vi.stubGlobal("fetch", fetch);
  render(
    <HouseholdSettingsProvider>
      <LanguageProvider>
        <TodayChores />
      </LanguageProvider>
    </HouseholdSettingsProvider>
  );
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  cleanup();
});

describe("TodayChores behavior", () => {
  it("keeps each child's selected period through a server-authoritative refresh", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-22T13:00:00Z"));
    const beaColumn = column("bea", "Bea");
    beaColumn.dayPeriods[1].chores = [
      { id: "bea-brush", name: "Bea brush", icon: null, completed: false },
    ];
    const columns = [everyPeriod("ari", "Ari"), beaColumn];
    let boardReads = 0;
    const fetch = vi.fn((input: string | URL, init?: Parameters<typeof globalThis.fetch>[1]) => {
      const url = String(input);
      if (url.includes("/api/settings"))
        return Promise.resolve(json({ locale: { timezone: "UTC", language: "en" } }));
      if (url.startsWith("/api/chores/board")) return Promise.resolve(json(columns));
      if (url.includes("/api/day-periods")) return Promise.resolve(json(PERIODS));
      if (url.includes("/completions") && init?.method === "POST") {
        boardReads += 1;
        return Promise.resolve(json(null, 204));
      }
      throw new Error(`unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetch);
    render(
      <HouseholdSettingsProvider>
        <LanguageProvider>
          <TodayChores />
        </LanguageProvider>
      </HouseholdSettingsProvider>
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const ari = screen.getByTestId("today-chores-column-ari");
    const bea = screen.getByTestId("today-chores-column-bea");
    fireEvent.click(within(ari).getByTestId("chores-period-ari-evening"));
    expect(within(ari).getByTestId("today-chores-active-period")).toHaveAttribute(
      "data-period-id",
      "evening"
    );

    fireEvent.click(within(bea).getByRole("button", { name: "Bea brush" }));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(boardReads).toBe(1);
    expect(within(ari).getByTestId("today-chores-active-period")).toHaveAttribute(
      "data-period-id",
      "evening"
    );
    expect(within(bea).getByTestId("today-chores-active-period")).toHaveAttribute(
      "data-period-id",
      "afternoon"
    );
  });

  it("names every period as a row and opens only the current one, one at a time", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-22T13:00:00Z"));
    renderToday([everyPeriod("ari", "Ari")]);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    const child = screen.getByTestId("today-chores-column-ari");
    const row = (id: string) => within(child).getByTestId(`chores-period-ari-${id}`);
    for (const label of ["Morning", "Afternoon", "Evening", "Night"]) {
      expect(child).toHaveTextContent(label);
    }
    expect(row("afternoon")).toHaveAttribute("aria-expanded", "true");
    expect(row("morning")).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(row("evening"));
    expect(row("evening")).toHaveAttribute("aria-expanded", "true");
    expect(row("afternoon")).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(row("night"));
    expect(within(child).getByText("Ari night")).toBeInTheDocument();

    // Tapping the open period closes it, so no list is shown.
    fireEvent.click(row("night"));
    expect(within(child).queryByTestId("today-chores-active-period")).toBeNull();
  });

  it("shows the local board error while the independent day-period request still succeeds", async () => {
    let periodReads = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn((input: string | URL) => {
        const url = String(input);
        if (url.includes("/api/settings"))
          return Promise.resolve(json({ locale: { timezone: "UTC", language: "en" } }));
        if (url.startsWith("/api/chores/board")) return Promise.resolve(json(null, 500));
        if (url.includes("/api/day-periods")) {
          periodReads += 1;
          return Promise.resolve(json(PERIODS));
        }
        throw new Error(`unexpected fetch: ${url}`);
      })
    );
    render(
      <HouseholdSettingsProvider>
        <LanguageProvider>
          <TodayChores />
        </LanguageProvider>
      </HouseholdSettingsProvider>
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Today's chores could not be loaded."
    );
    expect(periodReads).toBe(1);
    expect(screen.queryByTestId("today-chores-column-ari")).not.toBeInTheDocument();
  });

  it("keeps board columns and manual anchors usable when day periods reject", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-22T13:00:00Z"));
    const fetch = renderToday([everyPeriod("ari", "Ari")], new Response(null, { status: 500 }));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const child = screen.getByTestId("today-chores-column-ari");
    expect(within(child).getByTestId("today-chores-active-period")).toHaveAttribute(
      "data-period-id",
      "morning"
    );
    fireEvent.click(within(child).getByTestId("chores-period-ari-night"));
    expect(within(child).getByText("Ari night")).toBeInTheDocument();
    expect(fetch.mock.calls.some(([input]) => String(input).includes("/api/chores/board"))).toBe(
      true
    );
    expect(fetch.mock.calls.some(([input]) => String(input).includes("/api/day-periods"))).toBe(
      true
    );
  });

  it("renders no-child and failed-period states without losing the usable board response", async () => {
    renderToday([], new Response(null, { status: 500 }) as unknown);
    expect(await screen.findByText("No active children yet.")).toBeInTheDocument();

    cleanup();
    renderToday([column("ari", "Ari")], null);
    expect(await screen.findByTestId("today-chores-column-ari")).toBeInTheDocument();
  });

  it("keeps period navigation independent between child columns", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-22T13:00:00Z"));
    renderToday([everyPeriod("ari", "Ari"), everyPeriod("bea", "Bea")]);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    const ari = screen.getByTestId("today-chores-column-ari");
    const bea = screen.getByTestId("today-chores-column-bea");

    fireEvent.click(within(ari).getByTestId("chores-period-ari-morning"));
    expect(within(ari).getByTestId("today-chores-active-period")).toHaveAttribute(
      "data-period-id",
      "morning"
    );
    expect(within(bea).getByTestId("today-chores-active-period")).toHaveAttribute(
      "data-period-id",
      "afternoon"
    );
  });

  it("completes directly for the owning child and refreshes from the server", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-22T06:00:00Z"));
    const first = [column("ari", "Ari", [{ id: "brush", name: "Brush teeth", completed: false }])];
    const refreshed = [
      column("ari", "Ari", [{ id: "brush", name: "Brush teeth", completed: true }]),
    ];
    let boardReads = 0;
    const fetch = vi.fn((input: string | URL, init?: Parameters<typeof globalThis.fetch>[1]) => {
      const url = String(input);
      if (url.includes("/api/settings"))
        return Promise.resolve(json({ locale: { timezone: "UTC", language: "en" } }));
      if (url.startsWith("/api/chores/board"))
        return Promise.resolve(json(boardReads++ === 0 ? first : refreshed));
      if (url.includes("/api/day-periods")) return Promise.resolve(json(PERIODS));
      if (url.includes("/completions")) return Promise.resolve(json(null, 204));
      throw new Error(`unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetch);
    render(
      <HouseholdSettingsProvider>
        <LanguageProvider>
          <TodayChores />
        </LanguageProvider>
      </HouseholdSettingsProvider>
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    screen.getByTestId("today-chores-column-ari");
    fireEvent.click(screen.getByTestId("today-chore-toggle-ari-brush"));

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    const completion = fetch.mock.calls.find(
      ([input, init]) =>
        String(input) === "/api/chores/brush/completions" && init?.method === "POST"
    );
    expect(completion).toBeDefined();
    expect(JSON.parse(String(completion?.[1]?.body))).toMatchObject({ memberId: "ari" });
    expect(screen.getByTestId("today-chore-toggle-ari-brush")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });

  it("renders each server-eligible chore only in its owning child column and sends that member ID", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-22T13:00:00Z"));
    const ari = column("ari", "Ari");
    const bea = column("bea", "Bea");
    ari.dayPeriods[1].chores = [{ id: "brush", name: "Ari brush", icon: null, completed: false }];
    bea.dayPeriods[1].chores = [{ id: "read", name: "Bea read", icon: null, completed: false }];
    const fetch = renderToday([ari, bea]);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const ariColumn = screen.getByTestId("today-chores-column-ari");
    const beaColumn = screen.getByTestId("today-chores-column-bea");
    expect(within(ariColumn).getByText("Ari brush")).toBeInTheDocument();
    expect(within(ariColumn).queryByText("Bea read")).not.toBeInTheDocument();
    expect(within(beaColumn).getByText("Bea read")).toBeInTheDocument();
    expect(within(beaColumn).queryByText("Ari brush")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("today-chore-toggle-ari-brush"));
    fireEvent.click(screen.getByTestId("today-chore-toggle-bea-read"));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    const completions = fetch.mock.calls.filter(
      ([input, init]) => String(input).includes("/completions") && init?.method === "POST"
    );
    expect(completions).toHaveLength(2);
    expect(JSON.parse(String(completions[0][1]?.body))).toMatchObject({ memberId: "ari" });
    expect(JSON.parse(String(completions[1][1]?.body))).toMatchObject({ memberId: "bea" });
  });

  it("requires confirmation before uncompleting", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-22T06:00:00Z"));
    renderToday([
      column("ari", "Ari", [{ id: "read", name: "Read", icon: "📖", completed: true }]),
    ]);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    screen.getByTestId("today-chores-column-ari");
    expect(screen.getByTestId("today-chore-name-ari-read")).toHaveClass(
      "line-through",
      "text-muted-foreground"
    );
    expect(screen.getByTestId("today-chore-icon-ari-read")).toHaveClass("line-through");
    fireEvent.click(screen.getByTestId("today-chore-toggle-ari-read"));

    expect(screen.getByRole("alertdialog")).toHaveTextContent("Undo this chore?");
    expect(
      (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(
        ([input, init]) => String(input).includes("/completions") && init?.method === "DELETE"
      )
    ).toHaveLength(0);
    fireEvent.click(screen.getByTestId("today-chores-uncomplete-confirm"));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(
      (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(
        ([input, init]) => String(input).includes("/completions") && init?.method === "DELETE"
      )
    ).toHaveLength(1);
  });

  it("selects night before the first configured start using household time", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-22T02:00:00Z"));
    renderToday([everyPeriod("ari", "Ari")]);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    const child = screen.getByTestId("today-chores-column-ari");
    expect(within(child).getByTestId("today-chores-active-period")).toHaveAttribute(
      "data-period-id",
      "night"
    );
  });

  it("selects afternoon during its normal household interval", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-22T13:00:00Z"));
    renderToday([everyPeriod("ari", "Ari")]);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    const child = screen.getByTestId("today-chores-column-ari");
    expect(within(child).getByTestId("today-chores-active-period")).toHaveAttribute(
      "data-period-id",
      "afternoon"
    );
  });

  it("uses household local time rather than UTC when selecting the initial period", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-22T11:00:00Z"));
    renderToday([everyPeriod("ari", "Ari")], PERIODS, () => json(null, 204), "Europe/Madrid");
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    const child = screen.getByTestId("today-chores-column-ari");
    expect(within(child).getByTestId("today-chores-active-period")).toHaveAttribute(
      "data-period-id",
      "afternoon"
    );
  });
});

describe("TodayChores", () => {
  it("builds each child column from the persisted member colour scale", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-22T06:00:00Z"));
    const ari = column(
      "ari",
      "Ari",
      [{ id: "brush", name: "Brush teeth", icon: "🪥", completed: false }],
      4,
      {
        completed: 1,
        total: 3,
      }
    );
    vi.stubGlobal(
      "fetch",
      vi.fn((input: string | URL) => {
        const url = String(input);
        if (url.includes("/api/settings"))
          return Promise.resolve(json({ locale: { timezone: "UTC", language: "en" } }));
        if (url.startsWith("/api/chores/board")) return Promise.resolve(json([ari]));
        if (url.includes("/api/day-periods")) return Promise.resolve(json(PERIODS));
        if (url.includes("/api/members"))
          return Promise.resolve(json([{ id: "ari", displayName: "Ari", colorKey: "pink" }]));
        throw new Error(`unexpected fetch: ${url}`);
      })
    );

    render(
      <HouseholdSettingsProvider>
        <LanguageProvider>
          <TodayChores />
        </LanguageProvider>
      </HouseholdSettingsProvider>
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const child = screen.getByTestId("today-chores-column-ari");
    expect(screen.getByRole("region", { name: "Today's chores" })).toHaveClass("h-full");
    // The region keeps its accessible name without a visible title.
    expect(screen.queryByRole("heading", { name: "Today's chores" })).not.toBeInTheDocument();
    expect(child.style.getPropertyValue("--member-color")).toBe("var(--color-member-pink-500)");
    // The child's colour fills the column header, with white text on every member colour, like
    // the member pills (owner decision 2026-10-16).
    expect(within(child).getByTestId("today-chores-member-badge").closest("header")).toHaveClass(
      "bg-member-pink-500",
      "text-member-avatar-foreground"
    );
    // The open period's title is one step darker, readable on the card (M-2); headers have no fill.
    const open = within(child).getByTestId("chores-period-ari-morning");
    expect(open).toHaveClass("text-member-pink-600", "font-bold");
    expect(open.className).not.toMatch(/\bbg-member/);
    // The labels are visually hidden behind the flame and check icons, but still read out.
    expect(child).toHaveTextContent("Streak: 4");
    expect(child).toHaveTextContent("Progress: 1/3");
    expect(within(child).getByText("Streak:")).toHaveClass("sr-only");
    expect(within(child).getByText("Progress:")).toHaveClass("sr-only");
    expect(within(child).getByTestId("today-chore-icon-ari-brush")).toHaveAttribute(
      "data-emoji",
      "🪥"
    );
  });

  it("uses member IDs and persisted keys, with neutral fallback for an unknown key", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((input: string | URL) => {
        const url = String(input);
        if (url.includes("/api/settings"))
          return Promise.resolve(json({ locale: { timezone: "UTC", language: "en" } }));
        if (url.startsWith("/api/chores/board"))
          return Promise.resolve(json([column("second", "Ari"), column("first", "Bea")]));
        if (url.includes("/api/day-periods")) return Promise.resolve(json(PERIODS));
        if (url.includes("/api/members"))
          return Promise.resolve(
            json([
              { id: "first", displayName: "Bea", colorKey: "teal" },
              { id: "second", displayName: "Ari", colorKey: "not-a-member-key" },
            ])
          );
        throw new Error(`unexpected fetch: ${url}`);
      })
    );

    render(
      <HouseholdSettingsProvider>
        <LanguageProvider>
          <TodayChores />
        </LanguageProvider>
      </HouseholdSettingsProvider>
    );

    expect(
      (await screen.findByTestId("today-chores-column-first")).style.getPropertyValue(
        "--member-color"
      )
    ).toBe("var(--color-member-teal-500)");
    expect(
      screen.getByTestId("today-chores-column-second").style.getPropertyValue("--member-color")
    ).toBe("var(--color-muted-foreground)");
  });

  it("shows a column for each active child", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((input: string | URL) => {
        const url = String(input);
        if (url.includes("/api/settings")) {
          return Promise.resolve(json({ locale: { timezone: "UTC", language: "en" } }));
        }
        if (url.startsWith("/api/chores/board")) {
          return Promise.resolve(
            json([
              {
                memberId: "ari",
                displayName: "Ari",
                streak: null,
                todayProgress: null,
                dayPeriods: [
                  { id: "morning", labelKey: "dayPeriod.morning", chores: [] },
                  { id: "afternoon", labelKey: "dayPeriod.afternoon", chores: [] },
                  { id: "evening", labelKey: "dayPeriod.evening", chores: [] },
                  { id: "night", labelKey: "dayPeriod.night", chores: [] },
                ],
              },
              {
                memberId: "bea",
                displayName: "Bea",
                streak: null,
                todayProgress: null,
                dayPeriods: [
                  { id: "morning", labelKey: "dayPeriod.morning", chores: [] },
                  { id: "afternoon", labelKey: "dayPeriod.afternoon", chores: [] },
                  { id: "evening", labelKey: "dayPeriod.evening", chores: [] },
                  { id: "night", labelKey: "dayPeriod.night", chores: [] },
                ],
              },
            ])
          );
        }
        if (url.includes("/api/day-periods")) {
          return Promise.resolve(
            json([
              { id: "morning", labelKey: "dayPeriod.morning", start: "05:00", sortOrder: 0 },
              { id: "afternoon", labelKey: "dayPeriod.afternoon", start: "12:00", sortOrder: 1 },
              { id: "evening", labelKey: "dayPeriod.evening", start: "18:00", sortOrder: 2 },
              { id: "night", labelKey: "dayPeriod.night", start: "21:00", sortOrder: 3 },
            ])
          );
        }
        throw new Error(`unexpected fetch: ${url}`);
      })
    );

    render(
      <HouseholdSettingsProvider>
        <LanguageProvider>
          <TodayChores />
        </LanguageProvider>
      </HouseholdSettingsProvider>
    );

    expect(
      (await screen.findByTestId("today-chores-column-ari")).style.getPropertyValue(
        "--member-color"
      )
    ).toBe("var(--color-muted-foreground)");
    expect(screen.getByTestId("today-chores-column-bea")).toBeInTheDocument();
    expect(screen.getAllByText("No chores for this day.")).toHaveLength(2);
  });
});

describe("TodayChores — chores out of view", () => {
  it("says how many chores are above or below the visible list and scrolls towards them", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-22T06:00:00Z"));
    const chores = ["a", "b", "c", "d", "e"].map((id) => ({
      id,
      name: `Chore ${id}`,
      icon: "🪥",
      completed: false,
    }));
    // jsdom has no layout: the list shows 300px and each chore takes 130px, moved by `offset`.
    let offset = 0;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element
    ) {
      if (this.hasAttribute("data-chore-item")) {
        const index = [...this.parentElement!.children].indexOf(this);
        const top = index * 130 - offset;
        return { top, bottom: top + 120 } as DOMRect;
      }
      return { top: 0, bottom: 300 } as DOMRect;
    });
    renderToday([column("ari", "Ari", chores)]);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    const list = screen.getByTestId("chores-list-ari");
    const scrollBy = vi.fn();
    list.scrollBy = scrollBy;

    // Chores c (partly), d and e are below the 300px the list shows.
    fireEvent.scroll(list);
    expect(screen.getByRole("button", { name: "3 more below" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /more above/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "3 more below" }));
    expect(scrollBy).toHaveBeenCalledWith(expect.objectContaining({ behavior: "smooth" }));

    // Scrolled to the end: a, b and c (partly) are above, nothing below.
    offset = 350;
    fireEvent.scroll(list);
    expect(screen.getByRole("button", { name: "3 more above" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /more below/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "3 more above" }));
    expect(scrollBy).toHaveBeenCalledTimes(2);
    vi.restoreAllMocks();
  });
});

describe("TodayChores — the open period", () => {
  it("opens no period until the day periods say which one is current", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-22T13:00:00Z"));
    let releasePeriods: (response: Response) => void = () => {};
    const periods = new Promise<Response>((resolve) => {
      releasePeriods = resolve;
    });
    vi.stubGlobal(
      "fetch",
      vi.fn((input: string | URL) => {
        const url = String(input);
        if (url.includes("/api/settings"))
          return Promise.resolve(json({ locale: { timezone: "UTC", language: "en" } }));
        if (url.startsWith("/api/chores/board"))
          return Promise.resolve(json([everyPeriod("ari", "Ari")]));
        if (url.includes("/api/day-periods")) return periods;
        return Promise.resolve(json([]));
      })
    );
    render(
      <HouseholdSettingsProvider>
        <LanguageProvider>
          <TodayChores />
        </LanguageProvider>
      </HouseholdSettingsProvider>
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    const child = screen.getByTestId("today-chores-column-ari");
    // The rows are there, but the column does not show morning first and then jump.
    expect(within(child).getByTestId("chores-period-ari-morning")).toBeInTheDocument();
    expect(within(child).queryByTestId("today-chores-active-period")).toBeNull();

    await act(async () => {
      releasePeriods(json(PERIODS));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(within(child).getByTestId("today-chores-active-period")).toHaveAttribute(
      "data-period-id",
      "afternoon"
    );
  });

  it("re-measures the chores out of view when another day shows other chores of the same count", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-22T06:00:00Z"));
    const short = [
      { id: "a", name: "Brush", icon: "🪥", completed: false },
      { id: "b", name: "Dress", icon: "👕", completed: false },
    ];
    const long = [
      { id: "c", name: "Tall chore", icon: "📚", completed: false },
      { id: "d", name: "Tall chore too", icon: "📚", completed: false },
    ];
    // A "Tall" chore takes 200px; the list shows 300px.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element
    ) {
      if (this.hasAttribute("data-chore-item")) {
        let top = 0;
        for (const sibling of [...this.parentElement!.children]) {
          const height = sibling.textContent?.includes("Tall") ? 200 : 120;
          if (sibling === this) return { top, bottom: top + height } as DOMRect;
          top += height + 10;
        }
      }
      return { top: 0, bottom: 300 } as DOMRect;
    });
    vi.stubGlobal(
      "fetch",
      vi.fn((input: string | URL) => {
        const url = String(input);
        if (url.includes("/api/settings"))
          return Promise.resolve(json({ locale: { timezone: "UTC", language: "en" } }));
        if (url.startsWith("/api/chores/board"))
          return Promise.resolve(
            json([column("ari", "Ari", url.includes("2026-09-23") ? long : short)])
          );
        if (url.includes("/api/day-periods")) return Promise.resolve(json(PERIODS));
        return Promise.resolve(json([]));
      })
    );
    render(
      <HouseholdSettingsProvider>
        <LanguageProvider>
          <ChoresBoard />
        </LanguageProvider>
      </HouseholdSettingsProvider>
    );
    await screen.findByTestId("chores-list-ari");
    expect(screen.queryByRole("button", { name: /more below/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Next day" }));
    // No scroll happened: the hint follows the new chores by itself.
    expect(await screen.findByRole("button", { name: "1 more below" })).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});

describe("TodayChores — periods without chores", () => {
  async function openPeriodAt(time: string, chores: Partial<Record<string, string>>) {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(`2026-09-22T${time}:00Z`));
    const ari = column("ari", "Ari");
    for (const period of ari.dayPeriods) {
      const name = chores[period.id];
      period.chores = name ? [{ id: period.id, name, icon: null, completed: false }] : [];
    }
    renderToday([ari]);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    return screen.getByTestId("today-chores-column-ari");
  }

  it("shows only the periods that have chores", async () => {
    const child = await openPeriodAt("06:00", { morning: "Brush", evening: "Bath" });
    expect(within(child).getByTestId("chores-period-ari-morning")).toBeInTheDocument();
    expect(within(child).getByTestId("chores-period-ari-evening")).toBeInTheDocument();
    expect(within(child).queryByTestId("chores-period-ari-afternoon")).toBeNull();
    expect(within(child).queryByTestId("chores-period-ari-night")).toBeNull();
    expect(within(child).queryByText("No chores for this day.")).toBeNull();
  });

  it("opens the next period with chores when the current one has none", async () => {
    const child = await openPeriodAt("13:00", { morning: "Brush", evening: "Bath" });
    expect(within(child).getByTestId("today-chores-active-period")).toHaveAttribute(
      "data-period-id",
      "evening"
    );
  });

  it("closes the period it opened in place of an empty current one when that row is tapped", async () => {
    const child = await openPeriodAt("13:00", { morning: "Brush", evening: "Bath" });
    const evening = within(child).getByTestId("chores-period-ari-evening");
    expect(evening).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(evening);
    expect(evening).toHaveAttribute("aria-expanded", "false");
    expect(within(child).queryByTestId("today-chores-active-period")).toBeNull();
  });

  it("opens the last period that had chores when none are left later in the day", async () => {
    const child = await openPeriodAt("22:00", { morning: "Brush", afternoon: "Homework" });
    expect(within(child).getByTestId("today-chores-active-period")).toHaveAttribute(
      "data-period-id",
      "afternoon"
    );
  });

  it("opens the first period with chores when the day periods cannot be read", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-22T06:00:00Z"));
    const ari = column("ari", "Ari");
    ari.dayPeriods[2].chores = [{ id: "bath", name: "Bath", icon: null, completed: false }];
    renderToday([ari], new Response(null, { status: 500 }));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByTestId("today-chores-active-period")).toHaveAttribute(
      "data-period-id",
      "evening"
    );
  });
});
