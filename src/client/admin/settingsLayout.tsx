import { useId, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Settings as grouped lists: a small group heading over one card whose rows put the label on
 * the left and the control on the right, separated by dividers (one card level, pattern
 * contract T-4). */
export function SettingsGroup({
  title,
  children,
  className,
  "data-testid": testId,
}: {
  title: string;
  children: ReactNode;
  className?: string;
  "data-testid"?: string;
}) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={cn("flex min-w-0 flex-col gap-2", className)}
      data-testid={testId}
    >
      <h2 id={headingId} className="text-muted-foreground px-1 text-sm font-semibold">
        {title}
      </h2>
      <div className="bg-card divide-y overflow-hidden rounded-2xl border">{children}</div>
    </section>
  );
}

/** One setting: its label (and a short note under it) on the left, its control on the right. */
export function SettingRow({
  label,
  labelFor,
  note,
  children,
}: {
  label: string;
  /** The control's id, when the label can name it directly. */
  labelFor?: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
      <div className="flex min-w-0 flex-col">
        {labelFor ? (
          <label htmlFor={labelFor} className="text-control font-semibold">
            {label}
          </label>
        ) : (
          <span className="text-control font-semibold">{label}</span>
        )}
        {note && <span className="text-muted-foreground text-sm">{note}</span>}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">{children}</div>
    </div>
  );
}
