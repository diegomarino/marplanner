import { appPathname } from "@/lib/base-path";
import { useState, useRef, useEffect, useCallback } from "react";
import { isAdminPinBypassEnabled, useAdminUnlock } from "@/lib/adminUnlock";
import { authFetch } from "@/lib/credential";
import { readPublicDefaultCredentials } from "@/lib/default-credentials";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ErrorNotice } from "@/components/ErrorNotice";
import { AdminRoutes } from "./AdminRoutes";
import { Check, Delete, Loader2 } from "lucide-react";

import { LanguageProvider, useT } from "@/i18n";
import { interpolate } from "@/i18n/interpolate";
import { cn } from "@/lib/utils";
import { navigateHousehold } from "@/shell/routes";

/* ------------------------------------------------------------------ */
/* Shapes (contracts/openapi.yaml — VerifyPinRequest / VerifyPinResult */
/* ------------------------------------------------------------------ */

interface VerifyPinRequest {
  pin: string;
}

interface VerifyPinResult {
  match: boolean;
}

/** Auto re-lock: unlock is ephemeral client state (`adminUnlock`). Complementary triggers:
 * 1. **Leave admin** — `AdminUnlockRouteReset` in `Shell.tsx` clears unlock when the route is
 *    no longer `kind: "admin"` (navigate to family surfaces).
 * 2. **Inactivity** (below) — parent finishes admin and walks away without Lock; timer is scoped
 *    to the admin panel element (capture-phase pointer/key/click), not `window`, so family-surface
 *    activity does not keep admin unlocked while the panel is open.
 * 3. **Explicit Lock** — `admin-lock-button` in `AdminContent` for immediate hand-back.
 * 4. **Refresh / close** — in-memory state is gone.
 * Five minutes is a recorded product judgement: short enough that an unattended kiosk does not
 * stay open all day, long enough that a parent re-reading a long list is not locked mid-task.
 */
const ADMIN_IDLE_LOCK_MS = 5 * 60 * 1000;

/* ------------------------------------------------------------------ */
/* AdminGate — touch-first PIN gate (FR-017/018) */
/* */
/* ADR-061 (amended): the PIN gate speaks the household language */
/* that the shell's settings context already holds, and English */
/* where there is no context yet; it never sends a request of its */
/* own before unlock. The post-unlock admin content keeps its own */
/* LanguageProvider. Guarded by */
/* tests/client/admin-gate-no-boot-probe.test.tsx. */
/* ------------------------------------------------------------------ */

export function AdminGate() {
  const { unlocked, setUnlocked } = useAdminUnlock();
  const bypassPin = isAdminPinBypassEnabled();
  const adminUnlocked = unlocked || bypassPin;

  const [pin, setPin] = useState("");
  const [defaultPin] = useState(() => readPublicDefaultCredentials().adminPin);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<"mismatch" | "failed" | null>(null);

  /* -- auto re-lock ----------------------------------------------- */

  const adminPanelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!adminUnlocked || bypassPin) return;
    // Attach idle listeners to the admin subtree, not `window`. `Shell.tsx` renders this gate and
    // the family surface as siblings, so window-scoped listeners let activity on the family
    // surface keep the admin panel unlocked. Only activity inside the panel resets the timer.
    const panel = adminPanelRef.current;
    if (!panel) return;

    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    const resetIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => setUnlocked(false), ADMIN_IDLE_LOCK_MS);
    };

    resetIdleTimer();
    // CAPTURE phase, deliberately. On the bubble phase a single descendant calling
    // `stopPropagation` on keydown would make real user activity invisible to this timer and
    // lock a parent out mid-task — a silent failure with no way to diagnose it from the outside.
    // Nothing in the app or in Radix does that today; capture costs nothing and removes the class.
    //
    // `click` is in the set for the same reason the Options-menu Admin control accepts synthetic
    // activation: switch, voice-control and screen-reader users operate via clicks that
    // carry NO pointerdown and NO keydown. Without it, an AT user actively working in the panel is
    // locked out mid-task at the original deadline. For pointer users the click follows a
    // pointerdown, so the extra reset is idempotent.
    const opts = { capture: true } as const;
    panel.addEventListener("pointerdown", resetIdleTimer, opts);
    panel.addEventListener("keydown", resetIdleTimer, opts);
    panel.addEventListener("click", resetIdleTimer, opts);

    return () => {
      if (idleTimer) clearTimeout(idleTimer);
      panel.removeEventListener("pointerdown", resetIdleTimer, opts);
      panel.removeEventListener("keydown", resetIdleTimer, opts);
      panel.removeEventListener("click", resetIdleTimer, opts);
    };
  }, [adminUnlocked, bypassPin, setUnlocked]);

  /* -- pin submit ----------------------------------------------- */
  /*
   * The PIN is 4–6 digits and its length is not shown, so every length from 4 is tried as it is
   * reached. Attempts at 4 and 5 digits are silent probes: a rejection shows nothing and keeps
   * the digits so the parent keeps typing. A rejection at 6 digits, or of a manual submit (the
   * Unlock button or Enter), is the visible outcome: error plus cleared digits. Requests are
   * strictly sequential; a newer entry waits for the one in flight and only the latest waits.
   * `verify-pin` has no attempt counter (ADR-013: the PIN is advisory and the device key is the
   * authority), so probes cannot lock a household out.
   */

  const pinRef = useRef("");
  const inFlightRef = useRef<{ pin: string; visible: boolean } | null>(null);
  const queuedRef = useRef<{ pin: string; visible: boolean } | null>(null);
  // Bumped on cancel and unmount so a late answer for an abandoned entry is ignored.
  const generationRef = useRef(0);

  useEffect(
    () => () => {
      generationRef.current += 1;
    },
    []
  );

  const updatePin = useCallback((next: string) => {
    pinRef.current = next;
    setPin(next);
  }, []);

  // Handlers read `submitting` from this ref, not from render state. The window keydown listener
  // is re-attached by a passive effect after each commit, so between a commit and that effect it
  // still holds the previous render's handlers: a digit typed right after a rejected attempt
  // would see the stale `submitting === true` and be dropped.
  const submittingRef = useRef(false);
  const updateSubmitting = useCallback((next: boolean) => {
    submittingRef.current = next;
    setSubmitting(next);
  }, []);

  const runVerification = useCallback(() => {
    const attempt = queuedRef.current;
    if (!attempt || inFlightRef.current) return;
    queuedRef.current = null;
    inFlightRef.current = attempt;
    const generation = generationRef.current;

    const settle = (outcome: "match" | "mismatch" | "failed") => {
      if (generation !== generationRef.current) return;
      // Read `visible` at settle time: a manual submit may have promoted this probe meanwhile.
      const visible = inFlightRef.current?.visible ?? false;
      inFlightRef.current = null;
      if (outcome === "match") {
        queuedRef.current = null;
        updateSubmitting(false);
        updatePin("");
        setUnlocked(true);
        return;
      }
      if (visible) {
        queuedRef.current = null;
        updateSubmitting(false);
        updatePin("");
        setError(outcome === "mismatch" ? "mismatch" : "failed");
        return;
      }
      runVerification();
    };

    authFetch("/api/auth/verify-pin", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pin: attempt.pin } satisfies VerifyPinRequest),
    })
      .then((res) => {
        if (!res.ok) throw new Error(`verify-pin: ${res.status}`);
        return res.json() as Promise<VerifyPinResult>;
      })
      .then(
        (data) => settle(data.match ? "match" : "mismatch"),
        () => settle("failed")
      );
  }, [setUnlocked, updatePin, updateSubmitting]);

  const requestVerification = useCallback(
    (candidate: string, visible: boolean) => {
      if (visible) {
        updateSubmitting(true);
        setError(null);
      }
      const inFlight = inFlightRef.current;
      if (inFlight && inFlight.pin === candidate) {
        // The same digits are already on the wire: wait for that answer instead of resending.
        inFlight.visible ||= visible;
        queuedRef.current = null;
        return;
      }
      queuedRef.current = { pin: candidate, visible };
      runVerification();
    },
    [runVerification, updateSubmitting]
  );

  const handleSubmit = useCallback(() => {
    const current = pinRef.current;
    if (current.length < 4 || current.length > 6 || submittingRef.current) return;
    requestVerification(current, true);
  }, [requestVerification]);

  const addDigit = useCallback(
    (digit: string) => {
      const current = pinRef.current;
      if (submittingRef.current || current.length >= 6) return;
      const next = `${current}${digit}`;
      updatePin(next);
      setError(null);
      if (next.length >= 4) requestVerification(next, next.length === 6);
    },
    [updatePin, requestVerification]
  );

  const deleteDigit = useCallback(() => {
    if (submittingRef.current) return;
    // A probe already sent still settles; one not yet sent is for digits that no longer exist.
    queuedRef.current = null;
    updatePin(pinRef.current.slice(0, -1));
    setError(null);
  }, [updatePin]);

  /* -- hardware keyboard while the PIN gate is showing ------------ */

  useEffect(() => {
    if (adminUnlocked) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest?.("input, textarea, select, [contenteditable='true']")) return;

      if (event.key >= "0" && event.key <= "9") {
        event.preventDefault();
        addDigit(event.key);
        return;
      }
      if (event.key === "Backspace") {
        if (target?.closest?.("button")) return;
        event.preventDefault();
        deleteDigit();
        return;
      }
      if (event.key === "Enter") {
        // Focused keypad/unlock buttons activate via the control itself. Submitting here too
        // double-fires and can unlock mid tab-then-Enter digit entry (e2e keyboard flows).
        if (target?.closest?.("button, a, [role='button']")) return;
        event.preventDefault();
        handleSubmit();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [adminUnlocked, addDigit, deleteDigit, handleSubmit]);

  /* -- unlocked: localized admin content (LanguageProvider mounts */
  /* HERE, post-unlock, so /api/settings fires only after unlock) */

  if (adminUnlocked) {
    return (
      <LanguageProvider>
        {/* `contents` creates no box, so layout is untouched; the element exists solely as the
 idle-timer's event scope (see the effect above). */}
        <div ref={adminPanelRef} className="contents" data-testid="admin-panel-scope">
          <AdminContent onLock={() => setUnlocked(false)} />
        </div>
      </LanguageProvider>
    );
  }

  /* -- locked: PIN gate, in the household language from the shell's settings context ----- */

  const cancelPin = () => {
    generationRef.current += 1;
    inFlightRef.current = null;
    queuedRef.current = null;
    updateSubmitting(false);
    updatePin("");
    setError(null);
    const returnPath = window.history.state?.marplannerAdminReturnPath;
    if (typeof returnPath === "string" && !returnPath.startsWith("/admin")) {
      window.history.back();
      return;
    }
    navigateHousehold("/");
  };

  return (
    <PinGate
      pin={pin}
      error={error}
      submitting={submitting}
      defaultPin={defaultPin}
      onDigit={addDigit}
      onDelete={deleteDigit}
      onSubmit={handleSubmit}
      onCancel={cancelPin}
    />
  );
}

/** Icons on the keypad are 30px and drawn at a 2.75 stroke, so they weigh the same as the 26px
 * semibold digits. */
const ICON_STROKE = 2.75;

/** The PIN gate: title, how many digits, the dots typed so far (red after a wrong PIN), a full
 * keypad (1–9, delete, 0, enter) and Cancel. It speaks the household language the shell already
 * loaded, and English where there is none yet, without a request of its own (ADR-061). */
function PinGate({
  pin,
  error,
  submitting,
  defaultPin,
  onDigit,
  onDelete,
  onSubmit,
  onCancel,
}: {
  pin: string;
  error: "mismatch" | "failed" | null;
  submitting: boolean;
  defaultPin: string | undefined;
  onDigit: (digit: string) => void;
  onDelete: () => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  const full = pin.length >= 6;
  const digitButton = (digit: string) => (
    <Button
      key={digit}
      type="button"
      variant="secondary"
      // eslint-disable-next-line ui-policy/sizing -- the PIN keypad deliberately exceeds both density minima (76px keys, 26px digits): it is typed at arm's length on the kiosk.
      className="h-[76px] w-[76px] rounded-full text-[26px] font-semibold [&_svg:not([class*='size-'])]:size-[30px]"
      aria-label={interpolate(t("admin.pin.digit"), { digit })}
      data-testid={`admin-pin-digit-${digit}`}
      disabled={submitting || full}
      onClick={() => onDigit(digit)}
    >
      {digit}
    </Button>
  );
  return (
    <div className="flex min-h-[80vh] items-center justify-center p-4">
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="space-y-2 text-center">
          <CardTitle>{t("admin.pin.title")}</CardTitle>
          <CardDescription>{t("admin.pin.description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex h-8 items-center justify-center">
            <output
              aria-label={t("admin.pin.entered")}
              data-testid="admin-pin-display"
              data-length={pin.length}
              className="flex items-center gap-3"
            >
              <span className="sr-only">
                {interpolate(t("admin.pin.count"), { count: String(pin.length) })}
              </span>
              {Array.from({ length: error ? 6 : pin.length }, (_, index) => (
                <span
                  key={index}
                  aria-hidden="true"
                  className={cn("size-4 rounded-full", error ? "bg-destructive" : "bg-foreground")}
                />
              ))}
            </output>
          </div>
          {defaultPin && (
            <p
              role="note"
              className="rounded-md border border-destructive px-3 py-2 text-sm"
              data-testid="admin-pin-default-notice"
            >
              {interpolate(t("admin.pin.defaultNotice"), { pin: defaultPin })}
            </p>
          )}
          <ErrorNotice
            id="admin-pin-error"
            className="text-center font-semibold"
            message={
              error === "mismatch"
                ? t("admin.pin.mismatch")
                : error === "failed"
                  ? t("admin.pin.failed")
                  : null
            }
          />
          <div className="mx-auto grid w-fit grid-cols-3 gap-3.5" data-testid="admin-pin-keypad">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map(digitButton)}
            <Button
              type="button"
              variant="outline"
              // eslint-disable-next-line ui-policy/sizing -- the PIN keypad deliberately exceeds both density minima (76px keys, 26px digits): it is typed at arm's length on the kiosk.
              className="h-[76px] w-[76px] rounded-full text-[26px] font-semibold [&_svg:not([class*='size-'])]:size-[30px]"
              aria-label={t("admin.pin.delete")}
              data-testid="admin-pin-backspace"
              disabled={submitting || pin.length === 0}
              onClick={onDelete}
            >
              <Delete aria-hidden="true" strokeWidth={ICON_STROKE} />
            </Button>
            {digitButton("0")}
            <Button
              type="button"
              // eslint-disable-next-line ui-policy/sizing -- the PIN keypad deliberately exceeds both density minima (76px keys, 26px digits): it is typed at arm's length on the kiosk.
              className="h-[76px] w-[76px] rounded-full text-[26px] font-semibold [&_svg:not([class*='size-'])]:size-[30px]"
              aria-label={t("admin.pin.unlock")}
              data-testid="admin-pin-unlock"
              disabled={submitting || pin.length < 4 || pin.length > 6}
              onClick={onSubmit}
            >
              {submitting ? (
                <Loader2 aria-hidden="true" strokeWidth={ICON_STROKE} className="animate-spin" />
              ) : (
                <Check aria-hidden="true" strokeWidth={ICON_STROKE} />
              )}
            </Button>
          </div>
        </CardContent>
        <CardFooter className="flex-col gap-3">
          <Button
            type="button"
            variant="ghost"
            className="w-full"
            data-testid="admin-pin-cancel"
            onClick={onCancel}
          >
            {t("admin.pin.cancel")}
          </Button>
          <p className="text-muted-foreground hidden text-center text-sm [@media(pointer:fine)]:block">
            {t("admin.pin.keyboardHint")}
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* AdminContent — the post-unlock, localized admin surface. Lives */
/* under LanguageProvider so the parent-facing admin NAV routes */
/* through t. The settings probe fires here, */
/* post-unlock, per ADR-061. */
/* ------------------------------------------------------------------ */

function AdminContent({ onLock }: { onLock: () => void }) {
  const adminPathname = () =>
    appPathname() === "/admin" || appPathname().startsWith("/admin/") ? appPathname() : "/admin";
  const [pathname, setPathname] = useState(adminPathname);

  useEffect(() => {
    const handlePopState = () => setPathname(adminPathname());
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  return <AdminRoutes pathname={pathname} onLock={onLock} />;
}
