import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AdminOverview, formatUptime } from "@/admin/AdminOverview";
import { AdminRoutes, AdminSidebar, adminBreadcrumb } from "@/admin/AdminRoutes";
import type { ClientLogRow, SystemStatus } from "../../src/shared";

const STATUS: SystemStatus = {
  status: "ok",
  checkedAt: "2026-10-13T13:20:15.000Z",
  uptimeSeconds: 183_720,
  build: { sha: "abc1234", subject: "fix: deliver briefings", builtAt: null },
};

function row(id: string, level: ClientLogRow["level"], receivedAt: number): ClientLogRow {
  return {
    id,
    eventId: id,
    eventTime: null,
    receivedAt,
    level,
    component: "event-bus",
    message: `message ${id}`,
    data: null,
  };
}

function mockBackend(options: { status?: unknown; statusCode?: number } = {}) {
  const fetchMock = vi.fn(async (input: Parameters<typeof globalThis.fetch>[0]) => {
    const url = String(input);
    if (url.includes("/api/telemetry/system-status")) {
      return new Response(JSON.stringify(options.status ?? STATUS), {
        status: options.statusCode ?? 200,
      });
    }
    if (url.includes("level=warn")) {
      return new Response(JSON.stringify({ rows: [row("w1", "warn", 100)], nextCursor: null }));
    }
    if (url.includes("level=error")) {
      return new Response(JSON.stringify({ rows: [row("e1", "error", 200)], nextCursor: null }));
    }
    return new Response(JSON.stringify({ plugins: [] }));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  cleanup();
});

describe("AdminOverview", () => {
  it("shows what the server runs and lists warnings and errors newest first", async () => {
    mockBackend();
    render(<AdminOverview onOpenTelemetry={vi.fn()} />);

    expect(await screen.findByText("abc1234")).toBeInTheDocument();
    expect(screen.getByText("fix: deliver briefings")).toBeInTheDocument();
    // Neither the server (run from source) nor this test bundle was built.
    expect(screen.getAllByText("running from source")).toHaveLength(2);
    expect(screen.getByRole("heading", { name: "This device" })).toBeInTheDocument();

    const logs = within(await screen.findByTestId("admin-overview-logs")).getAllByRole("listitem");
    expect(logs.map((item) => item.textContent)).toEqual([
      expect.stringContaining("message e1"),
      expect.stringContaining("message w1"),
    ]);
  });

  it("reads the status again on Check now and opens telemetry on request", async () => {
    const fetchMock = mockBackend();
    const onOpenTelemetry = vi.fn();
    render(<AdminOverview onOpenTelemetry={onOpenTelemetry} />);
    await screen.findByText("abc1234");
    const statusReads = () =>
      fetchMock.mock.calls.filter(([input]) => String(input).includes("system-status")).length;
    expect(statusReads()).toBe(1);

    fireEvent.click(screen.getByTestId("admin-overview-check"));
    await waitFor(() => expect(statusReads()).toBe(2));

    fireEvent.click(screen.getByRole("button", { name: "Open telemetry" }));
    expect(onOpenTelemetry).toHaveBeenCalledTimes(1);
  });

  it("announces an unreadable status without inventing a deploy", async () => {
    mockBackend({ status: [], statusCode: 200 });
    render(<AdminOverview onOpenTelemetry={vi.fn()} />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not read the system status.");
    expect(screen.getByText("unreachable")).toBeInTheDocument();
    expect(screen.queryByTestId("admin-overview-build-match")).not.toBeInTheDocument();
  });
});

describe("Admin shell navigation", () => {
  it("keeps Overview and Lock in the sidebar on every admin page", () => {
    const onLock = vi.fn();
    mockBackend();
    render(<AdminRoutes pathname="/admin/telemetry" onLock={onLock} />);

    const sidebar = within(screen.getByTestId("admin-sidebar"));
    expect(sidebar.getByRole("link", { name: "Overview" })).toHaveAttribute("href", "/admin");
    expect(sidebar.getByRole("link", { name: "Overview" })).not.toHaveAttribute("aria-current");
    fireEvent.click(sidebar.getByTestId("admin-lock-button"));
    expect(onLock).toHaveBeenCalledTimes(1);
  });

  it("marks Overview as the current page on the landing page and lists every section there", async () => {
    mockBackend();
    render(<AdminRoutes pathname="/admin" onLock={vi.fn()} />);

    expect(
      within(screen.getByTestId("admin-sidebar")).getByRole("link", { name: "Overview" })
    ).toHaveAttribute("aria-current", "page");
    expect(await screen.findByTestId("admin-nav-members-management")).toBeInTheDocument();
    expect(screen.getByTestId("admin-nav-calendar")).toBeInTheDocument();
  });

  it("builds the breadcrumb trail from every registered page on the way", () => {
    expect(adminBreadcrumb("/admin")).toEqual([{ path: "/admin", label: "admin.page.overview" }]);
    expect(adminBreadcrumb("/admin/members").map((step) => step.path)).toEqual(["/admin/members"]);
    expect(adminBreadcrumb("/admin/not-a-page")).toEqual([]);
  });

  it("navigates from the telemetry shortcut and the sidebar", async () => {
    mockBackend();
    window.history.replaceState({}, "", "/admin");
    render(<AdminRoutes pathname="/admin" onLock={vi.fn()} />);

    fireEvent.click(await screen.findByTestId("admin-nav-settings"));
    expect(window.location.pathname).toBe("/admin/settings");

    fireEvent.click(screen.getByRole("button", { name: "Open telemetry" }));
    expect(window.location.pathname).toBe("/admin/telemetry");

    const members = within(screen.getByTestId("admin-sidebar")).getByRole("link", {
      name: "Members",
    });
    // A modified click is left to the browser (open in a new tab), so the app does not navigate.
    fireEvent.click(members, { metaKey: true });
    expect(window.location.pathname).toBe("/admin/telemetry");
    fireEvent.click(members);
    expect(window.location.pathname).toBe("/admin/members");
    // Choosing the page already open, or clicking with another button, adds no history entry.
    const entries = window.history.length;
    fireEvent.click(members);
    fireEvent.click(members, { button: 1 });
    expect(window.history.length).toBe(entries);
    window.history.replaceState({}, "", "/");
  });

  it("offers the overview from an unknown admin page", async () => {
    mockBackend();
    window.history.replaceState({}, "", "/admin/not-a-page");
    render(<AdminRoutes pathname="/admin/not-a-page" onLock={vi.fn()} />);

    // No entry is current on an unknown page; the sheet still takes the focus.
    fireEvent.click(screen.getByTestId("admin-sections-button"));
    const sheet = await screen.findByRole("dialog", { name: "Sections" });
    await waitFor(() => expect(sheet.contains(document.activeElement)).toBe(true));
    expect(within(sheet).queryByRole("link", { current: "page" })).toBeNull();
    fireEvent.keyDown(sheet, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    // Closing returns the focus to the Sections button.
    expect(screen.getByTestId("admin-sections-button")).toHaveFocus();

    fireEvent.click(
      within(screen.getByTestId("admin-route-not-found")).getByRole("link", { name: "Overview" })
    );
    expect(window.location.pathname).toBe("/admin");
    window.history.replaceState({}, "", "/");
  });

  it("groups the sidebar into Household, Daily briefing, Screen and devices and System", () => {
    mockBackend();
    render(<AdminSidebar pathname="/admin/screen" onLock={vi.fn()} />);

    const sidebar = within(screen.getByTestId("admin-sidebar"));
    expect(sidebar.getAllByRole("heading").map((heading) => heading.textContent)).toEqual([
      "Household",
      "Daily briefing",
      "Screen and devices",
      "System",
    ]);
    expect(sidebar.getByRole("link", { name: "This screen" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(sidebar.getByRole("link", { name: "Printer" })).toHaveAttribute(
      "href",
      "/admin/printing"
    );
  });

  it("opens the sections as a sheet that closes on navigation and on Lock admin", async () => {
    const onLock = vi.fn();
    mockBackend();
    window.history.replaceState({}, "", "/admin");
    render(<AdminRoutes pathname="/admin" onLock={onLock} />);

    fireEvent.click(screen.getByTestId("admin-sections-button"));
    const sheet = await screen.findByRole("dialog", { name: "Sections" });
    await waitFor(() =>
      expect(within(sheet).getByRole("link", { name: "Overview" })).toHaveFocus()
    );
    fireEvent.click(within(sheet).getByRole("link", { name: "Backups" }));
    expect(window.location.pathname).toBe("/admin/backups");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    fireEvent.click(screen.getByTestId("admin-sections-button"));
    const again = await screen.findByRole("dialog", { name: "Sections" });
    fireEvent.click(within(again).getByRole("button", { name: "Lock admin" }));
    expect(onLock).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    window.history.replaceState({}, "", "/");
  });
});

describe("formatUptime", () => {
  it("shows the two largest non-zero units", () => {
    expect(formatUptime(183_720, "en-GB")).toMatch(/^2\s?d\s?3\s?h$/);
    expect(formatUptime(3_900, "en-GB")).toMatch(/^1\s?h\s?5\s?m(in)?$/);
  });
  it("shows seconds below one minute and clamps nonsense to zero", () => {
    expect(formatUptime(42, "en-GB")).toMatch(/^42\s?s$/);
    expect(formatUptime(-5, "en-GB")).toMatch(/^0\s?s$/);
  });
});

describe("AdminOverview uptime", () => {
  afterEach(() => cleanup());
  it("shows the uptime, or a dash when the server does not report it", async () => {
    mockBackend();
    const { unmount } = render(<AdminOverview onOpenTelemetry={vi.fn()} />);
    expect(await screen.findByTestId("admin-overview-uptime")).toHaveTextContent(/2\s?d\s?3\s?h/);
    unmount();
    cleanup();
    const legacy: Partial<SystemStatus> = { ...STATUS };
    delete legacy.uptimeSeconds;
    mockBackend({ status: legacy });
    render(<AdminOverview onOpenTelemetry={vi.fn()} />);
    expect(await screen.findByTestId("admin-overview-uptime")).toHaveTextContent("—");
  });
});
