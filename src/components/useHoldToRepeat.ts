import { useEffect, useRef } from 'react';

const HOLD_MS = 400;
const REPEAT_MS = 90;

/** Press handlers for a minus or plus button: a tap is one step, and holding it keeps stepping. */
export function useHoldToRepeat(step: () => void) {
  const latest = useRef(step);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  // Every step changes the value the next one starts from.
  useEffect(() => {
    latest.current = step;
  });
  useEffect(() => () => clearInterval(timer.current), []);
  return {
    onPress: step,
    delayLongPress: HOLD_MS,
    onLongPress: () => {
      clearInterval(timer.current);
      latest.current();
      timer.current = setInterval(() => latest.current(), REPEAT_MS);
    },
    onPressOut: () => clearInterval(timer.current),
  };
}
