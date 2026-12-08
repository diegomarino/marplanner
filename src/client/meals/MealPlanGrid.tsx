import { useMemo } from "react";

import { useTranslation } from "@/i18n";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { MenuItem, Slot } from "../../shared";
import { MealCell, type MealCellOrigin } from "./MealCell";
import { MealOriginPills } from "./MealOriginPills";
import type { MealOriginPill, MealOriginTone } from "./meal-origins";
import { formatCalendarDate, formatCalendarRange } from "@/lib/dates";

const SLOTS: Slot[] = ["breakfast", "lunch", "snack", "dinner"];

function formatWeekday(date: string, language: string): string {
  const weekday = formatCalendarDate(date, language, "weekdayShort").replace(/\.$/, "");
  return weekday.charAt(0).toLocaleUpperCase(language) + weekday.slice(1);
}

function dayNumber(date: string): string {
  return formatCalendarDate(date, "en", "day");
}

export interface MealPlanGridProps {
  weekDates: string[];
  weekMenu: Record<string, Record<Slot, MenuItem[]>>;
  todayDate: string | null;
  pending: boolean;
  onPrevious(): void;
  onCurrent(): void;
  onNext(): void;
  onAdd(date: string, slot: Slot): void;
  onSelect(date: string, item: MenuItem): void;
  /** Heading level of the week range: "h1" on the family board, "h3" under an admin panel heading. */
  titleAs?: "h1" | "h3";
  /** Origin pills and chip tints (spec O4). Without it no pill row renders and recurring chips use
   * the unknown tone. */
  origin?: {
    pills: MealOriginPill[];
    tones: ReadonlyMap<string, MealOriginTone>;
    selected: readonly string[];
    onSelectedChange(next: string[]): void;
  };
}

export function MealPlanGrid({
  weekDates,
  weekMenu,
  todayDate,
  pending,
  onPrevious,
  onCurrent,
  onNext,
  onAdd,
  onSelect,
  titleAs = "h1",
  origin,
}: MealPlanGridProps) {
  const { t, language } = useTranslation();
  const cellOrigin = useMemo<MealCellOrigin | undefined>(
    () =>
      origin && {
        tones: origin.tones,
        selected: origin.selected,
        labels: new Map(origin.pills.map((pill) => [pill.id, pill.label])),
      },
    [origin]
  );
  const range = weekDates.length
    ? formatCalendarRange(weekDates[0], weekDates[weekDates.length - 1], language)
    : null;
  return (
    <section className="flex h-full min-w-0 flex-col" aria-label={t("meals.week.title")}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 px-1">
        {range &&
          (titleAs === "h3" ? (
            <h3 className="text-2xl font-bold tracking-tight">{range}</h3>
          ) : (
            <h1 className="text-3xl font-bold tracking-tight">{range}</h1>
          ))}
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="rounded-full"
            onClick={onPrevious}
            aria-label={t("meals.week.previous")}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button type="button" variant="outline" className="px-5" onClick={onCurrent}>
            {t("meals.week.today")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="rounded-full"
            onClick={onNext}
            aria-label={t("meals.week.next")}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
          {pending && (
            <span role="status" className="text-muted-foreground">
              {t("meals.week.loading")}
            </span>
          )}
        </div>
      </div>
      {origin && (
        <MealOriginPills
          pills={origin.pills}
          selected={origin.selected}
          onChange={origin.onSelectedChange}
        />
      )}
      <div
        data-testid="meal-plan-grid"
        className="flex-1 overflow-x-auto rounded-3xl border bg-card shadow-xs"
      >
        <div className="grid min-w-[44rem] grid-cols-[6rem_repeat(7,minmax(0,1fr))]">
          <div className="flex items-center border-r px-3 py-2 text-sm font-semibold text-muted-foreground">
            {t("meals.week.slot")}
          </div>
          {weekDates.map((date) => {
            const today = todayDate === date;
            return (
              <div
                key={date}
                data-testid={`meal-day-heading-${date}`}
                className={`flex items-center justify-center gap-1.5 border-r px-2 py-2 text-control font-medium last:border-r-0 ${today ? "bg-selected/20 text-foreground" : "text-muted-foreground"}`}
              >
                <span>{formatWeekday(date, language)}</span>
                <span
                  className={
                    today
                      ? "bg-primary text-primary-foreground inline-flex size-7 items-center justify-center rounded-full font-semibold tabular-nums"
                      : "font-semibold text-foreground tabular-nums"
                  }
                >
                  {dayNumber(date)}
                </span>
              </div>
            );
          })}
          {SLOTS.map((slot) => (
            <div key={slot} data-slot-row={slot} className="contents">
              <div className="flex min-h-28 items-start border-r border-t bg-muted/30 px-3 py-3 text-control font-semibold">
                {t(
                  `meals.slot.${slot}` as
                    | "meals.slot.breakfast"
                    | "meals.slot.lunch"
                    | "meals.slot.snack"
                    | "meals.slot.dinner"
                )}
              </div>
              {weekDates.map((date) => (
                <MealCell
                  key={`${date}-${slot}`}
                  date={date}
                  slot={slot}
                  items={weekMenu[date]?.[slot] ?? []}
                  isToday={todayDate === date}
                  onAdd={onAdd}
                  onSelect={onSelect}
                  origin={cellOrigin}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
