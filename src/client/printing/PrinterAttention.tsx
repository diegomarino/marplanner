import { useEffect, useState } from "react";
import { Printer } from "lucide-react";

import { appUrl } from "@/lib/base-path";
import { whenCelebrationsSettled } from "@/chores/CompletionCelebration";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useT } from "@/i18n";
import { interpolate } from "@/i18n/interpolate";
import { authFetch } from "@/lib/credential";
import { cn } from "@/lib/utils";
import { usePrinterSession } from "./PrinterSession";
import { AUTO_PRINT_CHANGED_EVENT, printerStatus } from "./printerStatus";
import { loadRememberedPrinter } from "./rememberedPrinter";

/** Whether the daily briefing prints by itself after the morning chores. Read again when it is
 * saved on this screen and whenever the screen's visibility changes (a change from another
 * device), without a reload; an unreachable or disabled briefing reads as off. */
function useAutoPrint(enabled: boolean): boolean {
  const [autoPrint, setAutoPrint] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const read = () => {
      void authFetch("/api/daily-briefing/settings", { credentials: "include" })
        .then(async (res) => {
          if (!res.ok) throw new Error(`daily-briefing settings: ${res.status}`);
          const body = (await res.json()) as { autoPrintTrigger?: unknown };
          setAutoPrint(body.autoPrintTrigger === "morning_complete");
        })
        .catch(() => setAutoPrint(false));
    };
    read();
    document.addEventListener("visibilitychange", read);
    window.addEventListener(AUTO_PRINT_CHANGED_EVENT, read);
    return () => {
      document.removeEventListener("visibilitychange", read);
      window.removeEventListener(AUTO_PRINT_CHANGED_EVENT, read);
    };
  }, [enabled]);
  return autoPrint;
}

/** The top bar's printer slot (pattern contract N-2, rules in `printerStatus`): empty while
 * printing works or is not needed, a neutral note while printing or pairing, amber when the
 * briefing would print by itself and no printer is ready, red when something is already waiting
 * to print. A pair started from the
 * dialog closes it once the session reports paired; a failed pair keeps it open.
 * It also opens by itself when the session finds queued work and no printer to drain it (an
 * auto-printed briefing), after any chore celebration on screen has finished, and then leads
 * with a prominent pair button a child can recognise. The copy says whether this screen had a
 * printer before (the session's last pairing, else the one remembered for reconnects). */
export function PrinterAttention(): React.JSX.Element | null {
  const t = useT();
  const session = usePrinterSession();
  const [open, setOpen] = useState(false);
  const [pairRequested, setPairRequested] = useState(false);
  const [waitingWork, setWaitingWork] = useState(false);
  // Queued work found with no printer connected; it stays until a printer connects.
  const [workWaiting, setWorkWaiting] = useState(false);
  const displayState = session?.displayState;
  const autoPrint = useAutoPrint(session?.active ?? false);
  const promptId = session?.pairingPromptId ?? 0;
  const canPair = session?.canPair ?? false;

  // The request stays set until the dialog closes: a failed or cancelled pair leaves it open,
  // and the next healthy state closes it. Clearing it on failure from an effect would race a
  // quick retry (the stale effect can run after the next click and erase that request).
  useEffect(() => {
    if (pairRequested && (displayState === "paired" || displayState === "printing")) {
      setPairRequested(false);
      setOpen(false);
    }
  }, [pairRequested, displayState]);

  // An automatic prompt has nothing left to ask once the session is healthy again, including
  // after a gesture-free reconnect that finished while it was open.
  useEffect(() => {
    if (displayState === "paired" || displayState === "printing") setWorkWaiting(false);
    if (waitingWork && (displayState === "paired" || displayState === "printing")) {
      setWaitingWork(false);
      setOpen(false);
    }
  }, [waitingWork, displayState]);

  // The slot turns red as soon as the work is found, even while a celebration delays the prompt.
  useEffect(() => {
    if (promptId > 0) setWorkWaiting(true);
  }, [promptId]);

  // Each new prompt request opens the dialog, but never on top of a celebration: the confetti
  // finishes (timer or tap) first, then the pairing prompt appears.
  useEffect(() => {
    if (promptId === 0 || !canPair) return;
    return whenCelebrationsSettled(() => {
      setWaitingWork(true);
      setOpen(true);
    });
  }, [promptId, canPair]);

  if (!session?.active) return null;
  const healthy = displayState === "paired" || displayState === "printing";
  const status = printerStatus({
    active: session.active,
    displayState: session.displayState,
    autoPrint,
    workWaiting,
  });
  const known = session.pairedDevice ?? loadRememberedPrinter();
  const withName = (
    key: "printing.attention.knownPrinter" | "printing.attention.connectedPrinter"
  ) => interpolate(t(key), { name: known?.name ?? "" });
  const printerLine = healthy
    ? known?.name
      ? withName("printing.attention.connectedPrinter")
      : t(session.stateLabelKey)
    : displayState === "pairing"
      ? t(session.stateLabelKey)
      : known
        ? known.name
          ? withName("printing.attention.knownPrinter")
          : t("printing.attention.knownPrinterUnnamed")
        : t("printing.attention.noPrinter");

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setPairRequested(false);
          setWaitingWork(false);
        }
      }}
    >
      {status !== "hidden" && (
        <DialogTrigger asChild>
          <Button
            type="button"
            variant={status === "waiting" ? "destructive" : status === "busy" ? "ghost" : "default"}
            data-testid="printer-attention-pill"
            data-status={status}
            className={cn(
              status === "busy" && "text-muted-foreground",
              status === "needed" &&
                "bg-warning/25 text-warning-foreground hover:bg-warning/40 border-warning border"
            )}
          >
            {status !== "busy" && <Printer aria-hidden="true" />}
            {status === "busy"
              ? t(session.stateLabelKey)
              : t(
                  status === "waiting"
                    ? "printing.attention.waitingPill"
                    : "printing.attention.neededPill"
                )}
          </Button>
        </DialogTrigger>
      )}
      <DialogContent
        data-testid="printer-attention-dialog"
        data-reason={waitingWork ? "waiting-work" : "manual"}
        closeLabel={t("printing.attention.dismiss")}
      >
        <DialogHeader>
          <DialogTitle>
            {t(waitingWork ? "printing.attention.waitingTitle" : "printing.attention.title")}
          </DialogTitle>
          <DialogDescription data-testid="printer-attention-state" data-state={displayState}>
            {printerLine}
            {waitingWork && !healthy && ` ${t("printing.attention.waitingDescription")}`}
          </DialogDescription>
        </DialogHeader>
        {session.canPair && (
          <Button
            type="button"
            data-testid="printer-attention-pair"
            className="min-h-16 w-full rounded-xl shadow-md ring-4 ring-primary/25"
            onClick={() => {
              setPairRequested(true);
              session.pair();
            }}
          >
            <Printer aria-hidden="true" className="size-6" />
            <span className="text-xl font-semibold">
              {t(known ? "printing.attention.reconnectButton" : "printing.executor.pairButton")}
            </span>
          </Button>
        )}
        <DialogFooter>
          <Button variant="link" size="sm" asChild>
            <a href={appUrl("/admin/printing")}>{t("printing.attention.admin")}</a>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
