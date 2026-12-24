// Made-up sessions for tests: short to write, complete enough for every number.
import type { SportId, Workout, WorkoutExercise } from '@/lib/types';

let n = 0;
const id = (kind: string) => `${kind}${++n}`;

/** Local time on a day, noon unless given. */
export function at(day: string, hour = 12, minute = 0): number {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, hour, minute).getTime();
}

/** [weight, reps] per set; null for no weight. */
export type Sets = [number | null, number][];

export function exercise(exerciseId: string, sets: Sets, extra: Partial<WorkoutExercise> & { restSec?: number } = {}): WorkoutExercise {
  return {
    id: id('e'),
    exerciseId,
    restSec: 90,
    pain: null,
    note: '',
    sets: sets.map(([weight, reps]) => ({ id: id('s'), type: 'normal', weight, reps, rir: null, done: true })),
    ...extra,
  };
}

/** A finished gym workout of an hour. */
export function gym(day: string, exercises: WorkoutExercise[] = [], extra: Partial<Workout> = {}): Workout {
  const startedAt = extra.startedAt ?? at(day);
  return { id: id('g'), name: 'Gym', startedAt, finishedAt: startedAt + 3600_000, exercises, ...extra };
}

/** A finished sport session. */
export function sport(day: string, sportId: SportId, extra: Partial<Workout> = {}): Workout {
  const startedAt = extra.startedAt ?? at(day);
  const minutes = extra.minutes ?? 60;
  return { id: id('p'), name: sportId, kind: 'sport', sport: sportId, startedAt, finishedAt: startedAt + minutes * 60_000, minutes, exercises: [], ...extra };
}

/** Court-Ready's sessions, as its Start buttons save them. */
export const upperA = { planId: 'court-ready', sessionId: 'uppera', name: 'Upper A' };
export const lower = { planId: 'court-ready', sessionId: 'lower', name: 'Lower + Core' };
export const upperB = { planId: 'court-ready', sessionId: 'upperb', name: 'Upper B' };
export const bonus = { planId: 'court-ready', sessionId: 'bonus', name: 'Bonus' };
export const volleyball = { planId: 'court-ready', sessionId: 'volleyball' };
export const basketball = { planId: 'court-ready', sessionId: 'basketball' };
