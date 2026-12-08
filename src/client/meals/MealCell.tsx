import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import { Plus } from "lucide-react";
import type { MenuItem, Slot } from "../../shared";
import {
  emphasisOf,
  MEAL_ORIGIN_TONE_CLASS,
  ONE_OFF_ORIGIN,
  originIdOf,
  toneOf,
  type MealOriginTone,
} from "./meal-origins";
import { formatCalendarDate } from "@/lib/dates";

/** What a cell needs to tint its chips: plan tones, the selected pills, and each origin's name. */
export interface MealCellOrigin {
  tones: ReadonlyMap<string, MealOriginTone>;
  selected: readonly string[];
  labels: ReadonlyMap<string, string>;
}

const NO_ORIGIN: MealCellOrigin = { tones: new Map(), selected: [], labels: new Map() };

export interface MealCellProps {
  date: string;
  slot: Slot;
  items: MenuItem[];
  isToday: boolean;
  onAdd(date: string, slot: Slot): void;
  onSelect(date: string, item: MenuItem): void;
  /** Origin tones and highlight; without it recurring chips use the unknown tone. */
  origin?: MealCellOrigin;
}

function formatDate(date: string, language: string): string {
  return formatCalendarDate(date, language, "long");
}

export function MealCell({
  date,
  slot,
  items,
  isToday,
  onAdd,
  onSelect,
  origin = NO_ORIGIN,
}: MealCellProps) {
  const { t, language } = useTranslation();
  const dateLabel = formatDate(date, language);
  const addLabel = `${t("meals.week.add")} ${t(`meals.slot.${slot}` as "meals.slot.breakfast" | "meals.slot.lunch" | "meals.slot.snack" | "meals.slot.dinner").toLowerCase()} ${t("meals.week.on")} ${dateLabel}`;

  if (items.length === 0) {
    return (
      // eslint-disable-next-line ui-policy/raw-controls -- Native grid-cell surface stretches to the whole meal row; token-sized and covered by family density tests.
      <button
        type="button"
        data-testid={`meal-cell-${date}-${slot}`}
        className={`group flex min-h-[var(--control-height)] items-start border-t p-2 text-control transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${isToday ? "bg-selected/10" : ""}`}
        onClick={() => onAdd(date, slot)}
        aria-label={addLabel}
      >
        {/* Always shown: a kiosk has no hover to reveal it. */}
        <span className="flex size-[var(--control-height)] items-center justify-center rounded-xl border border-dashed text-muted-foreground">
          <Plus aria-hidden="true" data-testid="meal-cell-add-icon" />
        </span>
      </button>
    );
  }

  return (
    <div
      data-testid={`meal-cell-${date}-${slot}`}
      className={`group relative min-h-28 border-t p-2 ${isToday ? "bg-selected/10" : ""}`}
    >
      {/* The free space of the cell adds another meal; the "+" in its corner says so without
          reserving a row of its own, so the week keeps its height. */}
      {/* eslint-disable-next-line ui-policy/raw-controls -- Native surface under the meals fills the whole cell, so the touch target is the cell itself. */}
      <button
        type="button"
        className="absolute inset-0 flex min-h-[var(--control-height)] items-end justify-end p-2 text-control text-muted-foreground transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        onClick={() => onAdd(date, slot)}
        aria-label={addLabel}
      >
        <Plus aria-hidden="true" data-testid="meal-cell-add-icon" className="size-5" />
      </button>
      <div className="pointer-events-none relative flex min-w-0 flex-col gap-2 pb-6">
        {items.map((item) => {
          const originId = originIdOf(item);
          const tone = toneOf(originId, origin.tones);
          const originLabel =
            origin.labels.get(originId) ??
            t(originId === ONE_OFF_ORIGIN ? "meals.origin.oneOff" : "meals.origin.recurring");
          return (
            // eslint-disable-next-line ui-policy/raw-controls -- Native entry card grows with user content and retains block text flow inside the meal grid.
            <button
              key={item.entryId}
              type="button"
              data-testid="meal-entry-card"
              data-entry-id={item.entryId}
              data-source={item.source}
              data-origin={originId}
              data-emphasis={emphasisOf(originId, origin.selected)}
              title={originLabel}
              className={cn(
                "meal-origin-chip pointer-events-auto min-h-[var(--control-height)] rounded-xl border px-2.5 py-2 text-left text-control leading-snug shadow-xs transition-shadow break-words hyphens-auto hover:shadow-md",
                MEAL_ORIGIN_TONE_CLASS[tone]
              )}
              onClick={() => onSelect(date, item)}
            >
              <span className={item.note !== null && !item.isTombstone ? "italic" : undefined}>
                {item.isTombstone ? t("meals.menu.tombstoneLabel") : item.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
