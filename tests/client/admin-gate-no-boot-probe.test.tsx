import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AdminGate } from "@/admin/AdminGate";
import { LanguageProvider } from "@/i18n";
import { AdminUnlockProvider } from "@/lib/adminUnlock";

const household = vi.hoisted(() => ({ context: undefined as undefined | { language: string } }));
vi.mock("@/lib/householdSettings", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/householdSettings")>()),
  useHouseholdSettingsContext: () => household.context,
}));

/** ADR-061 (amended): pre-unlock surfaces (the Admin affordance and the PIN gate) issue NO
 * authenticated GET /api/settings of their own. The PIN gate speaks the household language the
 * shell's settings context already holds, and English without one.
 */
describe("AdminGate — ADR-061: no boot-time /api/settings probe pre-unlock", () => {
  let mockFetch: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockFetch = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify({ locale: { language: "es" } }), { status: 200 }))
    );
    vi.stubGlobal("fetch", mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  const settingsCalls = () =>
    mockFetch.mock.calls.filter(([url]) => String(url).includes("/api/settings"));

  it("shows the PIN keypad directly without issuing GET /api/settings", () => {
    render(
      <AdminUnlockProvider>
        <AdminGate />
      </AdminUnlockProvider>
    );

    expect(screen.getByTestId("admin-pin-keypad")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("PIN")).not.toBeInTheDocument();
    expect(settingsCalls()).toHaveLength(0);
  });

  it("speaks the household language the shell already loaded, still without a request", async () => {
    household.context = { language: "es" };
    try {
      render(
        <LanguageProvider>
          <AdminUnlockProvider>
            <AdminGate />
          </AdminUnlockProvider>
        </LanguageProvider>
      );
      expect(await screen.findByText("Escribe el PIN de 4 a 6 cifras.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Cifra 1" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Cancelar" })).toBeInTheDocument();
      expect(settingsCalls()).toHaveLength(0);
    } finally {
      household.context = undefined;
    }
  });
});
