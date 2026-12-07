import "temporal-polyfill/global";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Temporal } from "temporal-polyfill";
import { ChoreColumns } from "@/chores/ChoreColumns";
import { useTranslation } from "@/i18n";
import { useHouseholdSettings } from "@/lib/householdSettings";
import { Button } from "@/components/ui/button";
import { formatCalendarDate } from "@/lib/dates";
import { todayInHouseholdTimezone } from "@/lib/household-date";

/** Full-page chores surface; date navigation belongs here, outside the shared columns. */
export function ChoresBoard(): React.JSX.Element {
  const { language, t } = useTranslation();
  const { timezone } = useHouseholdSettings();
  const today = timezone === null ? null : todayInHouseholdTimezone(timezone);
  const [dayOffset, setDayOffset] = useState(0);
  const selectedDate = useMemo(
    () =>
      today === null
        ? undefined
        : Temporal.PlainDate.from(today).add({ days: dayOffset }).toString(),
    [dayOffset, today]
  );
  const dateLabel = useMemo(
    () => (selectedDate ? formatCalendarDate(selectedDate, language, "long") : null),
    [language, selectedDate]
  );

  return (
    <main className="flex h-[calc(100dvh-5rem)] min-h-0 flex-col gap-4 p-6">
      <div className="flex shrink-0 items-center justify-between gap-4">
        {/* The page is named like its tab, with the day it shows beside the name. */}
        <h1 className="text-2xl font-semibold">
          {t("shell.nav.tasks")}
          {dateLabel && (
            <>
              {" "}
              <span className="text-muted-foreground" data-testid="chores-board-date">
                · {dateLabel}
              </span>
            </>
          )}
        </h1>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={t("chores.board.previousDay")}
            onClick={() => setDayOffset((current) => current - 1)}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button type="button" variant="outline" onClick={() => setDayOffset(0)}>
            {t("chores.board.today")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={t("chores.board.nextDay")}
            onClick={() => setDayOffset((current) => current + 1)}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      </div>
      <ChoreColumns date={selectedDate} layout="scroll" />
    </main>
  );
}
