import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";

// An admin page unmounted with unsaved changes keeps a draft in localStorage (pattern contract
// S-3); drop drafts between tests so one test's edits are never offered to the next.
afterEach(() => {
  if (typeof localStorage === "undefined") return;
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith("marplanner.adminDraft.")) localStorage.removeItem(key);
  }
});
