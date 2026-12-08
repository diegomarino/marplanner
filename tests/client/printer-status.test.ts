import { describe, expect, it } from "vitest";

import { printerStatus, type PrinterStatusFacts } from "@/printing/printerStatus";

const base: PrinterStatusFacts = {
  active: true,
  displayState: "unpaired",
  autoPrint: false,
  workWaiting: false,
};

describe("printerStatus", () => {
  it.each([
    ["the printing plugin is off", { active: false, autoPrint: true, workWaiting: true }, "hidden"],
    ["a printer is paired and idle", { displayState: "paired", autoPrint: true }, "hidden"],
    ["no printer and nothing prints by itself", {}, "hidden"],
    ["the printer is printing", { displayState: "printing" }, "busy"],
    ["a pairing is under way", { displayState: "pairing", autoPrint: true }, "busy"],
    ["the briefing prints by itself and no printer is paired", { autoPrint: true }, "needed"],
    [
      "the printer dropped while auto-print is on",
      { displayState: "disconnected", autoPrint: true },
      "needed",
    ],
    ["the last job failed", { displayState: "error" }, "needed"],
    ["work is waiting and no printer is connected", { workWaiting: true }, "waiting"],
    ["work is waiting even with auto-print on", { workWaiting: true, autoPrint: true }, "waiting"],
  ] as const)("when %s: %s", (_case, facts, expected) => {
    expect(printerStatus({ ...base, ...facts })).toBe(expected);
  });
});
