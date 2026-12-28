// Finished workouts and the one in progress, made safe to show. One record that misses a list used to
// break every screen that reads the history, Settings with its backup button included.
import { uid } from '@/lib/id';
import type { Workout, WorkoutExercise, WorkoutSet } from '@/lib/types';

type Loose = Record<string, unknown>;

const isObject = (value: unknown): value is Loose => value !== null && typeof value === 'object' && !Array.isArray(value);
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const numberOrNull = (value: unknown): number | null => (isNumber(value) ? value : null);

const isSoundSet = (s: unknown): boolean =>
  isObject(s) && typeof s.id === 'string' && (s.type === 'normal' || s.type === 'warmup') && typeof s.done === 'boolean'
  && [s.weight, s.reps, s.rir].every((n) => n === null || isNumber(n));

const isSoundExercise = (e: unknown): boolean =>
  isObject(e) && typeof e.id === 'string' && typeof e.exerciseId === 'string' && isNumber(e.restSec)
  && typeof e.note === 'string' && (e.pain === null || isNumber(e.pain)) && Array.isArray(e.sets) && e.sets.every(isSoundSet);

const isSoundWorkout = (w: Loose): boolean =>
  typeof w.id === 'string' && typeof w.name === 'string' && isNumber(w.startedAt)
  && (w.prs === undefined || (Array.isArray(w.prs) && w.prs.every(isObject)))
  && Array.isArray(w.exercises) && w.exercises.every(isSoundExercise);

function repairSet(s: Loose): WorkoutSet {
  const reps = numberOrNull(s.reps);
  return {
    ...s,
    id: typeof s.id === 'string' ? s.id : uid(),
    type: s.type === 'warmup' ? 'warmup' : 'normal',
    weight: numberOrNull(s.weight),
    reps,
    rir: numberOrNull(s.rir),
    done: typeof s.done === 'boolean' ? s.done : (reps ?? 0) > 0,
  };
}

function repairExercise(e: Loose): WorkoutExercise {
  return {
    ...e,
    id: typeof e.id === 'string' ? e.id : uid(),
    exerciseId: e.exerciseId as string,
    restSec: isNumber(e.restSec) ? e.restSec : 90,
    sets: Array.isArray(e.sets) ? e.sets.filter(isObject).map(repairSet) : [],
    pain: numberOrNull(e.pain),
    note: typeof e.note === 'string' ? e.note : '',
  };
}

/**
 * A workout with everything the screens read: what is missing is filled in, what is there stays as it
 * is, unknown fields included. A sound one comes back untouched. Null when it is no workout at all, or
 * has no time to place it at.
 */
export function repairWorkout(value: unknown): Workout | null {
  if (!isObject(value)) return null;
  if (isSoundWorkout(value)) return value as unknown as Workout;
  const startedAt = isNumber(value.startedAt) ? value.startedAt : value.finishedAt;
  if (!isNumber(startedAt)) return null;
  const { prs, ...rest } = value;
  return {
    ...rest,
    id: typeof value.id === 'string' ? value.id : uid(),
    name: typeof value.name === 'string' ? value.name : 'Workout',
    startedAt,
    exercises: Array.isArray(value.exercises)
      ? value.exercises.filter((e) => isObject(e) && typeof e.exerciseId === 'string').map((e) => repairExercise(e as Loose))
      : [],
    ...(Array.isArray(prs) ? { prs: prs.filter(isObject) as unknown as Workout['prs'] } : {}),
  };
}

/** The saved history as the app uses it. */
export function readWorkouts(value: unknown): Workout[] {
  if (!Array.isArray(value)) return [];
  const read = value.map(repairWorkout);
  // The same list when nothing had to be done, as it is in nearly every case.
  return read.every((w, i) => w === value[i]) ? (value as Workout[]) : read.filter((w) => w !== null);
}
