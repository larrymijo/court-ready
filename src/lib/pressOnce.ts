/** Two taps closer together than this are one double tap, not two decisions. */
export const DOUBLE_TAP_MS = 400;

let last = 0;

/**
 * Runs the action, unless another one just ran this way. For the workout's pinned button: "Log set",
 * "Skip rest" and "Finish workout" follow each other in the same place, so the second half of a
 * double tap would log a set that was not done, or skip its rest.
 */
export function pressOnce(action: () => void): void {
  const now = Date.now();
  // A clock that was set back must not block the button.
  if (now >= last && now - last < DOUBLE_TAP_MS) return;
  last = now;
  action();
}
