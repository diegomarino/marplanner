/** What the top bar's printer slot shows (pattern contract N-2). It stays empty while printing
 * works or is not needed, and asks for attention only when something will not print:
 *
 * - `"hidden"`: the plugin is off, a printer is paired and idle, or no printer is paired and
 *   nothing is set to print by itself;
 * - `"busy"`: a neutral note while the printer is printing or being paired;
 * - `"needed"` (amber): the briefing prints by itself after the morning chores, or the last job
 *   failed, and no printer is ready;
 * - `"waiting"` (red): something is already queued and no printer is connected. */
export type PrinterStatus = "hidden" | "busy" | "needed" | "waiting";

/** Dispatched on `window` when the daily briefing's auto-print setting is saved on this screen,
 * so the printer slot reads it again without waiting for a visibility change. */
export const AUTO_PRINT_CHANGED_EVENT = "marplanner:auto-print-changed";

export interface PrinterStatusFacts {
  /** The printing plugin is active on this screen. */
  active: boolean;
  displayState: "unpaired" | "pairing" | "paired" | "printing" | "disconnected" | "error";
  /** The daily briefing prints by itself once the morning chores are done. */
  autoPrint: boolean;
  /** Queued work was found while no printer was connected, and none has connected since. */
  workWaiting: boolean;
}

export function printerStatus({
  active,
  displayState,
  autoPrint,
  workWaiting,
}: PrinterStatusFacts): PrinterStatus {
  if (!active || displayState === "paired") return "hidden";
  if (displayState === "printing" || displayState === "pairing") return "busy";
  if (workWaiting) return "waiting";
  if (autoPrint || displayState === "error") return "needed";
  return "hidden";
}
