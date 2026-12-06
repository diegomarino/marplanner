import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AdminOverview, formatUptime } from "@/admin/AdminOverview";
import { AdminRoutes, AdminSidebar, adminBreadcrumb } from "@/admin/AdminRoutes";
import type { BuildInfo, ClientLogRow, SystemStatus } from "../../src/shared";

const build = vi.hoisted(() => ({ current: null as BuildInfo | null }));
vi.mock("@/lib/build-info", () => ({ clientBuildInfo: () => build.current }));

const printer = vi.hoisted(() => ({
  current: null as null | {
    active: boolean;
    displayState: string;
    canPair: boolean;
    pair: () => void;
  },
}));
vi.mock("@/printing/PrinterSession", () => ({ usePrinterSession: () => printer.current }));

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
    expect(screen.getByText("This screen")).toBeInTheDocument();

    const logs = within(await screen.findByTestId("admin-overview-logs")).getAllByRole("listitem");
    expect(logs.map((item) => item.textContent)).toEqual([
      expect.stringContaining("message e1"),
      expect.stringContaining("message w1"),
    ]);
  });

  it("reads the status again on Check now and opens the logs on request", async () => {
    const fetchMock = mockBackend();
    const onOpenTelemetry = vi.fn();
    render(<AdminOverview onOpenTelemetry={onOpenTelemetry} />);
    await screen.findByText("abc1234");
    const statusReads = () =>
      fetchMock.mock.calls.filter(([input]) => String(input).includes("system-status")).length;
    expect(statusReads()).toBe(1);

    fireEvent.click(screen.getByTestId("admin-overview-check"));
    await waitFor(() => expect(statusReads()).toBe(2));

    fireEvent.click(screen.getByRole("button", { name: "Logs" }));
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

    fireEvent.click(
      within(screen.getByTestId("admin-overview")).getByRole("button", { name: "Logs" })
    );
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
  it("shows the uptime, or only Running when the server does not report it", async () => {
    mockBackend();
    const { unmount } = render(<AdminOverview onOpenTelemetry={vi.fn()} />);
    expect(await screen.findByTestId("admin-overview-uptime")).toHaveTextContent(/2\s?d\s?3\s?h/);
    unmount();
    cleanup();
    const legacy: Partial<SystemStatus> = { ...STATUS };
    delete legacy.uptimeSeconds;
    mockBackend({ status: legacy });
    render(<AdminOverview onOpenTelemetry={vi.fn()} />);
    expect(await screen.findByText("Running")).toBeInTheDocument();
    expect(screen.queryByTestId("admin-overview-uptime")).not.toBeInTheDocument();
  });
});

/** The facts the overview reads besides the status and the log. */
function mockFacts({
  backups = { backups: [], dbGeneration: 1, lastBackupError: null, lastPruneError: null },
  sources = [] as unknown[],
  cacheState = "fresh",
}: {
  backups?: unknown;
  sources?: unknown[];
  cacheState?: string;
} = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: Parameters<typeof globalThis.fetch>[0]) => {
      const url = String(input);
      if (url.includes("/api/telemetry/system-status")) return new Response(JSON.stringify(STATUS));
      if (url.includes("level=warn")) return new Response(JSON.stringify({ rows: [] }));
      if (url.includes("level=error")) {
        return new Response(
          JSON.stringify({ rows: [row("e1", "error", 200), row("e2", "error", 300)] })
        );
      }
      if (url === "/api/backups") return new Response(JSON.stringify(backups));
      if (url === "/api/calendar/external-sources") return new Response(JSON.stringify(sources));
      if (url === "/api/network-devices") {
        return new Response(JSON.stringify({ devices: [], cacheState }));
      }
      return new Response("{}", { status: 404 });
    })
  );
}

function source(name: string, consecutiveFailures: number) {
  return { id: name, name, enabled: true, consecutiveFailures, lastSuccessAt: 1 };
}

describe("AdminOverview — what needs attention comes first, each with its fix", () => {
  afterEach(() => {
    build.current = null;
    printer.current = null;
    document.querySelector('meta[name="mp-default-credentials"]')?.remove();
  });

  it("shows nothing to attend to when everything is in order", async () => {
    mockFacts();
    render(<AdminOverview onOpenTelemetry={vi.fn()} />);
    expect(await screen.findByTestId("admin-overview-calendars")).toHaveTextContent("None");
    expect(screen.getByTestId("admin-overview-backup")).toHaveTextContent("None yet");
    expect(await screen.findByTestId("admin-overview-errors")).toHaveTextContent("2");
    expect(screen.queryByTestId("admin-attention")).not.toBeInTheDocument();
  });

  it("offers Reload when this screen runs another version than the server", async () => {
    build.current = { sha: "old1234", subject: null, builtAt: "2026-12-01T00:00:00.000Z" };
    mockFacts();
    const reload = vi.fn();
    vi.spyOn(window, "location", "get").mockReturnValue({
      ...window.location,
      reload,
    } as Location);
    render(<AdminOverview onOpenTelemetry={vi.fn()} />);
    const item = await screen.findByTestId("admin-attention-version");
    expect(screen.getByTestId("admin-overview-build-match")).toHaveTextContent(
      "not the server's version"
    );
    fireEvent.click(within(item).getByRole("button", { name: "Reload" }));
    expect(reload).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });

  it("asks to pair the printer from the overview", async () => {
    const pair = vi.fn();
    printer.current = { active: true, displayState: "unpaired", canPair: true, pair };
    mockFacts();
    const { unmount } = render(<AdminOverview onOpenTelemetry={vi.fn()} />);
    const item = await screen.findByTestId("admin-attention-printer");
    fireEvent.click(within(item).getByRole("button", { name: "Pair printer" }));
    expect(pair).toHaveBeenCalledTimes(1);
    unmount();

    // A browser that cannot pair is sent to the Printer page instead.
    printer.current = { active: true, displayState: "disconnected", canPair: false, pair };
    render(<AdminOverview onOpenTelemetry={vi.fn()} />);
    const link = within(await screen.findByTestId("admin-attention-printer")).getByRole("link", {
      name: "Printer",
    });
    expect(link).toHaveAttribute("href", "/admin/printing");
  });

  it("warns about the public demo credentials and says how to change them", async () => {
    const meta = document.createElement("meta");
    meta.name = "mp-default-credentials";
    meta.content = JSON.stringify({ adminPin: "1234" });
    document.head.append(meta);
    mockFacts();
    render(<AdminOverview onOpenTelemetry={vi.fn()} />);
    const item = await screen.findByTestId("admin-attention-credentials");
    expect(item).toHaveTextContent("Anyone who has read the README can get in.");
    fireEvent.click(within(item).getByRole("button", { name: "How to change them" }));
    expect(item).toHaveTextContent("MP_ADMIN_PIN");
    // A new PIN is stored only when a browser is provisioned again.
    expect(item).toHaveTextContent("provision this browser again with the new bootstrap key");
  });

  it("points to the page that fixes a missing controller, a failed backup and a failing calendar", async () => {
    mockFacts({
      cacheState: "unconfigured",
      backups: {
        backups: [{ filename: "a.db", type: "manual", createdAt: Date.now() - 3_600_000 }],
        dbGeneration: 1,
        lastBackupError: "disk full",
        lastPruneError: null,
      },
      sources: [source("School", 3), source("Football", 0)],
    });
    window.history.replaceState({}, "", "/admin");
    render(<AdminOverview onOpenTelemetry={vi.fn()} />);

    const network = await screen.findByTestId("admin-attention-network");
    const backup = await screen.findByTestId("admin-attention-backup");
    const calendars = await screen.findByTestId("admin-attention-calendars");
    expect(calendars).toHaveTextContent("School");
    expect(calendars).not.toHaveTextContent("Football");
    expect(screen.getByTestId("admin-overview-calendars")).toHaveTextContent("1 of 2 up to date");
    expect(screen.getByTestId("admin-overview-backup")).toHaveTextContent("1 hour ago");

    fireEvent.click(within(network).getByRole("link", { name: "Network devices" }));
    expect(window.location.pathname).toBe("/admin/network-devices");
    expect(within(backup).getByRole("link", { name: "Backups" })).toHaveAttribute(
      "href",
      "/admin/backups"
    );
    window.history.replaceState({}, "", "/");
  });

  it("leaves a fact unknown when its answer is not what the page expects", async () => {
    mockFacts({ backups: { files: [] }, sources: { nope: true } as unknown as unknown[] });
    render(<AdminOverview onOpenTelemetry={vi.fn()} />);
    expect(await screen.findByTestId("admin-overview-errors")).toHaveTextContent("2");
    expect(screen.getByTestId("admin-overview-backup")).toHaveTextContent("—");
    expect(screen.getByTestId("admin-overview-calendars")).toHaveTextContent("—");
  });

  it("counts the errors in the log apart from the excerpt, and says when there are more", async () => {
    const warnings = Array.from({ length: 25 }, (_, index) =>
      row(`w${index}`, "warn", 1000 + index)
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: Parameters<typeof globalThis.fetch>[0]) => {
        const url = String(input);
        if (url.includes("system-status")) return new Response(JSON.stringify(STATUS));
        if (url.includes("level=warn")) {
          return new Response(JSON.stringify({ rows: warnings, nextCursor: null }));
        }
        if (url.includes("level=error")) {
          return new Response(
            JSON.stringify({ rows: [row("e1", "error", 1)], nextCursor: "next" })
          );
        }
        return new Response("{}", { status: 404 });
      })
    );
    render(<AdminOverview onOpenTelemetry={vi.fn()} />);
    // The newest 20 entries shown are all warnings; the older error still counts.
    expect(await screen.findByTestId("admin-overview-errors")).toHaveTextContent("1+");
    expect(within(screen.getByTestId("admin-overview-logs")).getAllByRole("listitem")).toHaveLength(
      20
    );
  });
});
