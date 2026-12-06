import { useEffect, useMemo, useState } from "react";

import { AdminPage } from "@/components/AdminPage";
import { ErrorNotice } from "@/components/ErrorNotice";
import { ChoicePills } from "@/components/ChoicePills";
import { SaveBar } from "@/components/SaveBar";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useT } from "@/i18n";
import type { MessageKey } from "@/i18n/messages";
import { LocalizedApiError, responseMessage } from "@/lib/api-error";
import { authFetch } from "@/lib/credential";
import { useHouseholdSettingsContext } from "@/lib/householdSettings";
import { PluginContribution } from "@/plugins/contributions";
import {
  DEFAULT_CELEBRATION_SETTINGS,
  type CelebrationSettings,
  type EffectiveSettings,
  type LocaleObject,
  type PeriodId,
} from "../../shared";
import {
  changedDayPeriods,
  DayPeriodRows,
  dayPeriodsProblem,
  saveDayPeriods,
  useDayPeriods,
  type DayPeriodDrafts,
} from "./DayPeriodsManagement";
import { saveBarLabel } from "./saveBarLabel";
import { SettingRow, SettingsGroup } from "./settingsLayout";
import { DraftNotice, useUnsavedChanges } from "./unsavedChanges";
import { timeZoneGroups } from "./timezones";
import {
  WeatherManagement,
  toWeatherFormState,
  weatherFormDirty,
  weatherFormProblem,
  weatherPayload,
  type WeatherFormState,
} from "./WeatherManagement";

/**
 * The household-wide settings on one page, as grouped lists: the household (language, week
 * start, completion sound, time zone), the day periods and, while the weather plugin is active,
 * the weather location. One save bar writes every change (pattern contract S-1, S-2): up to
 * three settings objects, the settings API taking one object per write, then each changed day
 * period. Settings are read on each mount, because the household context does not refresh after
 * a write; saving asks it to reload so the rest of the app follows.
 */

const SAVED_VISIBLE_MS = 3000;

interface SettingsFormState {
  locale: LocaleObject;
  celebration: CelebrationSettings;
  /** null: the weather plugin contributes no settings, so none are shown or written. */
  weather: WeatherFormState | null;
}

/** What a draft keeps when the page goes away with unsaved changes. */
interface SettingsDraft {
  form: SettingsFormState;
  periods: DayPeriodDrafts;
}

function fromSettings(data: EffectiveSettings): SettingsFormState {
  return {
    locale: data.locale,
    celebration: data.celebration ?? DEFAULT_CELEBRATION_SETTINGS,
    weather: data.weather ? toWeatherFormState(data.weather) : null,
  };
}

/** How many values differ between the form and what is stored. */
function countChanges(form: SettingsFormState, stored: SettingsFormState): number {
  let changes = 0;
  if (form.locale.language !== stored.locale.language) changes += 1;
  if (form.locale.weekStartDay !== stored.locale.weekStartDay) changes += 1;
  if (form.locale.timezone !== stored.locale.timezone) changes += 1;
  if (form.celebration.sound !== stored.celebration.sound) changes += 1;
  if (form.weather && stored.weather) {
    if (form.weather.lat !== stored.weather.lat) changes += 1;
    if (form.weather.lon !== stored.weather.lon) changes += 1;
    if (form.weather.label !== stored.weather.label) changes += 1;
  }
  return changes;
}

export function SettingsManagement() {
  const t = useT();
  const household = useHouseholdSettingsContext();
  const dayPeriods = useDayPeriods();

  const [form, setForm] = useState<SettingsFormState | null>(null);
  const [persisted, setPersisted] = useState<SettingsFormState | null>(null);
  const [periodDrafts, setPeriodDrafts] = useState<DayPeriodDrafts>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    authFetch("/api/settings", { credentials: "include" })
      .then(async (response) => {
        if (!response.ok) throw new Error("load failed");
        const data = fromSettings((await response.json()) as EffectiveSettings);
        if (cancelled) return;
        setForm(data);
        setPersisted(data);
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  // "Saved" goes away by itself; an edit or unmounting cancels the timer.
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), SAVED_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [saved]);

  // Built from the stored zone, so a zone outside the curated list stays offered until Save even
  // after another one is picked.
  const zoneGroups = useMemo(
    () => timeZoneGroups(persisted?.locale.timezone ?? ""),
    [persisted?.locale.timezone]
  );

  const periods = dayPeriods.periods ?? [];
  const changedPeriods = changedDayPeriods(periods, periodDrafts);
  const changes = (form && persisted ? countChanges(form, persisted) : 0) + changedPeriods.length;

  function discard() {
    setForm(persisted);
    setPeriodDrafts({});
    setError(null);
  }

  const { draft, clearDraft } = useUnsavedChanges<SettingsDraft | null>({
    changes,
    discard,
    draftKey: "settings",
    draftValue: form ? { form, periods: periodDrafts } : null,
  });

  function edit(update: (current: SettingsFormState) => SettingsFormState) {
    setForm((current) => (current ? update(current) : current));
    setSaved(false);
    setError(null);
  }

  function changeLocale(patch: Partial<LocaleObject>) {
    edit((current) => ({ ...current, locale: { ...current.locale, ...patch } }));
  }

  function changeWeather(patch: Partial<WeatherFormState>) {
    edit((current) =>
      current.weather ? { ...current, weather: { ...current.weather, ...patch } } : current
    );
  }

  function changePeriod(id: PeriodId, start: string) {
    setPeriodDrafts((current) => ({ ...current, [id]: start }));
    setSaved(false);
    setError(null);
  }

  function restoreDraft(kept: SettingsDraft, stored: SettingsFormState) {
    // Only the groups this page still shows: a weather draft without the weather plugin is
    // dropped.
    setForm({ ...kept.form, weather: stored.weather && kept.form.weather });
    setPeriodDrafts(kept.periods);
    clearDraft();
  }

  // Retry only what failed: reloading the settings would replace edits already made to them.
  function retryLoad() {
    setError(null);
    if (loadFailed) {
      setLoadFailed(false);
      setAttempt((value) => value + 1);
    }
    if (dayPeriods.loadFailed) void dayPeriods.reload();
  }

  async function putObject(
    object: "locale" | "celebration" | "weather",
    settings: unknown
  ): Promise<EffectiveSettings> {
    const response = await authFetch("/api/settings", {
      method: "PUT",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ object, settings }),
    });
    if (!response.ok) {
      throw new LocalizedApiError(await responseMessage(response, t("admin.settings.saveError")));
    }
    return (await response.json()) as EffectiveSettings;
  }

  const localeDirty =
    form !== null &&
    persisted !== null &&
    (form.locale.language !== persisted.locale.language ||
      form.locale.timezone !== persisted.locale.timezone ||
      form.locale.weekStartDay !== persisted.locale.weekStartDay);
  const celebrationDirty =
    form !== null && persisted !== null && form.celebration.sound !== persisted.celebration.sound;
  const weatherDirty =
    form?.weather != null &&
    persisted?.weather != null &&
    weatherFormDirty(form.weather, persisted.weather);
  const weatherProblem = form?.weather ? weatherFormProblem(form.weather) : null;
  const periodsProblem =
    changedPeriods.length > 0 ? dayPeriodsProblem(periods, periodDrafts, t) : null;
  const canSave = !saving && changes > 0 && weatherProblem === null && periodsProblem === null;

  async function save() {
    if (!form || !persisted || !canSave) return;
    setSaving(true);
    setError(null);
    let wrote = false;
    try {
      if (localeDirty) {
        const data = await putObject("locale", form.locale);
        wrote = true;
        setPersisted((p) => p && { ...p, locale: data.locale });
        setForm((f) => f && { ...f, locale: data.locale });
      }
      if (celebrationDirty) {
        const data = await putObject("celebration", form.celebration);
        wrote = true;
        setPersisted((p) => p && { ...p, celebration: data.celebration });
        setForm((f) => f && { ...f, celebration: data.celebration });
      }
      if (weatherDirty && form.weather) {
        const data = await putObject("weather", weatherPayload(form.weather));
        wrote = true;
        const next = data.weather ? toWeatherFormState(data.weather) : form.weather;
        setPersisted((p) => p && { ...p, weather: next });
        setForm((f) => f && { ...f, weather: next });
      }
      if (changedPeriods.length > 0) {
        try {
          await saveDayPeriods(periods, periodDrafts);
          wrote = true;
          setPeriodDrafts({});
        } finally {
          // Some periods may have been written before a failure: show what is stored now.
          const stored = await dayPeriods.reload();
          if (stored) {
            setPeriodDrafts((current) =>
              Object.fromEntries(
                Object.entries(current).filter(
                  ([id, start]) => stored.find((period) => period.id === id)?.start !== start
                )
              )
            );
          }
        }
      }
      setSaved(true);
    } catch (cause) {
      const reason =
        cause instanceof LocalizedApiError ? cause.message : t("admin.settings.saveError");
      // Values are written one by one, so a failure after a write means only a later one
      // failed: say what was kept rather than suggesting nothing was saved.
      setError(wrote ? `${t("admin.settings.partialSaved")} ${reason}` : reason);
    } finally {
      setSaving(false);
      if (wrote) household?.retry();
    }
  }

  const failed = loadFailed || dayPeriods.loadFailed;
  // The page appears once, with the day periods, rather than growing a group after it showed.
  const ready = form !== null && (dayPeriods.periods !== null || dayPeriods.loadFailed);
  const loading = !failed && !ready;

  return (
    <AdminPage
      title={t("admin.page.settings")}
      className="@container gap-6"
      data-testid="settings-management"
    >
      {draft && persisted && (
        <DraftNotice onRestore={() => restoreDraft(draft, persisted)} onDiscard={clearDraft} />
      )}
      <ErrorNotice
        message={failed ? t("admin.settings.loadError") : (error ?? periodsProblem)}
        data-testid="settings-error"
      />
      {failed && (
        <div>
          <Button type="button" variant="outline" data-testid="settings-retry" onClick={retryLoad}>
            {t("admin.settings.retry")}
          </Button>
        </div>
      )}
      {loading && <p className="text-muted-foreground text-control">…</p>}

      {form && ready && (
        <div className="grid items-start gap-6 @3xl:grid-cols-2" data-testid="settings-columns">
          <div className="flex min-w-0 flex-col gap-6">
            <SettingsGroup title={t("admin.settings.group.household")}>
              <SettingRow label={t("admin.settings.language")}>
                <ChoicePills
                  value={form.locale.language}
                  groupLabel={t("admin.settings.language")}
                  disabled={saving}
                  onChange={(language) => changeLocale({ language })}
                  options={[
                    { value: "en", label: "English", "data-testid": "settings-language-en" },
                    { value: "es", label: "Español", "data-testid": "settings-language-es" },
                  ]}
                />
              </SettingRow>
              <SettingRow label={t("admin.settings.weekStart")}>
                <ChoicePills
                  value={String(form.locale.weekStartDay)}
                  groupLabel={t("admin.settings.weekStart")}
                  disabled={saving}
                  onChange={(day) => changeLocale({ weekStartDay: Number(day) })}
                  options={[
                    {
                      value: "1",
                      label: t("admin.settings.monday"),
                      "data-testid": "settings-week-start-1",
                    },
                    {
                      value: "0",
                      label: t("admin.settings.sunday"),
                      "data-testid": "settings-week-start-0",
                    },
                  ]}
                />
              </SettingRow>
              <SettingRow
                label={t("admin.settings.celebrationSound")}
                note={t("admin.settings.celebrationSoundDescription")}
              >
                <ChoicePills
                  value={form.celebration.sound ? "on" : "off"}
                  groupLabel={t("admin.settings.celebrationSound")}
                  disabled={saving}
                  onChange={(value) =>
                    edit((current) => ({ ...current, celebration: { sound: value === "on" } }))
                  }
                  options={[
                    {
                      value: "on",
                      label: t("admin.settings.celebrationSoundOn"),
                      "data-testid": "settings-celebration-sound-on",
                    },
                    {
                      value: "off",
                      label: t("admin.settings.celebrationSoundOff"),
                      "data-testid": "settings-celebration-sound-off",
                    },
                  ]}
                />
              </SettingRow>
              <SettingRow
                label={t("admin.settings.timezone")}
                note={t("admin.settings.timezoneDescription")}
              >
                <Select
                  value={form.locale.timezone}
                  onValueChange={(timezone) => changeLocale({ timezone })}
                  disabled={saving}
                >
                  <SelectTrigger
                    data-testid="settings-timezone"
                    aria-label={t("admin.settings.timezone")}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {zoneGroups.map((group) => (
                      <SelectGroup key={group.id}>
                        <SelectLabel>
                          {t(`admin.settings.tzGroup.${group.id}` as MessageKey)}
                        </SelectLabel>
                        {group.options.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
              </SettingRow>
            </SettingsGroup>

            {dayPeriods.periods && dayPeriods.periods.length > 0 && (
              <SettingsGroup
                title={t("dayPeriods.management.title")}
                data-testid="day-periods-management"
              >
                <DayPeriodRows
                  periods={dayPeriods.periods}
                  drafts={periodDrafts}
                  activePeriodId={dayPeriods.activePeriodId}
                  disabled={saving}
                  onChange={changePeriod}
                />
              </SettingsGroup>
            )}
          </div>

          <PluginContribution pluginId="weather" group="admin" contributionId="weather">
            {form.weather && (
              <WeatherManagement value={form.weather} onChange={changeWeather} disabled={saving} />
            )}
          </PluginContribution>
        </div>
      )}

      {saved && changes === 0 && (
        <p role="status" data-testid="settings-saved" className="text-control">
          {t("admin.save.saved")}
        </p>
      )}
      <SaveBar
        changes={changes}
        saving={saving}
        canSave={canSave}
        onSave={() => void save()}
        onDiscard={discard}
        saveLabel={saveBarLabel(t, changes, saving)}
        discardLabel={t("admin.save.discard")}
        saveTestId="settings-save"
      />
    </AdminPage>
  );
}
