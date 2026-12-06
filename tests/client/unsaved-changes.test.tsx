import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AdminRoutes, navigateAdmin } from "@/admin/AdminRoutes";
import { DraftNotice, UnsavedChangesProvider, useUnsavedChanges } from "@/admin/unsavedChanges";
import { SaveBar } from "@/components/SaveBar";
import { clearAdminDraft, readAdminDraft, writeAdminDraft } from "@/lib/adminDrafts";
import { guardLeave } from "@/lib/leaveGuard";
import { navigateHousehold } from "@/shell/routes";

/** Pattern contract S-1 to S-3: one save bar that appears with the first change, a question
 * before leaving a page with unsaved changes, and a draft when the page goes away without
 * asking. */

/** A page with one text value, reporting its unsaved changes like an admin page does. */
function Page({ initial = "stored" }: { initial?: string }) {
  const [stored] = useState(initial);
  const [value, setValue] = useState(initial);
  const changes = value === stored ? 0 : 1;
  const { draft, clearDraft } = useUnsavedChanges({
    changes,
    discard: () => setValue(stored),
    draftKey: "test-page",
    draftValue: value,
  });
  return (
    <div>
      {draft !== null && (
        <DraftNotice
          onRestore={() => {
            setValue(draft);
            clearDraft();
          }}
          onDiscard={clearDraft}
        />
      )}
      <input aria-label="Value" value={value} onChange={(e) => setValue(e.target.value)} />
    </div>
  );
}

function renderPage() {
  return render(
    <UnsavedChangesProvider>
      <Page />
    </UnsavedChangesProvider>
  );
}

beforeEach(() => {
  window.history.replaceState({}, "", "/admin/settings");
});

afterEach(() => {
  cleanup();
  window.history.replaceState({}, "", "/");
  vi.restoreAllMocks();
});

describe("SaveBar", () => {
  it("is absent with no changes and says how many it writes when there are", () => {
    const onSave = vi.fn();
    const onDiscard = vi.fn();
    const { rerender } = render(
      <SaveBar
        changes={0}
        saving={false}
        onSave={onSave}
        onDiscard={onDiscard}
        saveLabel="Save"
        discardLabel="Discard"
      />
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();

    rerender(
      <SaveBar
        changes={2}
        saving={false}
        onSave={onSave}
        onDiscard={onDiscard}
        saveLabel="Save 2 changes"
        discardLabel="Discard"
        saveTestId="save"
      />
    );
    expect(screen.getByRole("group", { name: "Save 2 changes" })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("save"));
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });

  it("keeps Save outlined and out of reach while a change cannot be written or a save runs", () => {
    const { rerender } = render(
      <SaveBar
        changes={1}
        saving={false}
        canSave={false}
        onSave={vi.fn()}
        onDiscard={vi.fn()}
        saveLabel="Save 1 change"
        discardLabel="Discard"
      />
    );
    const save = screen.getByRole("button", { name: "Save 1 change" });
    expect(save).toBeDisabled();
    // A disabled primary is outlined, not a faded primary (pattern contract S-2).
    expect(save.className).toMatch(/disabled:border/);
    expect(screen.getByRole("button", { name: "Discard" })).toBeEnabled();

    rerender(
      <SaveBar
        changes={0}
        saving
        onSave={vi.fn()}
        onDiscard={vi.fn()}
        saveLabel="Saving…"
        discardLabel="Discard"
      />
    );
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Discard" })).toBeDisabled();
  });
});

describe("leaving a page with unsaved changes", () => {
  it("goes straight on while nothing changed", () => {
    renderPage();
    navigateAdmin("/admin/backups");
    expect(window.location.pathname).toBe("/admin/backups");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("asks first, stays on Keep editing and leaves without the changes on Leave", () => {
    renderPage();
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "edited" } });

    act(() => navigateAdmin("/admin/backups"));
    const dialog = screen.getByRole("alertdialog", { name: "Leave without saving?" });
    expect(dialog).toHaveTextContent("You have 1 change that is not saved.");
    fireEvent.click(screen.getByTestId("admin-unsaved-stay"));
    expect(window.location.pathname).toBe("/admin/settings");
    expect(screen.getByLabelText("Value")).toHaveValue("edited");

    act(() => navigateHousehold("/"));
    fireEvent.click(screen.getByTestId("admin-unsaved-leave"));
    expect(window.location.pathname).toBe("/");
    expect(screen.getByLabelText("Value")).toHaveValue("stored");
  });

  it("asks before Lock admin", () => {
    const onLock = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 200 }))
    );
    render(<AdminRoutes pathname="/admin/not-a-page" onLock={onLock} />);
    // No page reports changes here; a guard installed by one would stop the lock.
    fireEvent.click(screen.getByTestId("admin-lock-button"));
    expect(onLock).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();

    const proceed = vi.fn();
    renderPage();
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "edited" } });
    act(() => guardLeave(proceed));
    expect(proceed).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("admin-unsaved-leave"));
    expect(proceed).toHaveBeenCalledTimes(1);
  });

  it("asks the browser to confirm closing or reloading the tab", () => {
    renderPage();
    const quiet = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(quiet);
    expect(quiet.defaultPrevented).toBe(false);

    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "edited" } });
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });
});

describe("drafts", () => {
  it("keeps the changes when the page goes away without asking and offers them next time", () => {
    const first = renderPage();
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "edited" } });
    // Admin locking itself after inactivity unmounts the page without asking.
    first.unmount();

    renderPage();
    expect(screen.getByLabelText("Value")).toHaveValue("stored");
    expect(screen.getByTestId("admin-draft-notice")).toHaveTextContent(
      "This page had changes that were not saved when you left it."
    );
    fireEvent.click(screen.getByTestId("admin-draft-restore"));
    expect(screen.getByLabelText("Value")).toHaveValue("edited");
    expect(screen.queryByTestId("admin-draft-notice")).not.toBeInTheDocument();
  });

  it("offers a draft once and keeps none after leaving on purpose or discarding it", () => {
    const first = renderPage();
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "edited" } });
    first.unmount();
    const second = renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.getByLabelText("Value")).toHaveValue("stored");
    second.unmount();
    renderPage();
    expect(screen.queryByTestId("admin-draft-notice")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "edited again" } });
    act(() => navigateAdmin("/admin/backups"));
    fireEvent.click(screen.getByTestId("admin-unsaved-leave"));
    cleanup();
    renderPage();
    expect(screen.queryByTestId("admin-draft-notice")).not.toBeInTheDocument();
  });

  it("keeps the changes when the tab is closed anyway", () => {
    renderPage();
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "edited" } });
    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(readAdminDraft("test-page")).toBe("edited");
  });

  it("drops a draft older than a day and survives storage that refuses it", () => {
    const now = Date.parse("2026-12-06T12:00:00Z");
    writeAdminDraft("old", { a: 1 }, now);
    expect(readAdminDraft("old", now + 60_000)).toEqual({ a: 1 });
    expect(readAdminDraft("old", now + 25 * 60 * 60 * 1000)).toBeNull();
    expect(readAdminDraft("old", now)).toBeNull();

    localStorage.setItem("marplanner.adminDraft.v1.broken", "{not json");
    expect(readAdminDraft("broken")).toBeNull();
    clearAdminDraft("broken");

    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    expect(() => writeAdminDraft("full", 1)).not.toThrow();
  });
});
