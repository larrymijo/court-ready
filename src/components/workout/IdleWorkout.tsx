import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { ask } from '@/lib/dialog';
import { formatDuration, formatTime, plural } from '@/lib/format';
import { idleStep, lastSetAt, loggedSets } from '@/lib/idle';
import { warmupMark } from '@/lib/workoutPlan';
import { useStore } from '@/store/useStore';

const CHECK_EVERY_MS = 30_000;

/** Saves the workout in progress as it was after its last set. Its id, or null when nothing was logged. */
function finishAtLastSet(): string | null {
  const { active, plans, warmupChecked, finishWorkout, discardWorkout } = useStore.getState();
  if (!active) return null;
  const warm = warmupMark(plans, active, warmupChecked);
  const id = finishWorkout({ ...(warm === undefined ? {} : { warmupDone: warm }), finishedAt: lastSetAt(active) });
  if (!id) discardWorkout();
  return id;
}

/** Looks after a workout that was left open (lib/idle.ts). Shows nothing itself. Mounted in the root layout. */
export function IdleWorkout() {
  const open = useStore((s) => s.active !== null);
  const pathname = usePathname();
  const path = useRef(pathname);
  useEffect(() => {
    path.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    let touchedAt = 0;
    let question: AbortController | null = null;

    const show = (id: string) => {
      const to = `/history/${id}` as const;
      if (path.current === '/workout') router.replace(to);
      else router.push(to);
    };

    const check = async () => {
      const { active } = useStore.getState();
      const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
      // A past workout is being written down, not done.
      if (!active || active.loggedLater || hidden) return;
      const step = idleStep(active, touchedAt, Date.now());
      if (step === 'none' || (step === 'ask' && question)) return;
      const sets = loggedSets(active);

      if (step === 'finish') {
        // Nobody answered in all that time.
        question?.abort();
        const until = formatTime(lastSetAt(active));
        const id = finishAtLastSet();
        // The workout page has nothing left to show.
        if (path.current === '/workout') router.replace('/');
        if (!id) return void ask(`${active.name} was removed`, 'Nothing was logged for 3 hours.', [{ label: 'OK', value: true, kind: 'main' }], true);
        const see = await ask(
          `${active.name} was finished for you`,
          `No set for 3 hours. ${plural(sets, 'set')} saved, until ${until}.`,
          [{ label: 'See the workout', value: true, kind: 'main' }, { label: 'OK', value: false }],
          false,
        );
        if (see) show(id);
        return;
      }

      const asked = (question = new AbortController());
      const quiet = formatDuration(Date.now() - Math.max(lastSetAt(active), touchedAt));
      const done = await ask(
        'Still training?',
        `${active.name} has been quiet for ${quiet}.`,
        sets > 0
          ? [{ label: 'Finish workout', value: true, kind: 'main' }, { label: 'Keep training', value: false }]
          : [{ label: 'Discard workout', value: true, kind: 'danger' }, { label: 'Keep training', value: false, kind: 'main' }],
        false,
        asked.signal,
      );
      question = null;
      if (asked.signal.aborted) return;
      if (!done) {
        touchedAt = Date.now();
        return;
      }
      const id = finishAtLastSet();
      if (id) show(id);
      else if (path.current === '/workout') router.replace('/');
    };

    // Anything changed in the workout counts as being busy with it.
    const unsubscribe = useStore.subscribe((state, before) => {
      if (state.active !== before.active && state.active?.id === before.active?.id) touchedAt = Date.now();
    });
    const timer = setInterval(check, CHECK_EVERY_MS);
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') void check();
    });
    void check();
    return () => {
      question?.abort();
      unsubscribe();
      clearInterval(timer);
      appState.remove();
    };
  }, [open]);

  return null;
}
