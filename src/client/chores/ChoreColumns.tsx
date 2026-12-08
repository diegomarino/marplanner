import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ArrowDown, ArrowUp, Check, ChevronDown, ChevronRight, Flame, Loader2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ErrorNotice } from "@/components/ErrorNotice";
import { StatusToggle } from "@/components/StatusToggle";
import { Button } from "@/components/ui/button";
import { NotoEmoji } from "./noto-emoji";
import { useTodayChores } from "@/chores/useTodayChores";
import {
  CELEBRATION_CHEER_KEYS,
  CELEBRATION_TITLE_KEYS,
  CompletionCelebration,
} from "@/chores/CompletionCelebration";
import { preloadCelebrationSound } from "@/chores/celebration-sound";
import { useHouseholdSettings } from "@/lib/householdSettings";
import { useTranslation } from "@/i18n";
import { interpolate } from "@/i18n/interpolate";
import type { MessageKey } from "@/i18n/messages";
import { authFetch } from "@/lib/credential";
import { cn } from "@/lib/utils";
import {
  MEMBER_COLOR_KEYS,
  type BoardChore,
  type BoardColumn,
  type BoardDayPeriod,
  type DayPeriodDTO,
  type MemberCelebration,
  type MemberColorKey,
  type PeriodId,
  celebrationEmojis,
} from "../../shared";
import { resolveActivePeriod } from "../../shared/dayPeriods";
import { householdMinutesOfDay } from "@/lib/household-date";

const DAY_PERIOD_LABEL_KEYS: Record<PeriodId, MessageKey> = {
  morning: "dayPeriod.morning",
  afternoon: "dayPeriod.afternoon",
  evening: "dayPeriod.evening",
  night: "dayPeriod.night",
};

type MemberColorProfile = {
  id: string;
  colorKey: MemberColorKey;
  celebration?: MemberCelebration;
};
type MemberScale = {
  column: string;
  /** The column header: the member's colour (500) with the light avatar text. */
  badge: string;
  /** The open period's title: one step darker (600), readable on the card for every colour. */
  title: string;
  period: string;
  card: string;
  completeCard: string;
  progress: string;
};

const MEMBER_SCALES: Record<MemberColorKey, MemberScale> = {
  blue: {
    column: "bg-member-blue-100 border-member-blue-200",
    badge: "bg-member-blue-500 text-member-avatar-foreground",
    title: "text-member-blue-600",
    period: "bg-member-blue-200 border-member-blue-300",
    card: "border-member-blue-200 bg-member-blue-100",
    completeCard: "border-member-blue-500 bg-member-blue-300 text-member-blue-foreground",
    progress: "bg-member-blue-500",
  },
  sky: {
    column: "bg-member-sky-100 border-member-sky-200",
    badge: "bg-member-sky-500 text-member-avatar-foreground",
    title: "text-member-sky-600",
    period: "bg-member-sky-200 border-member-sky-300",
    card: "border-member-sky-200 bg-member-sky-100",
    completeCard: "border-member-sky-500 bg-member-sky-300 text-member-sky-foreground",
    progress: "bg-member-sky-500",
  },
  teal: {
    column: "bg-member-teal-100 border-member-teal-200",
    badge: "bg-member-teal-500 text-member-avatar-foreground",
    title: "text-member-teal-600",
    period: "bg-member-teal-200 border-member-teal-300",
    card: "border-member-teal-200 bg-member-teal-100",
    completeCard: "border-member-teal-500 bg-member-teal-300 text-member-teal-foreground",
    progress: "bg-member-teal-500",
  },
  green: {
    column: "bg-member-green-100 border-member-green-200",
    badge: "bg-member-green-500 text-member-avatar-foreground",
    title: "text-member-green-600",
    period: "bg-member-green-200 border-member-green-300",
    card: "border-member-green-200 bg-member-green-100",
    completeCard: "border-member-green-500 bg-member-green-300 text-member-green-foreground",
    progress: "bg-member-green-500",
  },
  lime: {
    column: "bg-member-lime-100 border-member-lime-200",
    badge: "bg-member-lime-500 text-member-avatar-foreground",
    title: "text-member-lime-600",
    period: "bg-member-lime-200 border-member-lime-300",
    card: "border-member-lime-200 bg-member-lime-100",
    completeCard: "border-member-lime-500 bg-member-lime-300 text-member-lime-foreground",
    progress: "bg-member-lime-500",
  },
  amber: {
    column: "bg-member-amber-100 border-member-amber-200",
    badge: "bg-member-amber-500 text-member-avatar-foreground",
    title: "text-member-amber-600",
    period: "bg-member-amber-200 border-member-amber-300",
    card: "border-member-amber-200 bg-member-amber-100",
    completeCard: "border-member-amber-500 bg-member-amber-300 text-member-amber-foreground",
    progress: "bg-member-amber-500",
  },
  orange: {
    column: "bg-member-orange-100 border-member-orange-200",
    badge: "bg-member-orange-500 text-member-avatar-foreground",
    title: "text-member-orange-600",
    period: "bg-member-orange-200 border-member-orange-300",
    card: "border-member-orange-200 bg-member-orange-100",
    completeCard: "border-member-orange-500 bg-member-orange-300 text-member-orange-foreground",
    progress: "bg-member-orange-500",
  },
  red: {
    column: "bg-member-red-100 border-member-red-200",
    badge: "bg-member-red-500 text-member-avatar-foreground",
    title: "text-member-red-600",
    period: "bg-member-red-200 border-member-red-300",
    card: "border-member-red-200 bg-member-red-100",
    completeCard: "border-member-red-500 bg-member-red-300 text-member-red-foreground",
    progress: "bg-member-red-500",
  },
  pink: {
    column: "bg-member-pink-100 border-member-pink-200",
    badge: "bg-member-pink-500 text-member-avatar-foreground",
    title: "text-member-pink-600",
    period: "bg-member-pink-200 border-member-pink-300",
    card: "border-member-pink-200 bg-member-pink-100",
    completeCard: "border-member-pink-500 bg-member-pink-300 text-member-pink-foreground",
    progress: "bg-member-pink-500",
  },
  violet: {
    column: "bg-member-violet-100 border-member-violet-200",
    badge: "bg-member-violet-500 text-member-avatar-foreground",
    title: "text-member-violet-600",
    period: "bg-member-violet-200 border-member-violet-300",
    card: "border-member-violet-200 bg-member-violet-100",
    completeCard: "border-member-violet-500 bg-member-violet-300 text-member-violet-foreground",
    progress: "bg-member-violet-500",
  },
};

const NEUTRAL_SCALE: MemberScale = {
  column: "bg-muted border-border",
  badge: "bg-muted text-foreground",
  title: "text-foreground",
  period: "bg-muted border-border",
  card: "border-border bg-card",
  completeCard: "border-foreground bg-muted text-foreground",
  progress: "bg-muted-foreground",
};

type ResolvedMemberScale = MemberScale & { colorVar: string };

function memberScale(profile: MemberColorProfile | undefined): ResolvedMemberScale {
  if (profile && MEMBER_COLOR_KEYS.includes(profile.colorKey)) {
    return {
      ...MEMBER_SCALES[profile.colorKey],
      colorVar: `var(--color-member-${profile.colorKey}-500)`,
    };
  }
  return { ...NEUTRAL_SCALE, colorVar: "var(--color-muted-foreground)" };
}

function householdNowMinutes(timezone: string): number {
  return householdMinutesOfDay(timezone);
}

interface ChoreColumnsProps {
  date?: string;
  layout: "fit" | "scroll";
}

export function ChoreColumns({ date, layout }: ChoreColumnsProps): React.JSX.Element {
  const { t } = useTranslation();
  const chores = useTodayChores(date);
  const [periods, setPeriods] = useState<DayPeriodDTO[] | null>(null);
  // Without the day periods, the current one cannot be known: the first one opens instead.
  const [periodsFailed, setPeriodsFailed] = useState(false);
  const [memberProfiles, setMemberProfiles] = useState<Map<string, MemberColorProfile>>(new Map());
  const [activePeriodByMember, setActivePeriodByMember] = useState<Record<string, PeriodId | null>>(
    {}
  );
  const { celebrationSound } = useHouseholdSettings();
  const celebration = chores.celebration;
  const celebrationProfile = celebration ? memberProfiles.get(celebration.memberId) : undefined;
  // Chosen once per celebration, so a re-render does not swap the line mid-animation.
  const cheerKey = useMemo(
    () =>
      celebration
        ? CELEBRATION_CHEER_KEYS[Math.floor(Math.random() * CELEBRATION_CHEER_KEYS.length)]
        : null,
    [celebration]
  );

  // Load the fanfare ahead of the first tap, so it plays with no delay.
  useEffect(() => {
    if (celebrationSound !== false) preloadCelebrationSound();
  }, [celebrationSound]);

  useEffect(() => {
    const controller = new AbortController();
    void authFetch("/api/members?lifecycle=active", {
      credentials: "include",
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`members: ${res.status}`);
        const data = (await res.json()) as MemberColorProfile[];
        if (!Array.isArray(data)) throw new Error("members: invalid response");
        setMemberProfiles(
          new Map(
            data
              .filter((member) => MEMBER_COLOR_KEYS.includes(member.colorKey))
              .map((member) => [member.id, member])
          )
        );
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void authFetch("/api/day-periods", { credentials: "include", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`day-periods: ${res.status}`);
        const data = await res.json();
        if (!Array.isArray(data)) throw new Error("day-periods: invalid response");
        setPeriods(data as DayPeriodDTO[]);
      })
      .catch(() => {
        if (!controller.signal.aborted) setPeriodsFailed(true);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const columns = chores.columns;
    if (columns === null || periods === null || chores.timezone === null) return;
    const activePeriod = resolveActivePeriod(periods, householdNowMinutes(chores.timezone));
    setActivePeriodByMember((current) => {
      const next = { ...current };
      for (const column of columns) {
        if (!(column.memberId in next)) next[column.memberId] = activePeriod;
      }
      return next;
    });
  }, [chores.columns, chores.timezone, periods]);

  // One period open per column; the column passes null when the open one is tapped, to close it.
  const selectPeriod = useCallback((memberId: string, periodId: PeriodId | null) => {
    setActivePeriodByMember((current) => ({ ...current, [memberId]: periodId }));
  }, []);

  return (
    <>
      {chores.error && (
        <ErrorNotice message={t(layout === "fit" ? "todayChores.error" : "chores.board.error")} />
      )}
      {chores.toggleError && <ErrorNotice message={chores.toggleError} className="mb-3" />}
      {chores.columns === null && !chores.error && (
        <p role="status" className="text-muted-foreground">
          {t(layout === "fit" ? "todayChores.loading" : "chores.board.loading")}
        </p>
      )}
      {chores.columns?.length === 0 && (
        <p className="text-muted-foreground">
          {t(layout === "fit" ? "todayChores.noChildren" : "chores.board.noChildren")}
        </p>
      )}
      {chores.columns && chores.columns.length > 0 && (
        <div
          data-testid="chore-columns"
          // `relative` makes this scroller the containing block of the visually hidden labels in
          // the column headers, so the columns it scrolls never widen the page on a phone.
          className="relative flex min-h-0 flex-1 items-stretch gap-4 overflow-x-auto pb-1 max-sm:snap-x max-sm:snap-mandatory"
        >
          {chores.columns.map((column) => (
            <ChoreColumn
              key={column.memberId}
              column={column}
              scale={memberScale(memberProfiles.get(column.memberId))}
              // No period opens until the current one is known, so the column never shows one
              // period and then jumps to another.
              activePeriod={
                column.memberId in activePeriodByMember
                  ? activePeriodByMember[column.memberId]
                  : periodsFailed
                    ? column.dayPeriods[0]?.id
                    : null
              }
              pending={chores.pending}
              t={t}
              onSelectPeriod={selectPeriod}
              onToggleChore={chores.requestToggle}
              layout={layout}
            />
          ))}
        </div>
      )}
      <ConfirmDialog
        open={chores.confirmTarget !== null}
        onOpenChange={(open) => {
          if (!open) chores.closeConfirm();
        }}
        title={t(
          layout === "fit"
            ? "todayChores.uncompleteConfirmTitle"
            : "chores.board.uncompleteConfirmTitle"
        )}
        description={t(
          layout === "fit"
            ? "todayChores.uncompleteConfirmDescription"
            : "chores.board.uncompleteConfirmDescription"
        )}
        confirmLabel={t(
          layout === "fit"
            ? "todayChores.uncompleteConfirmConfirm"
            : "chores.board.uncompleteConfirmConfirm"
        )}
        cancelLabel={t(
          layout === "fit"
            ? "todayChores.uncompleteConfirmCancel"
            : "chores.board.uncompleteConfirmCancel"
        )}
        onConfirm={chores.confirmUncomplete}
        confirmTestId={
          layout === "fit" ? "today-chores-uncomplete-confirm" : "chores-uncomplete-confirm"
        }
        cancelTestId={
          layout === "fit" ? "today-chores-uncomplete-cancel" : "chores-uncomplete-cancel"
        }
      />
      {celebration && (
        <CompletionCelebration
          key={celebration.id}
          colorKey={celebrationProfile?.colorKey ?? MEMBER_COLOR_KEYS[0]}
          emojis={celebrationEmojis(celebrationProfile?.celebration ?? { preset: "confetti" })}
          title={t(CELEBRATION_TITLE_KEYS[celebration.periodId])}
          message={cheerKey ? t(cheerKey) : undefined}
          sound={celebrationSound !== false}
          onDismiss={chores.dismissCelebration}
        />
      )}
    </>
  );
}

/** How many chores of the open period lie above and below the visible part of its list, so the
 * column can say "3 more below" and scroll there (pattern contract M-4). */
function useHiddenChores(deps: readonly unknown[]) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const [hidden, setHidden] = useState({ above: 0, below: 0 });

  useEffect(() => {
    const list = listRef.current;
    if (!list) {
      setHidden({ above: 0, below: 0 });
      return;
    }
    const measure = () => {
      const box = list.getBoundingClientRect();
      let above = 0;
      let below = 0;
      for (const item of list.querySelectorAll<HTMLElement>("[data-chore-item]")) {
        const rect = item.getBoundingClientRect();
        if (rect.top < box.top - 1) above += 1;
        else if (rect.bottom > box.bottom + 1) below += 1;
      }
      setHidden((current) =>
        current.above === above && current.below === below ? current : { above, below }
      );
    };
    measure();
    list.addEventListener("scroll", measure, { passive: true });
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    resize?.observe(list);
    // The list keeps its size while its content grows or shrinks; watch the content too.
    if (list.firstElementChild) resize?.observe(list.firstElementChild);
    return () => {
      list.removeEventListener("scroll", measure);
      resize?.disconnect();
    };
    // Re-measured when the open period or its chores change (the caller's deps).
  }, deps);

  const scroll = (direction: 1 | -1) =>
    listRef.current?.scrollBy({
      top: direction * listRef.current.clientHeight * 0.8,
      behavior: "smooth",
    });

  return { listRef, hidden, scroll };
}

/** The period a column opens when `wanted` is asked for: `wanted` itself when it has chores, else
 * the next period that has some, else the last one before it that had some. */
function periodToOpen(periods: readonly BoardDayPeriod[], wanted: PeriodId): PeriodId | null {
  const index = periods.findIndex((period) => period.id === wanted);
  const withChores = (period: BoardDayPeriod) => period.chores.length > 0;
  return (
    periods.slice(Math.max(index, 0)).find(withChores)?.id ??
    periods.slice(0, Math.max(index, 0)).reverse().find(withChores)?.id ??
    null
  );
}

function ChoreColumn({
  column,
  scale,
  activePeriod,
  pending,
  t,
  onSelectPeriod,
  onToggleChore,
  layout,
}: {
  column: BoardColumn;
  scale: ResolvedMemberScale;
  activePeriod: PeriodId | null | undefined;
  pending: ReadonlySet<string>;
  t: (key: MessageKey) => string;
  onSelectPeriod: (memberId: string, periodId: PeriodId | null) => void;
  onToggleChore: (chore: BoardChore, memberId: string) => void;
  layout: "fit" | "scroll";
}): React.JSX.Element {
  // A period with no chores for this child on this day is not shown (pattern contract M-2).
  const periods = column.dayPeriods.filter((period) => period.chores.length > 0);
  const openId = activePeriod ? periodToOpen(column.dayPeriods, activePeriod) : null;
  const openPeriod = periods.find((period) => period.id === openId) ?? null;
  // Re-measured whenever the chores shown change, not only their number: another day can bring
  // other chores, with longer names, in the same count.
  const { listRef, hidden, scroll } = useHiddenChores([
    openPeriod?.id,
    openPeriod?.chores.map((chore) => `${chore.id}:${chore.name}`).join("|"),
  ]);
  const listId = `chores-${layout}-${column.memberId}`;

  return (
    <div
      data-testid={`${layout === "fit" ? "today-chores" : "chores-board"}-column-${column.memberId}`}
      className={cn(
        // "fit" (Home) shares the width equally, down to a compact floor that still reads, so a
        // 13-inch kiosk fits four children without scrolling sideways; "scroll" (Tasks board)
        // keeps the roomier 220px column.
        // On a phone each column takes most of the width and snaps into place when swiped, so a
        // chore name reads whole and the next child peeks in at the edge.
        layout === "fit" ? "min-w-44 basis-0 max-sm:min-w-[85%]" : "min-w-[220px] basis-[220px]",
        "snap-start",
        "bg-card flex h-full min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border shadow-sm"
      )}
      // eslint-disable-next-line ui-policy/debt -- The configured member identity is passed through one CSS custom property into the token layer.
      style={{ "--member-color": scale.colorVar } as CSSProperties}
    >
      {/* The child's colour fills the header, with their name, streak and today's progress. */}
      <header
        className={cn(
          "flex shrink-0 flex-wrap items-center gap-2 px-3 py-2 tabular-nums",
          scale.badge
        )}
      >
        <span
          data-testid="today-chores-member-badge"
          className="min-w-0 flex-1 truncate text-lg font-semibold"
        >
          {column.displayName}
        </span>
        <span className="flex items-center gap-3 text-sm font-semibold">
          {column.streak !== null && (
            <span className="inline-flex items-center gap-1">
              <Flame aria-hidden="true" className="size-4 fill-current" />
              <span className="sr-only">{t("chores.board.streakLabel")}</span> {column.streak}
            </span>
          )}
          {column.todayProgress !== null && (
            <span className="inline-flex items-center gap-1">
              <Check aria-hidden="true" className="size-4" strokeWidth={3} />
              <span className="sr-only">{t("chores.board.progressLabel")}</span>{" "}
              {column.todayProgress.completed}/{column.todayProgress.total}
            </span>
          )}
        </span>
      </header>

      <div className="flex min-h-0 flex-1 flex-col p-2">
        {periods.length === 0 && (
          <p className="text-muted-foreground m-0 px-2 py-1">{t("todayChores.noChores")}</p>
        )}
        {periods.map((period) => {
          const open = period.id === openPeriod?.id;
          const done = period.chores.filter((chore) => chore.completed).length;
          const complete = period.chores.length > 0 && done === period.chores.length;
          const Chevron = open ? ChevronDown : ChevronRight;
          return (
            <section
              key={period.id}
              className={cn("flex flex-col", open && "min-h-0 flex-1")}
              data-testid={open ? "today-chores-active-period" : undefined}
              data-period-id={period.id}
            >
              {/* A period header is never filled, open or closed: only chores are (M-2). */}
              <h3 className="m-0">
                <Button
                  type="button"
                  aria-expanded={open}
                  aria-controls={open ? listId : undefined}
                  data-testid={`chores-period-${column.memberId}-${period.id}`}
                  onClick={() => onSelectPeriod(column.memberId, open ? null : period.id)}
                  variant="ghost"
                  className={cn(
                    "w-full justify-start gap-2 rounded-xl px-2 text-left",
                    open ? cn("font-bold", scale.title) : "font-medium text-foreground"
                  )}
                >
                  <Chevron aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.5} />
                  <span className="min-w-0 flex-1 truncate">
                    {t(DAY_PERIOD_LABEL_KEYS[period.id])}
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 text-sm tabular-nums",
                      !open && "text-muted-foreground"
                    )}
                  >
                    {done}/{period.chores.length}
                    {complete && <Check aria-hidden="true" className="size-3.5" />}
                  </span>
                </Button>
              </h3>
              {open && (
                <>
                  {/* The hints sit outside the list, so they never cover a chore. */}
                  {hidden.above > 0 && (
                    <div className="flex shrink-0 justify-center pb-1">
                      <MorePill
                        Icon={ArrowUp}
                        label={interpolate(t("todayChores.moreAbove"), {
                          count: String(hidden.above),
                        })}
                        onClick={() => scroll(-1)}
                      />
                    </div>
                  )}
                  <div
                    ref={listRef}
                    id={listId}
                    data-testid={`chores-list-${column.memberId}`}
                    className="min-h-0 flex-1 overflow-y-auto"
                  >
                    <ul className="m-0 flex list-none flex-col gap-2 p-0 pb-1">
                      {period.chores.map((chore) => (
                        <li key={chore.id} data-chore-item="">
                          <ChoreCard
                            chore={chore}
                            memberId={column.memberId}
                            pending={pending.has(chore.id)}
                            layout={layout}
                            onToggle={() => onToggleChore(chore, column.memberId)}
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                  {hidden.below > 0 && (
                    <div className="flex shrink-0 justify-center pt-1">
                      <MorePill
                        Icon={ArrowDown}
                        label={interpolate(t("todayChores.moreBelow"), {
                          count: String(hidden.below),
                        })}
                        onClick={() => scroll(1)}
                      />
                    </div>
                  )}
                </>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

/** "↓ 3 more below": says how many chores are out of view and scrolls one screen towards them.
 * Scrolling with a finger does the same; tapping a chore while the list moves never toggles it. */
function MorePill({
  Icon,
  label,
  onClick,
}: {
  Icon: typeof ArrowDown;
  label: string;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={onClick}
      className="bg-card gap-1.5 rounded-full px-3 shadow-sm"
    >
      <Icon aria-hidden="true" strokeWidth={2.5} />
      {label}
    </Button>
  );
}

/** A chore: a large emoji tile on top and, below, a band in the member's tint with the name and
 * the completion circle; a completed chore shows the emoji struck through (pattern contract M-3).
 * Children who cannot read find their chores by the emoji, so its size is never reduced. */
function ChoreCard({
  chore,
  memberId,
  pending,
  layout,
  onToggle,
}: {
  chore: BoardChore;
  memberId: string;
  pending: boolean;
  layout: "fit" | "scroll";
  onToggle: () => void;
}) {
  return (
    <StatusToggle
      data-testid={
        layout === "fit" ? `today-chore-toggle-${memberId}-${chore.id}` : `chore-toggle-${chore.id}`
      }
      pressed={chore.completed}
      label={
        <span className="flex w-full flex-1 flex-col self-stretch">
          <span
            className={cn(
              "flex flex-1 items-center justify-center px-4 py-3",
              chore.completed
                ? "[background:color-mix(in_oklch,var(--member-color)_30%,var(--member-mix-ground))]"
                : "[background:color-mix(in_oklch,var(--member-color)_14%,var(--member-mix-ground))]"
            )}
          >
            <span
              aria-hidden="true"
              data-testid={`today-chore-icon-${memberId}-${chore.id}`}
              data-emoji={chore.icon ?? "📋"}
              className={cn(
                "relative flex size-12 items-center justify-center text-5xl leading-none",
                chore.completed && "line-through opacity-55"
              )}
            >
              <NotoEmoji emoji={chore.icon ?? "📋"} size={48} className="block size-12" />
              {chore.completed && (
                <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-foreground" />
              )}
            </span>
          </span>
          <span
            className={cn(
              "flex min-h-12 items-center gap-3 px-4 py-2",
              chore.completed
                ? "[background:color-mix(in_oklch,var(--member-color)_50%,var(--member-mix-ground))]"
                : "[background:color-mix(in_oklch,var(--member-color)_26%,var(--member-mix-ground))]"
            )}
          >
            <span
              data-testid={`today-chore-name-${memberId}-${chore.id}`}
              className={cn(
                "flex-1 text-left text-lg leading-tight font-semibold",
                chore.completed && "text-muted-foreground line-through"
              )}
            >
              {chore.name}
            </span>
            <span
              aria-hidden="true"
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full border-2",
                chore.completed
                  ? "text-primary-foreground [background:color-mix(in_oklch,var(--member-color)_58%,var(--member-mix-ground))] [border-color:color-mix(in_oklch,var(--member-color)_66%,var(--member-mix-ground))]"
                  : "[background:color-mix(in_oklch,var(--member-color)_10%,var(--member-mix-ground))] [border-color:color-mix(in_oklch,var(--member-color)_34%,var(--member-mix-ground))]"
              )}
            >
              {pending ? (
                <Loader2 className="size-4 animate-spin text-muted-foreground" />
              ) : (
                chore.completed && <Check className="size-4" strokeWidth={3} />
              )}
            </span>
          </span>
        </span>
      }
      accessibleName={chore.name}
      busy={pending}
      onPress={onToggle}
      wrap
      className={cn(
        "min-h-[120px] w-full items-stretch overflow-hidden rounded-2xl border p-0",
        chore.completed
          ? "[border-color:color-mix(in_oklch,var(--member-color)_48%,var(--member-mix-ground))]"
          : "[border-color:color-mix(in_oklch,var(--member-color)_26%,var(--member-mix-ground))]"
      )}
    />
  );
}
