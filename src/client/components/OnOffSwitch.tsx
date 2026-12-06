import type { ReactNode } from "react";

import { Switch } from "@/components/ui/switch";
import { useT } from "@/i18n";
import { cn } from "@/lib/utils";

/** Turns one item on or off: a feed, a rule, a plan, an announcement, a plugin, a member's
 * briefing (pattern contract K-2). The switch carries the state (`role="switch"`,
 * `aria-checked`) and a state-invariant accessible name — usually the item's own name — while
 * the word beside it ("On"/"Off", or a caller's richer state such as "Activating…") keeps the
 * state readable without colour. The change applies at once; there is no Save. */
export interface OnOffSwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Localized, state-invariant name of the item being switched. */
  accessibleName: string;
  /** Visible state text; defaults to the localized "On"/"Off". */
  stateLabel?: ReactNode;
  /** A previous change is still saving: the switch is disabled and `aria-busy`. */
  busy?: boolean;
  disabled?: boolean;
  "aria-describedby"?: string;
  className?: string;
  "data-testid"?: string;
}

export function OnOffSwitch({
  checked,
  onCheckedChange,
  accessibleName,
  stateLabel,
  busy = false,
  disabled = false,
  className,
  "aria-describedby": describedBy,
  "data-testid": testId,
}: OnOffSwitchProps) {
  const t = useT();
  return (
    <label className={cn("inline-flex shrink-0 cursor-pointer items-center gap-2", className)}>
      <Switch
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={busy || disabled}
        aria-busy={busy || undefined}
        aria-label={accessibleName}
        aria-describedby={describedBy}
        data-testid={testId}
      />
      <span
        aria-hidden="true"
        className={cn("text-control font-semibold", !checked && "text-muted-foreground")}
      >
        {stateLabel ?? (checked ? t("switch.on") : t("switch.off"))}
      </span>
    </label>
  );
}
