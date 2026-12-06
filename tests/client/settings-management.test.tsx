import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SettingsManagement } from "@/admin/SettingsManagement";
import { LanguageProvider } from "@/i18n";
import { messages } from "@/i18n/messages";
import type { DayPeriodDTO, EffectiveSettings } from "../../src/shared";

/** The Settings page: grouped lists for the household (language and week start as pills, the
 * completion sound, a grouped time zone list), the day periods and the weather location, with
 * one save bar for all of them (pattern contract S-1, S-2). The Radix select is replaced by a
 * native one so the tests can pick a value. Day periods and WeatherManagement render for real,
 * they are part of this page's save.
 */

const retry = vi.fn();
const household = { timezone: "Europe/Madrid", language: "en", weekStartDay: 1, retry };

vi.mock("@/lib/householdSettings", () => ({
  useHouseholdSettings: () => household,
  useHouseholdSettingsContext: () => household,
}));

vi.mock("@/components/ui/select", async () => {
  const { createContext, useContext } = await import("react");
  type Props = { children?: ReactNode } & Record<string, unknown>;
  const Ctx = createContext<{ value: string; onValueChange: (value: string) => void } | null>(null);
  return {
    Select: ({ value, onValueChange, children }: Props) => (
      <Ctx.Provider
        value={{ value: value as string, onValueChange: onValueChange as (v: string) => void }}
      >
        {children}
      </Ctx.Provider>
    ),
    // The trigger carries the label association and the test id, as the real one does.
    SelectTrigger: ({ id, "data-testid": testId, "aria-label": label }: Props) => {
      const select = useContext(Ctx)!;
      return (
        <input
          id={id as string}
          aria-label={label as string}
          data-testid={testId as string}
          value={select.value}
          onChange={(event) => select.onValueChange(event.target.value)}
        />
      );
    },
    SelectValue: () => null,
    SelectContent: ({ children }: Props) => <ul>{children}</ul>,
    SelectGroup: ({ children }: Props) => <ul>{children}</ul>,
    SelectLabel: ({ children }: Props) => <li data-group-label="">{children}</li>,
    SelectItem: ({ value }: Props) => <li data-option={value as string} />,
  };
});

const SETTINGS: EffectiveSettings = {
  locale: { timezone: "Europe/Madrid", language: "en", weekStartDay: 1 },
  celebration: { sound: true },
  weather: { lat: 40.4168, lon: -3.7038, label: "Madrid" },
};
const NO_WEATHER: EffectiveSettings = { locale: SETTINGS.locale, celebration: { sound: true } };

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

const PERIODS: DayPeriodDTO[] = [
  { id: "morning", labelKey: "dayPeriod.morning", start: "05:00", sortOrder: 0 },
  { id: "afternoon", labelKey: "dayPeriod.afternoon", start: "12:00", sortOrder: 1 },
  { id: "evening", labelKey: "dayPeriod.evening", start: "18:00", sortOrder: 2 },
  { id: "night", labelKey: "dayPeriod.night", start: "21:00", sortOrder: 3 },
];

/** The PATCHes made to day periods so far, in order, as `[id, start]`. */
function patches() {
  return vi
    .mocked(globalThis.fetch)
    .mock.calls.filter(([, init]) => init?.method === "PATCH")
    .map(([input, init]) => [
      String(input).split("/").at(-1),
      (JSON.parse(String(init!.body)) as { start: string }).start,
    ]);
}

/** The bodies of the PUTs made so far, in order. */
function puts() {
  return vi
    .mocked(globalThis.fetch)
    .mock.calls.filter(([, init]) => init?.method === "PUT")
    .map(([, init]) => JSON.parse(String(init!.body)) as { object: string; settings: unknown });
}

/** A GET that returns `initial`; each PUT echoes the object it wrote into the stored settings
 * unless `refuse` names that object. Day periods are listed and patched the same way; "period"
 * refuses every PATCH.
 */
function mockApi(initial: EffectiveSettings, refuse?: "locale" | "weather" | "period") {
  let stored = initial;
  let periods = PERIODS.map((period) => ({ ...period }));
  vi.mocked(globalThis.fetch).mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.startsWith("/api/day-periods")) {
      if (init?.method !== "PATCH") return jsonResponse(periods);
      if (refuse === "period") return jsonResponse({ message: "no" }, 400);
      const id = url.split("/").at(-1);
      const { start } = JSON.parse(String(init.body)) as { start: string };
      periods = periods.map((period) => (period.id === id ? { ...period, start } : period));
      return jsonResponse(periods.find((period) => period.id === id));
    }
    if (init?.method !== "PUT") return jsonResponse(stored);
    const body = JSON.parse(String(init.body)) as { object: "locale" | "weather"; settings: never };
    if (body.object === refuse) return jsonResponse({ message: "Unknown time zone" }, 400);
    stored = { ...stored, [body.object]: body.settings };
    return jsonResponse(stored);
  });
}

function renderSettings() {
  render(
    <LanguageProvider>
      <SettingsManagement />
    </LanguageProvider>
  );
}

/** Waits until the stored settings and the day periods are on the page. */
async function loaded() {
  await screen.findByTestId("settings-columns");
  await screen.findByTestId("day-period-night");
}

const saveButton = () => screen.getByTestId("settings-save");

const optionValues = () =>
  [...document.querySelectorAll("[data-option]")].map((option) =>
    option.getAttribute("data-option")
  );

describe("SettingsManagement", () => {
  beforeEach(() => {
    retry.mockClear();
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    cleanup();
  });

  it("shows the stored values as pills and a time zone, with nothing to save yet", async () => {
    mockApi(SETTINGS);
    renderSettings();

    await loaded();
    expect(screen.getByRole("radio", { name: "English" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Español" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "Monday" })).toBeChecked();
    expect(screen.getByLabelText("Time zone")).toHaveValue("Europe/Madrid");
    // Nothing changed, so there is no save bar (pattern contract S-2).
    expect(screen.queryByTestId("settings-save")).not.toBeInTheDocument();
    for (const key of [
      "admin.settings.celebrationSoundDescription",
      "admin.settings.timezoneDescription",
    ] as const) {
      expect(screen.getByText(messages.en[key])).toBeInTheDocument();
    }
  });

  it("offers UTC, the curated groups and a stored zone outside the list, each once", async () => {
    mockApi({ ...SETTINGS, locale: { ...SETTINGS.locale, timezone: "Etc/GMT+3" } });
    renderSettings();

    await loaded();
    const options = optionValues();
    expect(options).toEqual(expect.arrayContaining(["UTC", "Europe/Madrid", "Etc/GMT+3"]));
    for (const zone of ["UTC", "Europe/Madrid", "Etc/GMT+3"]) {
      expect(options.filter((option) => option === zone)).toHaveLength(1);
    }
    expect(
      [...document.querySelectorAll("[data-group-label]")].map((label) => label.textContent)
    ).toContain("Current setting");

    // Picking another zone keeps the original reachable until Save.
    fireEvent.change(screen.getByLabelText("Time zone"), { target: { value: "Europe/Madrid" } });
    expect(optionValues()).toContain("Etc/GMT+3");
  });

  it("groups the household and the day periods beside the weather, with one save bar below", async () => {
    mockApi(SETTINGS);
    renderSettings();
    await loaded();
    const columns = screen.getByTestId("settings-columns");
    expect(columns).toContainElement(screen.getByTestId("settings-timezone"));
    expect(columns).toContainElement(screen.getByTestId("day-periods-management"));
    expect(columns).toContainElement(screen.getByTestId("weather-management"));
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Household",
      "Day Periods",
      "Weather",
    ]);
    fireEvent.click(screen.getByTestId("settings-week-start-0"));
    expect(columns).not.toContainElement(saveButton());
    expect(screen.getAllByTestId("settings-save")).toHaveLength(1);
  });

  it("counts the changes on the save bar and hides it again when every edit is reverted", async () => {
    mockApi(SETTINGS);
    renderSettings();
    await loaded();
    fireEvent.click(screen.getByRole("radio", { name: "Español" }));
    expect(saveButton()).toHaveTextContent("Save 1 change");
    expect(saveButton()).toBeEnabled();
    fireEvent.click(screen.getByRole("radio", { name: "English" }));
    expect(screen.queryByTestId("settings-save")).not.toBeInTheDocument();
    const lat = screen.getByTestId("weather-lat-input");
    const lon = screen.getByTestId("weather-lon-input");
    const originalLat = (lat as HTMLInputElement).value;
    const originalLon = (lon as HTMLInputElement).value;
    fireEvent.change(lat, { target: { value: "1.5" } });
    fireEvent.change(lon, { target: { value: "2.5" } });
    fireEvent.change(screen.getByTestId("day-periods-start-input-night"), {
      target: { value: "22:00" },
    });
    expect(saveButton()).toHaveTextContent("Save 3 changes");
    fireEvent.change(lat, { target: { value: originalLat } });
    fireEvent.change(lon, { target: { value: originalLon } });
    fireEvent.change(screen.getByTestId("day-periods-start-input-night"), {
      target: { value: "21:00" },
    });
    expect(screen.queryByTestId("settings-save")).not.toBeInTheDocument();
  });

  it("puts every stored value back on Discard", async () => {
    mockApi(SETTINGS);
    renderSettings();
    await loaded();
    fireEvent.click(screen.getByTestId("settings-language-es"));
    fireEvent.change(screen.getByTestId("day-periods-start-input-night"), {
      target: { value: "22:00" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.getByTestId("settings-language-en")).toBeChecked();
    expect(screen.getByTestId("day-periods-start-input-night")).toHaveValue("21:00");
    expect(screen.queryByTestId("settings-save")).not.toBeInTheDocument();
    expect(puts()).toEqual([]);
  });

  it.each(["0x10", "1e3", "abc"])(
    "keeps Save blocked for the non-decimal latitude %s",
    async (bad) => {
      mockApi(SETTINGS);
      renderSettings();
      await loaded();
      fireEvent.change(screen.getByTestId("weather-lat-input"), { target: { value: bad } });
      fireEvent.change(screen.getByTestId("weather-lon-input"), { target: { value: "2" } });
      expect(saveButton()).toBeDisabled();
      expect(screen.getByTestId("weather-hint")).toBeInTheDocument();
    }
  );

  it.each([
    ["100", "2"],
    ["-90.5", "2"],
    ["40", "180.01"],
  ])(
    "blocks the out-of-range location %s, %s before any request, even with a locale edit",
    async (lat, lon) => {
      mockApi(SETTINGS);
      renderSettings();
      await loaded();
      fireEvent.click(screen.getByTestId("settings-week-start-0"));
      fireEvent.change(screen.getByTestId("weather-lat-input"), { target: { value: lat } });
      fireEvent.change(screen.getByTestId("weather-lon-input"), { target: { value: lon } });
      expect(saveButton()).toBeDisabled();
      expect(screen.getByTestId("weather-hint")).toHaveTextContent(
        messages.en["admin.settings.weatherRange"]
      );
      fireEvent.click(saveButton());
      expect(puts()).toEqual([]);
    }
  );

  it("saves a pill change as one locale object and asks the app to reload", async () => {
    mockApi(SETTINGS);
    renderSettings();

    await loaded();
    fireEvent.click(screen.getByTestId("settings-language-es"));
    fireEvent.click(screen.getByTestId("settings-week-start-0"));
    fireEvent.click(screen.getByTestId("settings-save"));

    await waitFor(() => expect(retry).toHaveBeenCalledTimes(1));
    expect(puts()).toEqual([
      {
        object: "locale",
        settings: { timezone: "Europe/Madrid", language: "es", weekStartDay: 0 },
      },
    ]);
    expect(await screen.findByTestId("settings-saved")).toBeInTheDocument();
    expect(screen.queryByTestId("settings-save")).not.toBeInTheDocument();
  });

  it("saves the completion sound switch as its own household object", async () => {
    mockApi(SETTINGS);
    renderSettings();

    await loaded();
    expect(screen.getByTestId("settings-celebration-sound-on")).toBeChecked();
    fireEvent.click(screen.getByTestId("settings-celebration-sound-off"));
    fireEvent.click(screen.getByTestId("settings-save"));

    await waitFor(() => expect(retry).toHaveBeenCalledTimes(1));
    expect(puts()).toEqual([{ object: "celebration", settings: { sound: false } }]);
    expect(screen.getByTestId("settings-celebration-sound-off")).toBeChecked();
  });

  it("saves only the weather when only the weather changed", async () => {
    mockApi(SETTINGS);
    renderSettings();

    await loaded();
    fireEvent.change(screen.getByTestId("weather-lat-input"), { target: { value: "41" } });
    fireEvent.click(screen.getByTestId("settings-save"));

    await waitFor(() => expect(retry).toHaveBeenCalledTimes(1));
    expect(puts()).toEqual([
      { object: "weather", settings: { lat: 41, lon: -3.7038, label: "Madrid" } },
    ]);
  });

  it("saves locale then weather on one click", async () => {
    mockApi(SETTINGS);
    renderSettings();

    await loaded();
    fireEvent.click(screen.getByTestId("settings-week-start-0"));
    fireEvent.change(screen.getByTestId("weather-label-input"), { target: { value: "Home" } });
    fireEvent.click(screen.getByTestId("settings-save"));

    await waitFor(() => expect(retry).toHaveBeenCalledTimes(1));
    expect(puts().map((put) => put.object)).toEqual(["locale", "weather"]);
    expect(puts()[1]!.settings).toEqual({ lat: 40.4168, lon: -3.7038, label: "Home" });
    expect(await screen.findByTestId("settings-saved")).toBeInTheDocument();
  });

  it("keeps the weather edit and still reloads the app when the second request is refused", async () => {
    mockApi(SETTINGS, "weather");
    renderSettings();

    await loaded();
    fireEvent.click(screen.getByTestId("settings-week-start-0"));
    fireEvent.change(screen.getByTestId("weather-lat-input"), { target: { value: "41" } });
    fireEvent.click(screen.getByTestId("settings-save"));

    const error = await screen.findByTestId("settings-error");
    // Truthful: the locale write succeeded, only the weather failed.
    expect(error).toHaveTextContent(messages.en["admin.settings.partialSaved"]);
    expect(error).toHaveTextContent(messages.en["admin.settings.saveError"]);
    expect(saveButton()).toBeEnabled();
    expect(screen.getByTestId("weather-lat-input")).toHaveValue("41");
    expect(screen.getByTestId("settings-week-start-0")).toBeChecked();
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("settings-saved")).not.toBeInTheDocument();
  });

  it("announces a refused save in its own words, never the server's, and keeps the edit", async () => {
    mockApi(SETTINGS, "locale");
    renderSettings();

    await loaded();
    fireEvent.click(screen.getByTestId("settings-week-start-0"));
    fireEvent.click(screen.getByTestId("settings-save"));

    const error = await screen.findByTestId("settings-error");
    expect(error).toHaveTextContent(messages.en["admin.settings.saveError"]);
    expect(error).not.toHaveTextContent(messages.en["admin.settings.partialSaved"]);
    expect(screen.getByTestId("settings-week-start-0")).toBeChecked();
    expect(saveButton()).toBeEnabled();
    expect(retry).not.toHaveBeenCalled();
  });

  it("falls back to its own message when the save never reaches the server", async () => {
    vi.mocked(globalThis.fetch).mockImplementation(async (input, init) => {
      if (init?.method === "PUT") throw new TypeError("network down");
      return jsonResponse(String(input) === "/api/day-periods" ? PERIODS : SETTINGS);
    });
    renderSettings();

    await loaded();
    fireEvent.click(screen.getByTestId("settings-week-start-0"));
    fireEvent.click(screen.getByTestId("settings-save"));

    expect(await screen.findByTestId("settings-error")).toHaveTextContent(
      messages.en["admin.settings.saveError"]
    );
  });

  it("stages Clear and writes it on Save", async () => {
    mockApi(SETTINGS);
    renderSettings();

    await loaded();
    fireEvent.click(screen.getByTestId("weather-clear"));
    expect(puts()).toEqual([]);
    fireEvent.click(screen.getByTestId("settings-save"));

    await waitFor(() => expect(retry).toHaveBeenCalledTimes(1));
    expect(puts()).toEqual([{ object: "weather", settings: { lat: null, lon: null } }]);
  });

  it("blocks Save and says why while only one coordinate is filled", async () => {
    mockApi(SETTINGS);
    renderSettings();

    await loaded();
    fireEvent.change(screen.getByTestId("weather-lon-input"), { target: { value: "" } });
    expect(saveButton()).toBeDisabled();
    expect(screen.getByTestId("weather-hint")).toBeInTheDocument();
    expect(puts()).toEqual([]);
  });

  it("leaves weather out when the plugin is inactive", async () => {
    mockApi(NO_WEATHER);
    renderSettings();

    await loaded();
    expect(screen.queryByTestId("weather-management")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("settings-language-es"));
    fireEvent.click(screen.getByTestId("settings-save"));

    await waitFor(() => expect(retry).toHaveBeenCalledTimes(1));
    expect(puts().map((put) => put.object)).toEqual(["locale"]);
  });

  it('hides "Saved" by itself', { timeout: 10_000 }, async () => {
    mockApi(SETTINGS);
    renderSettings();

    await loaded();
    fireEvent.click(screen.getByTestId("settings-week-start-0"));
    fireEvent.click(screen.getByTestId("settings-save"));
    expect(await screen.findByTestId("settings-saved")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId("settings-saved")).not.toBeInTheDocument(), {
      timeout: 5000,
    });
  });

  it('clears "Saved" as soon as the form is edited again', async () => {
    mockApi(SETTINGS);
    renderSettings();

    await loaded();
    fireEvent.click(screen.getByTestId("settings-week-start-0"));
    fireEvent.click(screen.getByTestId("settings-save"));
    await screen.findByTestId("settings-saved");
    fireEvent.click(screen.getByTestId("settings-language-es"));
    expect(screen.queryByTestId("settings-saved")).not.toBeInTheDocument();
  });

  it("announces a failed load and retries it", async () => {
    let settingsCalls = 0;
    vi.mocked(globalThis.fetch).mockImplementation(async (input) => {
      if (String(input) === "/api/day-periods") return jsonResponse(PERIODS);
      settingsCalls += 1;
      return settingsCalls === 1 ? jsonResponse({}, 500) : jsonResponse(SETTINGS);
    });
    renderSettings();

    expect(await screen.findByTestId("settings-error")).toHaveTextContent(
      messages.en["admin.settings.loadError"]
    );
    expect(screen.queryByTestId("settings-columns")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("settings-retry"));

    await loaded();
    expect(screen.queryByTestId("settings-error")).not.toBeInTheDocument();
  });

  it("writes moved day periods with the other changes, in an order the server accepts", async () => {
    mockApi(SETTINGS);
    renderSettings();
    await loaded();
    fireEvent.click(screen.getByTestId("settings-week-start-0"));
    fireEvent.change(screen.getByTestId("day-periods-start-input-morning"), {
      target: { value: "12:30" },
    });
    fireEvent.change(screen.getByTestId("day-periods-start-input-afternoon"), {
      target: { value: "13:00" },
    });
    expect(saveButton()).toHaveTextContent("Save 3 changes");
    fireEvent.click(saveButton());

    await screen.findByTestId("settings-saved");
    expect(puts().map((put) => put.object)).toEqual(["locale"]);
    expect(patches()).toEqual([
      ["afternoon", "13:00"],
      ["morning", "12:30"],
    ]);
    expect(screen.getByTestId("day-period-morning")).toHaveTextContent("– 13:00");
  });

  it("says why out-of-order day periods cannot be saved, before any request", async () => {
    mockApi(SETTINGS);
    renderSettings();
    await loaded();
    fireEvent.change(screen.getByTestId("day-periods-start-input-afternoon"), {
      target: { value: "04:00" },
    });
    expect(screen.getByTestId("settings-error")).toHaveTextContent(
      "Afternoon must start after Morning."
    );
    expect(saveButton()).toBeDisabled();
    expect(patches()).toEqual([]);
  });

  it("keeps a refused day period edit and says what was saved", async () => {
    mockApi(SETTINGS, "period");
    renderSettings();
    await loaded();
    fireEvent.click(screen.getByTestId("settings-week-start-0"));
    fireEvent.change(screen.getByTestId("day-periods-start-input-night"), {
      target: { value: "22:00" },
    });
    fireEvent.click(saveButton());

    const error = await screen.findByTestId("settings-error");
    expect(error).toHaveTextContent(messages.en["admin.settings.partialSaved"]);
    expect(screen.getByTestId("day-periods-start-input-night")).toHaveValue("22:00");
    expect(saveButton()).toHaveTextContent("Save 1 change");
  });

  it("offers the changes kept when the page went away without saving, day periods included", async () => {
    mockApi(SETTINGS);
    const first = render(
      <LanguageProvider>
        <SettingsManagement />
      </LanguageProvider>
    );
    await loaded();
    fireEvent.click(screen.getByTestId("settings-week-start-0"));
    fireEvent.change(screen.getByTestId("weather-label-input"), { target: { value: "Home" } });
    fireEvent.change(screen.getByTestId("day-periods-start-input-night"), {
      target: { value: "22:00" },
    });
    // Admin locking itself after inactivity unmounts the page without asking.
    first.unmount();

    renderSettings();
    await loaded();
    expect(screen.getByTestId("settings-week-start-1")).toBeChecked();
    fireEvent.click(screen.getByTestId("admin-draft-restore"));
    expect(screen.getByTestId("settings-week-start-0")).toBeChecked();
    expect(screen.getByTestId("weather-label-input")).toHaveValue("Home");
    expect(screen.getByTestId("day-periods-start-input-night")).toHaveValue("22:00");
    expect(saveButton()).toHaveTextContent("Save 3 changes");
    expect(screen.queryByTestId("admin-draft-notice")).not.toBeInTheDocument();
  });

  it("retries only the day periods when they failed, keeping edits to the other settings", async () => {
    let periodCalls = 0;
    let settingsCalls = 0;
    vi.mocked(globalThis.fetch).mockImplementation(async (input) => {
      if (String(input) === "/api/day-periods") {
        periodCalls += 1;
        return periodCalls === 1 ? jsonResponse({}, 500) : jsonResponse(PERIODS);
      }
      settingsCalls += 1;
      return jsonResponse(SETTINGS);
    });
    renderSettings();
    await screen.findByTestId("settings-columns");
    fireEvent.click(screen.getByTestId("settings-week-start-0"));
    fireEvent.click(screen.getByTestId("settings-retry"));

    await screen.findByTestId("day-period-night");
    expect(settingsCalls).toBe(1);
    expect(screen.getByTestId("settings-week-start-0")).toBeChecked();
    expect(saveButton()).toHaveTextContent("Save 1 change");
  });
});
