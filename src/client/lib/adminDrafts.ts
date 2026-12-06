/** Unsaved admin edits kept in this browser when admin locks by itself (pattern contract S-3).
 *
 * One entry per page, written when a page with unsaved changes goes away without the person
 * choosing to leave it (the inactivity lock, the browser's back button, closing the tab) and
 * offered when that page opens again. A draft older than a day is dropped unread.
 */
const PREFIX = "marplanner.adminDraft.v1.";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

interface StoredDraft {
  savedAt: number;
  value: unknown;
}

export function writeAdminDraft(key: string, value: unknown, now = Date.now()): void {
  try {
    localStorage.setItem(
      PREFIX + key,
      JSON.stringify({ savedAt: now, value } satisfies StoredDraft)
    );
  } catch {
    // Storage full or blocked: the draft is a convenience, the page still works without it.
  }
}

export function readAdminDraft(key: string, now = Date.now()): unknown {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw === null) return null;
    const draft = JSON.parse(raw) as StoredDraft;
    if (typeof draft.savedAt !== "number" || now - draft.savedAt > MAX_AGE_MS) {
      localStorage.removeItem(PREFIX + key);
      return null;
    }
    return draft.value ?? null;
  } catch {
    return null;
  }
}

export function clearAdminDraft(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // Nothing to clear.
  }
}
