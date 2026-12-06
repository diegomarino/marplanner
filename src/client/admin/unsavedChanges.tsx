import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n";
import { interpolate } from "@/i18n/interpolate";
import { clearAdminDraft, readAdminDraft, writeAdminDraft } from "@/lib/adminDrafts";
import { setLeaveGuard } from "@/lib/leaveGuard";

/** Unsaved changes on the open admin page (pattern contract S-3).
 *
 * The page reports how many changes it holds. While there are any, leaving it in the app (the
 * sidebar, the breadcrumb, the home button, Lock admin) asks once, and closing or reloading the
 * tab gets the browser's own prompt. Confirming discards the changes. When the page goes away
 * without being asked (admin locking itself after inactivity, the browser's back button, the tab
 * closing anyway) its changes are kept as a draft that the page offers when it opens again.
 */

interface PendingPage {
  changes: number;
  /** Throws the changes away because the person chose to leave. */
  discard: () => void;
  /** Keeps the changes as a draft, when the page goes away without asking. */
  keepDraft: () => void;
}

interface UnsavedChangesContextValue {
  report: (page: PendingPage | null) => void;
}

const UnsavedChangesContext = createContext<UnsavedChangesContextValue | null>(null);

export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const page = useRef<PendingPage | null>(null);
  const [changes, setChanges] = useState(0);
  const [leave, setLeave] = useState<(() => void) | null>(null);

  const report = useCallback((next: PendingPage | null) => {
    page.current = next;
    setChanges(next?.changes ?? 0);
  }, []);

  useEffect(() => {
    if (changes === 0) return;
    setLeaveGuard((proceed) => setLeave(() => proceed));
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Older browsers show their prompt only when a return value is set.
      event.returnValue = "";
    };
    const pageHide = () => page.current?.keepDraft();
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("pagehide", pageHide);
    return () => {
      setLeaveGuard(null);
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("pagehide", pageHide);
    };
  }, [changes]);

  // Stable, so a page's effects that depend on it run on mount and unmount only.
  const value = useMemo(() => ({ report }), [report]);

  const description = interpolate(
    t(changes === 1 ? "admin.unsaved.leaveDescriptionOne" : "admin.unsaved.leaveDescription"),
    { count: String(changes) }
  );

  return (
    <UnsavedChangesContext.Provider value={value}>
      {children}
      <ConfirmDialog
        open={leave !== null}
        onOpenChange={(open) => {
          if (!open) setLeave(null);
        }}
        title={t("admin.unsaved.leaveTitle")}
        description={description}
        confirmLabel={t("admin.unsaved.leaveConfirm")}
        cancelLabel={t("admin.unsaved.leaveCancel")}
        onConfirm={() => {
          const proceed = leave;
          page.current?.discard();
          report(null);
          setLeave(null);
          proceed?.();
        }}
        confirmTestId="admin-unsaved-leave"
        cancelTestId="admin-unsaved-stay"
      />
    </UnsavedChangesContext.Provider>
  );
}

/** Reports a page's unsaved changes and keeps them as a draft under `draftKey` when the page
 * goes away without asking. Returns the draft found when the page opened, if any. */
export function useUnsavedChanges<T>({
  changes,
  discard,
  draftKey,
  draftValue,
}: {
  changes: number;
  discard: () => void;
  draftKey: string;
  draftValue: T;
}): { draft: T | null; clearDraft: () => void } {
  const context = useContext(UnsavedChangesContext);
  // Read once and taken out of storage: it is offered on this visit only, and going away with
  // changes again keeps a new one.
  const [draft, setDraft] = useState<T | null>(() => {
    const kept = readAdminDraft(draftKey) as T | null;
    clearAdminDraft(draftKey);
    return kept;
  });
  const latest = useRef({ changes, discard, draftValue });
  latest.current = { changes, discard, draftValue };
  // Set when the person chose to leave, so going away afterwards keeps no draft.
  const discarded = useRef(false);

  const keepDraft = useCallback(() => {
    if (!discarded.current && latest.current.changes > 0) {
      writeAdminDraft(draftKey, latest.current.draftValue);
    }
  }, [draftKey]);

  useEffect(() => {
    if (changes > 0) discarded.current = false;
    context?.report(
      changes > 0
        ? {
            changes,
            discard: () => {
              discarded.current = true;
              latest.current.discard();
            },
            keepDraft,
          }
        : null
    );
  }, [changes, context, keepDraft]);

  useEffect(
    () => () => {
      keepDraft();
      context?.report(null);
    },
    [context, keepDraft]
  );

  const clearDraft = useCallback(() => setDraft(null), []);

  return { draft, clearDraft };
}

/** Offers the changes kept when admin last locked on this page. */
export function DraftNotice({
  onRestore,
  onDiscard,
}: {
  onRestore: () => void;
  onDiscard: () => void;
}) {
  const t = useT();
  return (
    <div
      role="status"
      data-testid="admin-draft-notice"
      className="border-warning bg-warning/10 flex flex-wrap items-center gap-3 rounded-2xl border p-3"
    >
      <p className="text-control min-w-0 flex-1">{t("admin.unsaved.draftNotice")}</p>
      <Button type="button" data-testid="admin-draft-restore" onClick={onRestore}>
        {t("admin.unsaved.draftRestore")}
      </Button>
      <Button type="button" variant="outline" onClick={onDiscard}>
        {t("admin.unsaved.draftDiscard")}
      </Button>
    </div>
  );
}
