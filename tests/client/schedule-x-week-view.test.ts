import { createElement } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ScheduleXWeekView, formatWeekEventTime } from "@/calendar/ScheduleXWeekView";
import type { FeedItem } from "../../src/shared";

describe("ScheduleXWeekView event projection", () => {
  it("does not format a stale portal after its event has been filtered out", () => {
    expect(formatWeekEventTime(undefined, "Europe/Madrid")).toBeNull();
  });

  it("shows when a retained timed event starts and ends, in the household timezone", () => {
    const event: FeedItem = {
      id: "timed-event",
      title: "Dentist",
      allDay: false,
      occurrenceStart: "2026-09-25T08:00:00.000Z",
      occurrenceEnd: "2026-09-25T09:00:00.000Z",
      source: "local",
      assignedTo: [],
    };

    expect(formatWeekEventTime(event, "Europe/Madrid")).toBe("10:00–11:00");
    expect(formatWeekEventTime({ ...event, occurrenceEnd: undefined }, "Europe/Madrid")).toBe(
      "10:00"
    );
  });
});

const localeState = vi.hoisted(() => ({ language: "en" }));
vi.mock("@/i18n", () => ({ useTranslation: () => localeState }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localeState.language = "en";
});

it("updates actual week headings when the household language changes", async () => {
  const props = {
    selectedDate: "2026-09-21",
    timezone: "Europe/Madrid",
    weekStartDay: 1 as const,
    events: [],
    members: [],
    onEventClick: vi.fn(),
    scrollToNowKey: 0,
  };
  const { rerender } = render(createElement(ScheduleXWeekView, props));
  await waitFor(() => expect(screen.getByTestId("calendar-week-grid")).toHaveTextContent("Mon"));
  localeState.language = "es";
  rerender(createElement(ScheduleXWeekView, props));
  await waitFor(() => expect(screen.getByTestId("calendar-week-grid")).toHaveTextContent("lun"));
  expect(screen.getByTestId("calendar-week-grid")).not.toHaveTextContent("Mon");
});

it("draws a long event behind the day with its name and keeps it out of the columns", async () => {
  // Schedule-X measures the events it draws; jsdom has no ResizeObserver.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  const shift: FeedItem = {
    id: "shift",
    title: "Power plant shift",
    allDay: false,
    occurrenceStart: "2026-09-21T07:00:00.000Z",
    occurrenceEnd: "2026-09-21T15:00:00.000Z",
    source: "local",
    assignedTo: ["homer"],
  };
  const lesson: FeedItem = {
    ...shift,
    id: "lesson",
    title: "Painting class",
    occurrenceStart: "2026-09-21T08:00:00.000Z",
    occurrenceEnd: "2026-09-21T09:30:00.000Z",
  };
  render(
    createElement(ScheduleXWeekView, {
      selectedDate: "2026-09-21",
      timezone: "Europe/Madrid",
      weekStartDay: 1 as const,
      events: [shift, lesson],
      members: [
        { id: "homer", displayName: "Homer", lifecycle: "active", colorKey: "blue" },
      ] as never,
      onEventClick: vi.fn(),
      scrollToNowKey: 0,
    })
  );
  const grid = screen.getByTestId("calendar-week-grid");
  await waitFor(() =>
    expect(
      grid.querySelector('.sx__time-grid-background-event[title="Power plant shift"]')
    ).not.toBeNull()
  );
  const band = grid.querySelector<HTMLElement>(".sx__time-grid-background-event")!;
  expect(band.style.backgroundImage).toContain("--color-member-blue-500");
  await waitFor(() => expect(screen.getAllByTestId("calendar-event-row")).toHaveLength(1));
  expect(screen.getByTestId("calendar-event-row")).toHaveTextContent("Painting class");
});

it("colours a long event's band when the members arrive after the events", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  const shift: FeedItem = {
    id: "shift",
    title: "Power plant shift",
    allDay: false,
    occurrenceStart: "2026-09-21T07:00:00.000Z",
    occurrenceEnd: "2026-09-21T15:00:00.000Z",
    source: "local",
    assignedTo: ["homer"],
  };
  const props = {
    selectedDate: "2026-09-21",
    timezone: "Europe/Madrid",
    weekStartDay: 1 as const,
    events: [shift],
    members: [] as never,
    onEventClick: vi.fn(),
    scrollToNowKey: 0,
  };
  const { rerender } = render(createElement(ScheduleXWeekView, props));
  const band = () =>
    screen
      .getByTestId("calendar-week-grid")
      .querySelector<HTMLElement>(".sx__time-grid-background-event");
  await waitFor(() => expect(band()?.style.backgroundImage).toContain("--color-muted-foreground"));

  rerender(
    createElement(ScheduleXWeekView, {
      ...props,
      members: [
        { id: "homer", displayName: "Homer", lifecycle: "active", colorKey: "blue" },
      ] as never,
    })
  );
  await waitFor(() => expect(band()?.style.backgroundImage).toContain("--color-member-blue-500"));
});
