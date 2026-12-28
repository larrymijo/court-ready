import { router } from 'expo-router';

import { todayISO } from '@/lib/dates';
import { ask, type DialogOption } from '@/lib/dialog';
import { plural } from '@/lib/format';
import { guessPastWorkout } from '@/lib/pastWorkout';
import type { SportId } from '@/lib/types';
import { useStore } from '@/store/useStore';

type Choice = 'resume' | 'replace' | 'cancel';

const stillOpen = (name: string): DialogOption<Choice>[] => [
  { label: `Resume ${name}`, value: 'resume', kind: 'main' },
  { label: 'Discard it and start new', value: 'replace', kind: 'danger' },
  { label: 'Cancel', value: 'cancel' },
];

/**
 * The "still open" question. True when the caller may go on and start a new workout. "Resume" opens the
 * one in progress, "Cancel" leaves everything as it is.
 */
async function mayReplaceActive(): Promise<boolean> {
  const { active } = useStore.getState();
  if (!active) return true;
  const sets = active.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
  const choice = await ask<Choice>(
    `${active.name} is still open`,
    sets > 0 ? `${plural(sets, 'set')} logged so far.` : 'Nothing logged yet.',
    stillOpen(active.name),
    'cancel',
  );
  if (choice === 'resume') router.push('/workout');
  return choice === 'replace';
}

/**
 * Starts a gym workout of a saved plan (or resumes the one in progress) and opens the workout
 * screen. The workout screen opens only if the store started one; if the plan or the workout isn't
 * saved any more, nothing changes and the workout in progress, if any, is kept.
 */
export async function startPlanWorkoutFlow(
  planId: string,
  workoutId: string,
  opts?: { gameMode?: boolean },
): Promise<void> {
  if (!(await mayReplaceActive())) return;
  // startPlanWorkout replaces the workout in progress only when it starts a new one.
  if (useStore.getState().startPlanWorkout(planId, workoutId, opts)) router.push('/workout');
}

/** Starts an empty workout (or resumes the one in progress) and opens the workout screen. */
export async function startEmptyWorkoutFlow(): Promise<void> {
  if (!(await mayReplaceActive())) return;
  const { discardWorkout, startEmpty } = useStore.getState();
  discardWorkout();
  startEmpty();
  router.push('/workout');
}

/** Opens a workout that was done before, to enter it afterwards. It starts with the one most likely missing. */
export async function startPastFlow(): Promise<void> {
  if (!(await mayReplaceActive())) return;
  const { plans, activePlanId, workouts, startPast } = useStore.getState();
  const plan = plans.find((p) => p.id === activePlanId) ?? plans[0];
  const { workoutId, ...when } = guessPastWorkout(plan, workouts, todayISO());
  if (startPast({ ...when, planId: plan.id, ...(workoutId ? { workoutId } : {}) })) router.push('/workout');
}

/**
 * Starts a sport session at its warm-up and opens the sport screen. A sport session in progress
 * is replaced only when the person agrees; if they decline, the screen opens on the session in
 * progress. A gym workout in progress is not touched. If the sport, plan or plan session isn't
 * saved, nothing changes (the session in progress, if any, is kept).
 */
export async function startSportFlow(opts: {
  sport: SportId;
  planId?: string;
  sessionId?: string;
  name?: string;
}): Promise<void> {
  const current = useStore.getState().activeSport;
  if (current) {
    const choice = await ask<Choice>(`${current.name} is still open`, undefined, stillOpen(current.name), 'cancel');
    if (choice === 'resume') router.push('/sport');
    if (choice !== 'replace') return;
  }
  // startSport replaces the session in progress only when it starts a new one.
  if (useStore.getState().startSport(opts)) router.push('/sport');
}
