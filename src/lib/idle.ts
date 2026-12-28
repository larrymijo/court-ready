// A workout nobody is doing any more. An hour without a set: the app asks. Three hours: it finishes the
// workout itself, at the time of the last set, so its length stays right.
import type { Workout } from '@/lib/types';

const HOUR_MS = 60 * 60 * 1000;
export const IDLE_ASK_MS = HOUR_MS;
export const IDLE_FINISH_MS = 3 * HOUR_MS;

/** When the last set was logged; the start of the workout when there is none (or its time isn't known). */
export function lastSetAt(workout: Pick<Workout, 'startedAt' | 'exercises'>): number {
  return Math.max(workout.startedAt, ...workout.exercises.flatMap((e) => e.sets.map((s) => (s.done ? (s.doneAt ?? 0) : 0))));
}

export const loggedSets = (workout: Pick<Workout, 'exercises'>): number =>
  workout.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done && (s.reps ?? 0) > 0).length, 0);

/**
 * What to do about a workout in progress. `touchedAt` is when something in it was last changed while
 * the app was open: looking for an exercise or typing a note is no pause.
 */
export function idleStep(workout: Pick<Workout, 'startedAt' | 'exercises'>, touchedAt: number, now: number): 'none' | 'ask' | 'finish' {
  const quiet = now - Math.max(lastSetAt(workout), touchedAt);
  return quiet >= IDLE_FINISH_MS ? 'finish' : quiet >= IDLE_ASK_MS ? 'ask' : 'none';
}
