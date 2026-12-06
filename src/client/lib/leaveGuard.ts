/** One gate in front of every in-app navigation and of locking admin (pattern contract S-3).
 *
 * A page with unsaved changes installs a guard; `navigateAdmin`, `navigateHousehold` and the
 * admin Lock pass the step they are about to take through `guardLeave`, and the guard decides
 * whether it runs now, after the person confirms, or not at all. With no guard installed, the
 * step runs at once.
 */
export type LeaveGuard = (proceed: () => void) => void;

let current: LeaveGuard | null = null;

export function setLeaveGuard(guard: LeaveGuard | null): void {
  current = guard;
}

export function guardLeave(proceed: () => void): void {
  if (current) current(proceed);
  else proceed();
}
