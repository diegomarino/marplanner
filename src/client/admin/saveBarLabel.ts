import { interpolate } from "@/i18n/interpolate";
import type { MessageKey } from "@/i18n/messages";

/** "Save 1 change", "Save 3 changes", or "Saving…" while the save runs (pattern contract S-2). */
export function saveBarLabel(
  t: (key: MessageKey) => string,
  changes: number,
  saving: boolean
): string {
  if (saving) return t("admin.save.saving");
  return changes === 1
    ? t("admin.save.changesOne")
    : interpolate(t("admin.save.changes"), { count: String(changes) });
}
