import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CompletionCelebration } from "@/chores/CompletionCelebration";
import { PrinterAttention } from "@/printing/PrinterAttention";
import { PrinterSessionProvider } from "@/printing/PrinterSession";
import { AUTO_PRINT_CHANGED_EVENT } from "@/printing/printerStatus";
import { notifyPrintIntentEnqueued } from "@/printing/queueWakeup";
import { REMEMBERED_PRINTER_KEY } from "@/printing/rememberedPrinter";
import { createFakePrintTransport, PrintTransportError } from "@/printing/transport";

vi.mock("@/lib/householdSettings", () => ({
  useHouseholdSettingsContext: () => ({ language: "en" }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const TODAY = new Intl.DateTimeFormat("en-CA").format(new Date());
const FUTURE = "2999-01-01";

/** The daily briefing's settings: by default it prints by itself after the morning chores. */
function briefingSettings(autoPrint: boolean) {
  return { generationTime: "06:00", autoPrintTrigger: autoPrint ? "morning_complete" : null };
}

/** Jobs as `[derivedState, targetDate]`; a bare state means a job for today. */
function queueFetch(jobs: Array<string | [string, string]>, { autoPrint = true } = {}) {
  return vi.fn((url: string) =>
    Promise.resolve(
      new Response(
        JSON.stringify(
          url === "/api/printing/status"
            ? { active: true }
            : url === "/api/daily-briefing/settings"
              ? briefingSettings(autoPrint)
              : url === "/api/printing/jobs"
                ? {
                    jobs: jobs.map((job, i) => {
                      const [derivedState, targetDate] =
                        typeof job === "string" ? [job, TODAY] : job;
                      return { id: `job-${i}`, derivedState, targetDate };
                    }),
                  }
                : { registered: true }
        )
      )
    )
  );
}

describe("PrinterAttention", () => {
  it("opens with dialog focus, uses the shared pair action, and returns focus after Escape", async () => {
    const transport = createFakePrintTransport();
    const fetchMock = vi.fn((url: string) =>
      Promise.resolve(
        new Response(
          JSON.stringify(
            url === "/api/printing/status"
              ? { active: true }
              : url === "/api/daily-briefing/settings"
                ? briefingSettings(true)
                : { registered: true }
          )
        )
      )
    );
    vi.stubGlobal("fetch", fetchMock);
    render(
      <PrinterSessionProvider transport={transport}>
        <PrinterAttention />
      </PrinterSessionProvider>
    );

    const pill = await screen.findByTestId("printer-attention-pill");
    expect(pill).toBeInTheDocument();

    fireEvent.click(pill);
    const dialog = screen.getByTestId("printer-attention-dialog");
    // The shared primitive owns modal mechanics (portal, Escape and focus restoration), rather
    // than this surface recreating them with document listeners.
    expect(dialog).toHaveAttribute("data-slot", "dialog-content");
    expect(screen.getByTestId("printer-attention-pair")).toHaveFocus();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("printer-attention-dialog")).not.toBeInTheDocument();
      expect(pill).toHaveFocus();
    });

    fireEvent.click(pill);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    await waitFor(() => {
      expect(screen.queryByTestId("printer-attention-dialog")).not.toBeInTheDocument();
      expect(pill).toHaveFocus();
    });

    // Pairing goes through the shared session; once paired the dialog closes and the notice
    // leaves the bar.
    fireEvent.click(pill);
    fireEvent.click(screen.getByTestId("printer-attention-pair"));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/printing/capability",
        expect.objectContaining({ method: "POST" })
      )
    );
    await waitFor(() =>
      expect(screen.queryByTestId("printer-attention-pill")).not.toBeInTheDocument()
    );
  });

  it("turns amber while the briefing would print by itself with no printer, stays open on a failed pair and goes away once paired", async () => {
    window.localStorage.clear(); // no remembered printer, so no gesture-free reconnect
    const transport = createFakePrintTransport();
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve(
          new Response(
            JSON.stringify(
              url === "/api/printing/status"
                ? { active: true }
                : url === "/api/daily-briefing/settings"
                  ? briefingSettings(true)
                  : { registered: true }
            )
          )
        )
      )
    );
    render(
      <PrinterSessionProvider transport={transport}>
        <PrinterAttention />
      </PrinterSessionProvider>
    );

    const pill = await screen.findByTestId("printer-attention-pill");
    await waitFor(() => expect(pill).toHaveAttribute("data-status", "needed"));
    expect(pill.className).toContain("bg-warning/25");
    expect(pill).toHaveTextContent("Printer not connected");

    fireEvent.click(pill);
    transport.scriptPairFailure();
    fireEvent.click(screen.getByTestId("printer-attention-pair"));
    await waitFor(() =>
      expect(screen.getByTestId("printer-attention-state")).toHaveAttribute(
        "data-state",
        "unpaired"
      )
    );
    expect(screen.getByTestId("printer-attention-dialog")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("printer-attention-pair"));
    await waitFor(() => {
      expect(screen.queryByTestId("printer-attention-dialog")).not.toBeInTheDocument();
    });
    // A paired, idle printer takes no room in the bar.
    expect(screen.queryByTestId("printer-attention-pill")).not.toBeInTheDocument();
  });

  it("does not render the attention pill when the real plugin-status boundary reports inactive", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ active: false }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <PrinterSessionProvider transport={createFakePrintTransport()}>
        <PrinterAttention />
      </PrinterSessionProvider>
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/printing/status", { credentials: "include" });
    expect(screen.queryByTestId("printer-attention-pill")).not.toBeInTheDocument();
  });

  it("opens the pairing prompt by itself when queued work finds no paired printer", async () => {
    window.localStorage.clear();
    const fetchMock = queueFetch(["printed", "pending"]);
    vi.stubGlobal("fetch", fetchMock);
    render(
      <PrinterSessionProvider transport={createFakePrintTransport()}>
        <PrinterAttention />
      </PrinterSessionProvider>
    );
    await screen.findByTestId("printer-attention-pill");

    act(() => notifyPrintIntentEnqueued());

    const dialog = await screen.findByTestId("printer-attention-dialog");
    expect(dialog).toHaveAttribute("data-reason", "waiting-work");
    // Something is waiting: the slot turns red and asks to connect the printer.
    expect(screen.getByTestId("printer-attention-pill")).toHaveAttribute("data-status", "waiting");
    expect(screen.getByTestId("printer-attention-pill")).toHaveTextContent("Connect the printer");
    expect(screen.getByText("Something is ready to print!")).toBeInTheDocument();
    expect(screen.getByTestId("printer-attention-state")).toHaveTextContent(
      "No printer has been paired on this screen yet. Connect the printer and it will print by itself."
    );
    expect(screen.getByTestId("printer-attention-pair")).toHaveTextContent("Pair printer");
    expect(fetchMock).toHaveBeenCalledWith("/api/printing/jobs", expect.anything());

    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    await waitFor(() =>
      expect(screen.queryByTestId("printer-attention-dialog")).not.toBeInTheDocument()
    );
  });

  it("stays closed when the wake finds nothing waiting for a printer", async () => {
    window.localStorage.clear();
    // A future-dated job stays pending, but the server only claims today's work.
    const fetchMock = queueFetch(["printed", "dead-letter", ["pending", FUTURE]]);
    vi.stubGlobal("fetch", fetchMock);
    render(
      <PrinterSessionProvider transport={createFakePrintTransport()}>
        <PrinterAttention />
      </PrinterSessionProvider>
    );
    await screen.findByTestId("printer-attention-pill");

    act(() => notifyPrintIntentEnqueued());
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/api/printing/jobs", expect.anything())
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByTestId("printer-attention-dialog")).not.toBeInTheDocument();
  });

  it("waits for an on-screen celebration to finish before prompting", async () => {
    window.localStorage.clear();
    vi.stubGlobal("fetch", queueFetch(["pending"]));
    const view = render(
      <PrinterSessionProvider transport={createFakePrintTransport()}>
        <PrinterAttention />
        <CompletionCelebration
          colorKey="blue"
          emojis={[]}
          title="Morning done!"
          sound={false}
          onDismiss={() => {}}
        />
      </PrinterSessionProvider>
    );
    await screen.findByTestId("printer-attention-pill");

    act(() => notifyPrintIntentEnqueued());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(screen.getByTestId("completion-celebration")).toBeInTheDocument();
    expect(screen.queryByTestId("printer-attention-dialog")).not.toBeInTheDocument();

    view.rerender(
      <PrinterSessionProvider transport={createFakePrintTransport()}>
        <PrinterAttention />
      </PrinterSessionProvider>
    );
    expect(await screen.findByTestId("printer-attention-dialog")).toHaveAttribute(
      "data-reason",
      "waiting-work"
    );
  });

  it("reads the auto-print setting again when the screen comes back into view", async () => {
    window.localStorage.clear();
    let autoPrint = false;
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve(
          new Response(
            JSON.stringify(
              url === "/api/printing/status"
                ? { active: true }
                : url === "/api/daily-briefing/settings"
                  ? briefingSettings(autoPrint)
                  : { registered: true }
            )
          )
        )
      )
    );
    render(
      <PrinterSessionProvider transport={createFakePrintTransport()}>
        <PrinterAttention />
      </PrinterSessionProvider>
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(screen.queryByTestId("printer-attention-pill")).not.toBeInTheDocument();

    // Auto-print was turned on in admin meanwhile.
    autoPrint = true;
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(await screen.findByTestId("printer-attention-pill")).toHaveAttribute(
      "data-status",
      "needed"
    );
  });

  it("reads the auto-print setting again when it is saved on this screen", async () => {
    window.localStorage.clear();
    let autoPrint = false;
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve(
          new Response(
            JSON.stringify(
              url === "/api/printing/status"
                ? { active: true }
                : url === "/api/daily-briefing/settings"
                  ? briefingSettings(autoPrint)
                  : { registered: true }
            )
          )
        )
      )
    );
    render(
      <PrinterSessionProvider transport={createFakePrintTransport()}>
        <PrinterAttention />
      </PrinterSessionProvider>
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(screen.queryByTestId("printer-attention-pill")).not.toBeInTheDocument();

    // Saved in admin on this same screen, which keeps the top bar mounted.
    autoPrint = true;
    act(() => {
      window.dispatchEvent(new Event(AUTO_PRINT_CHANGED_EVENT));
    });
    expect(await screen.findByTestId("printer-attention-pill")).toHaveAttribute(
      "data-status",
      "needed"
    );
  });

  it("treats an unreadable briefing setting as auto-print off", async () => {
    window.localStorage.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve(
          url === "/api/daily-briefing/settings"
            ? new Response(JSON.stringify(briefingSettings(true)), { status: 404 })
            : new Response(
                JSON.stringify(
                  url === "/api/printing/status" ? { active: true } : { registered: true }
                )
              )
        )
      )
    );
    render(
      <PrinterSessionProvider transport={createFakePrintTransport()}>
        <PrinterAttention />
      </PrinterSessionProvider>
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(screen.queryByTestId("printer-attention-pill")).not.toBeInTheDocument();
  });

  it("renders nothing outside a printer session", () => {
    const { container } = render(<PrinterAttention />);
    expect(container).toBeEmptyDOMElement();
  });

  function rememberPrinter(name: string) {
    window.localStorage.setItem(
      REMEMBERED_PRINTER_KEY,
      JSON.stringify({ deviceId: "dev-1", name, serviceUuid: "svc", characteristicUuid: "chr" })
    );
  }

  it.each([
    ["Kitchen printer", "The printer “Kitchen printer” is not connected."],
    ["", "The usual printer is not connected."],
  ])("says a printer was paired before (%j) and offers to reconnect it", async (name, expected) => {
    window.localStorage.clear();
    rememberPrinter(name);
    const transport = createFakePrintTransport();
    transport.scriptReconnectFailure(new PrintTransportError("pairing_required", "gone"));
    vi.stubGlobal("fetch", queueFetch([]));
    render(
      <PrinterSessionProvider transport={transport}>
        <PrinterAttention />
      </PrinterSessionProvider>
    );
    const pill = await screen.findByTestId("printer-attention-pill");
    await waitFor(() => expect(pill).toHaveAttribute("data-status", "needed"));
    fireEvent.click(pill);
    expect(screen.getByTestId("printer-attention-state")).toHaveTextContent(expected);
    expect(screen.getByTestId("printer-attention-pair")).toHaveTextContent("Reconnect printer");
  });

  it("shows nothing while a remembered printer is connected and idle", async () => {
    window.localStorage.clear();
    rememberPrinter("Kitchen printer");
    vi.stubGlobal("fetch", queueFetch([]));
    render(
      <PrinterSessionProvider transport={createFakePrintTransport()}>
        <PrinterAttention />
      </PrinterSessionProvider>
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(screen.queryByTestId("printer-attention-pill")).not.toBeInTheDocument();
  });

  it("shows nothing with no printer when nothing prints by itself, and turns red once work waits", async () => {
    window.localStorage.clear();
    vi.stubGlobal("fetch", queueFetch(["pending"], { autoPrint: false }));
    render(
      <PrinterSessionProvider transport={createFakePrintTransport()}>
        <PrinterAttention />
      </PrinterSessionProvider>
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(screen.queryByTestId("printer-attention-pill")).not.toBeInTheDocument();

    act(() => notifyPrintIntentEnqueued());
    const pill = await screen.findByTestId("printer-attention-pill");
    expect(pill).toHaveAttribute("data-status", "waiting");
    expect(pill.className).toContain("bg-destructive");
  });

  it.each(["Kitchen printer", ""])(
    "closes an automatic prompt when a gesture-free reconnect of %j succeeds meanwhile",
    async (name) => {
      window.localStorage.clear();
      rememberPrinter(name);
      const transport = createFakePrintTransport();
      transport.scriptReconnectFailure();
      vi.stubGlobal("fetch", queueFetch(["pending"]));
      render(
        <PrinterSessionProvider transport={transport} pollIntervalMs={300}>
          <PrinterAttention />
        </PrinterSessionProvider>
      );
      const pill = await screen.findByTestId("printer-attention-pill");
      await waitFor(() => expect(pill).toHaveAttribute("data-status", "needed"));

      act(() => notifyPrintIntentEnqueued());
      expect(await screen.findByTestId("printer-attention-dialog")).toHaveAttribute(
        "data-reason",
        "waiting-work"
      );

      // The next background attempt succeeds and the prompt goes away by itself.
      await waitFor(() => expect(pill).not.toBeInTheDocument(), { timeout: 2000 });
      await waitFor(() =>
        expect(screen.queryByTestId("printer-attention-dialog")).not.toBeInTheDocument()
      );
    }
  );
});
