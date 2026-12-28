/**
 * Tells screen readers whether a button that can stay on is on: a chosen filter, a pain rating. The
 * phone apps call that "selected", the web "pressed". (For checkboxes, switches and folding parts use
 * `aria-checked` and `aria-expanded`; `accessibilityState` is ignored by the web app.)
 */
export const pressedState = (on: boolean) => ({ accessibilityState: { selected: on }, 'aria-pressed': on });
