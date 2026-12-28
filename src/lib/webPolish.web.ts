import { C } from '@/theme';

const STYLE_ID = 'court-ready-web-polish';

// A web page lets you select any text, shows a "copy / look up" bubble when you hold a finger on
// something, and zooms on a double tap. An app does none of that, so buttons, rows and chips must
// not either. Text fields keep normal selection, so typing, pasting and correcting still work.
const CSS = `
html, body { background-color: ${C.bg}; overscroll-behavior: none; }
html { touch-action: manipulation; }
body {
  -webkit-tap-highlight-color: transparent;
  -webkit-touch-callout: none;
  -webkit-user-select: none;
  user-select: none;
}
input, textarea, [contenteditable="true"] {
  -webkit-user-select: text;
  user-select: text;
}
`;

/**
 * Only the lists inside the app scroll, never the page itself. An iPhone moves the page up to show the
 * field you type in, and doesn't always put it back: then the top of the app is cut off.
 */
function keepPageInPlace(): void {
  const reset = () => {
    const typing = document.activeElement?.matches('input, textarea') ?? false;
    const zoomed = (window.visualViewport?.scale ?? 1) !== 1;
    if (!typing && !zoomed && window.scrollY !== 0) window.scrollTo(0, 0);
  };
  window.addEventListener('scroll', reset);
  document.addEventListener('focusout', () => setTimeout(reset, 50));
}

/** Dragging the page puts the keyboard away, as in an app. A drag inside the field itself doesn't. */
function hideKeyboardOnDrag(): void {
  let from = 0;
  document.addEventListener('touchstart', (e) => { from = e.touches[0]?.clientY ?? 0; }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    const field = document.activeElement;
    if (!(field instanceof HTMLElement) || !field.matches('input, textarea') || field.contains(e.target as Node)) return;
    if (Math.abs((e.touches[0]?.clientY ?? from) - from) > 12) field.blur();
  }, { passive: true });
}

/** Makes the web build behave like an app under your thumb. Call once at startup. */
export function applyWebPolish(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
  keepPageInPlace();
  hideKeyboardOnDrag();
}
