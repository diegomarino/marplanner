import { Button } from "./ui/button";

import { cn } from "@/lib/utils";

/** L2 composed component: the one save of a page (pattern contract S-1, S-2).
 * Admission test: *State*: it appears only while something changed, says how many changes it
 * will write, offers to discard them, and keeps both buttons out of reach while a save runs. The
 * caller owns the strings, the count and the two actions.
 */
export interface SaveBarProps {
  /** How many separate values differ from the stored ones; the bar is hidden at 0. */
  changes: number;
  saving: boolean;
  /** False while a changed value cannot be written; the Save button stays, outlined. */
  canSave?: boolean;
  onSave: () => void;
  onDiscard: () => void;
  /** "Save 1 change", "Save 3 changes", "Saving…". */
  saveLabel: string;
  discardLabel: string;
  saveTestId?: string;
  className?: string;
}

export function SaveBar({
  changes,
  saving,
  canSave = true,
  onSave,
  onDiscard,
  saveLabel,
  discardLabel,
  saveTestId,
  className,
}: SaveBarProps) {
  if (changes === 0 && !saving) return null;
  return (
    <div
      role="group"
      aria-label={saveLabel}
      data-slot="save-bar"
      className={cn(
        "bg-card sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-2xl border p-3 shadow-modal",
        className
      )}
    >
      <Button type="button" data-testid={saveTestId} disabled={saving || !canSave} onClick={onSave}>
        {saveLabel}
      </Button>
      <Button type="button" variant="outline" disabled={saving} onClick={onDiscard}>
        {discardLabel}
      </Button>
    </div>
  );
}
