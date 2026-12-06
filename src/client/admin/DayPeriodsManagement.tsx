import { useCallback, useEffect, useState } from "react";
import { authFetch } from "@/lib/credential";
import { DAY_PERIODS_CHANGED_EVENT } from "@/shell/screenAwakePreferences";
import { useHouseholdSettings } from "@/lib/householdSettings";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { DayPeriodDTO, type PeriodId } from "../../shared";
import { useTranslation } from "@/i18n";
import { interpolate } from "@/i18n/interpolate";
import type { MessageKey } from "@/i18n/messages";
import {
  derivedEndMinutes,
  minutesToHhmm,
  PeriodOrderError,
  PeriodUniquenessError,
  resolveActivePeriod,
  validateStartOrdering,
} from "../../shared/dayPeriods";
import { householdMinutesOfDay } from "@/lib/household-date";

/** The four day periods as rows of the Settings page (FR-012, FR-003). Settings owns the edited
 * start times and writes them with its one Save; this module loads the periods, draws the rows,
 * checks a set of edits and writes them in an order the server accepts. */

/** Maps each of the four fixed day periods to its own translation key. `period.id` is the
 * DB-schema-enforced `PeriodId` union, so a label is looked up through this typed map instead of
 * casting the server-supplied `labelKey` (SC-007). */
export const DAY_PERIOD_LABEL_KEYS: Record<PeriodId, MessageKey> = {
  morning: "dayPeriod.morning",
  afternoon: "dayPeriod.afternoon",
  evening: "dayPeriod.evening",
  night: "dayPeriod.night",
};

export type DayPeriodDrafts = Partial<Record<PeriodId, string>>;

/** The periods whose edited start differs from the stored one. */
export function changedDayPeriods(periods: DayPeriodDTO[], drafts: DayPeriodDrafts): PeriodId[] {
  return periods
    .filter((period) => {
      const draft = drafts[period.id];
      return draft !== undefined && draft !== period.start;
    })
    .map((period) => period.id);
}

/** The periods with every edit applied. */
function withDrafts(periods: DayPeriodDTO[], drafts: DayPeriodDrafts): DayPeriodDTO[] {
  return periods.map((period) => ({ ...period, start: drafts[period.id] ?? period.start }));
}

/** Why the edited start times cannot be saved, in words, or null when they can. */
export function dayPeriodsProblem(
  periods: DayPeriodDTO[],
  drafts: DayPeriodDrafts,
  t: (key: MessageKey) => string
): string | null {
  const proposed = withDrafts(periods, drafts);
  if (proposed.some((period) => period.start.trim() === ""))
    return t("dayPeriods.action.saveError");
  try {
    validateStartOrdering(proposed);
    return null;
  } catch (err) {
    if (err instanceof PeriodOrderError) {
      return interpolate(t("dayPeriods.action.orderError"), {
        period: t(DAY_PERIOD_LABEL_KEYS[err.periodId]),
        previous: t(DAY_PERIOD_LABEL_KEYS[err.prevPeriodId]),
      });
    }
    if (err instanceof PeriodUniquenessError) {
      return interpolate(t("dayPeriods.action.sameTimeError"), {
        first: t(DAY_PERIOD_LABEL_KEYS[err.periodId1]),
        second: t(DAY_PERIOD_LABEL_KEYS[err.periodId2]),
      });
    }
    return t("dayPeriods.action.saveError");
  }
}

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((item, index) =>
    permutations([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [
      item,
      ...rest,
    ])
  );
}

function ordered(periods: DayPeriodDTO[]): boolean {
  try {
    validateStartOrdering(periods);
    return true;
  } catch {
    return false;
  }
}

/** An order to write the changed periods in, one request each, so the stored periods stay in
 * order after every request: the server checks each change against the periods it holds. */
export function dayPeriodSaveOrder(periods: DayPeriodDTO[], drafts: DayPeriodDrafts): PeriodId[] {
  const changed = changedDayPeriods(periods, drafts);
  for (const order of permutations(changed)) {
    let current = periods;
    let valid = true;
    for (const id of order) {
      current = current.map((period) =>
        period.id === id ? { ...period, start: drafts[id] ?? period.start } : period
      );
      if (!ordered(current)) {
        valid = false;
        break;
      }
    }
    if (valid) return order;
  }
  return changed;
}

/** Writes the edited start times. Resolves once every write succeeded; rejects on the first
 * failure, after which the periods written so far stay written. Whatever was written is
 * announced, so the screen's night dimming follows the stored periods even after a failure. */
export async function saveDayPeriods(
  periods: DayPeriodDTO[],
  drafts: DayPeriodDrafts
): Promise<void> {
  let wrote = false;
  try {
    for (const id of dayPeriodSaveOrder(periods, drafts)) {
      const response = await authFetch(`/api/day-periods/${id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ start: (drafts[id] ?? "").trim() }),
      });
      if (!response.ok) throw new Error(`update day-period: ${response.status}`);
      wrote = true;
    }
  } finally {
    if (wrote) window.dispatchEvent(new Event(DAY_PERIODS_CHANGED_EVENT));
  }
}

/** The stored periods, reloaded on demand, and the one active now in the household time zone. */
export function useDayPeriods() {
  const { timezone: householdTimezone } = useHouseholdSettings();
  const timezone = householdTimezone ?? "Europe/Madrid";
  const [periods, setPeriods] = useState<DayPeriodDTO[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [activePeriodId, setActivePeriodId] = useState<PeriodId | null>(null);

  const reload = useCallback(async (): Promise<DayPeriodDTO[] | null> => {
    setLoadFailed(false);
    try {
      const response = await authFetch("/api/day-periods", { credentials: "include" });
      if (!response.ok) throw new Error(`list day-periods: ${response.status}`);
      const data = (await response.json()) as DayPeriodDTO[];
      setPeriods(data);
      return data;
    } catch {
      setLoadFailed(true);
      return null;
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (!periods || periods.length === 0) return;
    const compute = () => {
      try {
        setActivePeriodId(resolveActivePeriod(periods, householdMinutesOfDay(timezone)));
      } catch {
        setActivePeriodId(null);
      }
    };
    compute();
    const now = new Date();
    const msToNext = (60 - now.getSeconds()) * 1000 - now.getMilliseconds();
    let interval: ReturnType<typeof setInterval> | null = null;
    const timeout = setTimeout(() => {
      compute();
      interval = setInterval(compute, 60 * 1000);
    }, msToNext);
    return () => {
      clearTimeout(timeout);
      if (interval) clearInterval(interval);
    };
  }, [periods, timezone]);

  return { periods, loadFailed, reload, activePeriodId };
}

/** One row per period: its name, "now" on the active one, the editable start and the end that
 * follows from the next period's start. */
export function DayPeriodRows({
  periods,
  drafts,
  activePeriodId,
  disabled,
  onChange,
}: {
  periods: DayPeriodDTO[];
  drafts: DayPeriodDrafts;
  activePeriodId: PeriodId | null;
  disabled: boolean;
  onChange: (id: PeriodId, start: string) => void;
}) {
  const { t } = useTranslation();
  const proposed = withDrafts(periods, drafts);
  return (
    <>
      {proposed.map((period) => {
        let end: string;
        try {
          end = minutesToHhmm(derivedEndMinutes(proposed, period.id));
        } catch {
          end = "–";
        }
        const label = t(DAY_PERIOD_LABEL_KEYS[period.id]);
        const isActive = activePeriodId === period.id;
        return (
          <div
            key={period.id}
            data-testid={`day-period-${period.id}`}
            data-active={isActive || undefined}
            className={cn(
              "flex flex-wrap items-center justify-between gap-3 px-4 py-3",
              isActive && "bg-selected/15"
            )}
          >
            <div className="flex items-center gap-2">
              <span className="text-control font-semibold">{label}</span>
              {isActive && (
                <span className="bg-muted text-foreground rounded-full px-2 py-0.5 text-xs font-semibold">
                  {t("dayPeriods.activeNow")}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Input
                type="time"
                aria-label={interpolate(t("dayPeriods.action.startOf"), { period: label })}
                value={period.start}
                disabled={disabled}
                data-testid={`day-periods-start-input-${period.id}`}
                onChange={(event) => onChange(period.id, event.target.value)}
                className="w-32"
              />
              <span className="text-muted-foreground text-control">– {end}</span>
            </div>
          </div>
        );
      })}
    </>
  );
}
