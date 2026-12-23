// The rest between sets. The clock is worked out from saved times, never counted, so it is right
// after switching apps or locking the phone.
import type { Workout } from '@/lib/types';

export interface RestState {
  /** Missing on a rest saved before data version 7. */
  startedAt?: number;
  endsAt: number;
  /** Planned length in seconds. */
  duration: number;
  label: string;
  /** The set this rest follows. */
  exerciseId?: string;
  workoutExerciseId?: string;
  setId?: string;
}

/** Past this much overtime the rest is over for good: you left, and the clock says nothing any more. */
export const REST_GIVE_UP_SEC = 20 * 60;
/** The end-of-rest signal only sounds this soon after zero, not when the app is opened again later. */
const SIGNAL_WINDOW_SEC = 3;

export interface RestClock {
  /** Seconds left; 0 once the rest is over. */
  left: number;
  /** Seconds past the end. */
  over: number;
  /** Part of the planned rest that is left, 0 to 1. */
  share: number;
}

/** The clock of a running rest, or null when there is none (any more). */
export function restClock(rest: RestState | null, now: number): RestClock | null {
  if (!rest) return null;
  const left = (rest.endsAt - now) / 1000;
  if (left < -REST_GIVE_UP_SEC) return null;
  return {
    left: Math.max(0, left),
    over: Math.max(0, -left),
    share: Math.min(1, Math.max(0, left / Math.max(1, rest.duration))),
  };
}

/** True just after zero: the moment to sound, buzz and flash. */
export function restJustEnded(rest: RestState | null, now: number): boolean {
  if (!rest) return false;
  const over = (now - rest.endsAt) / 1000;
  return over >= 0 && over < SIGNAL_WINDOW_SEC;
}

/** The workout with the rest taken so far saved on the set it followed. */
export function closeRest(active: Workout | null, rest: RestState | null, now: number): Workout | null {
  if (!active || !rest?.setId || rest.startedAt === undefined || !restClock(rest, now)) return active;
  const restSec = Math.max(0, Math.round((now - rest.startedAt) / 1000));
  return {
    ...active,
    exercises: active.exercises.map((e) =>
      e.id === rest.workoutExerciseId
        ? { ...e, sets: e.sets.map((s) => (s.id === rest.setId ? { ...s, restSec } : s)) }
        : e,
    ),
  };
}

const MIN_REMEMBERED = 15;
const MAX_REMEMBERED = 15 * 60;

export function rememberRest(saved: Record<string, number>, exerciseId: string, seconds: number): Record<string, number> {
  return { ...saved, [exerciseId]: Math.min(MAX_REMEMBERED, Math.max(MIN_REMEMBERED, Math.round(seconds))) };
}

/** Remembered rests as saved, without entries that are not a length of time. */
export function readRestByExercise(value: unknown): Record<string, number> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      ([, sec]) => typeof sec === 'number' && Number.isFinite(sec) && sec > 0 && sec <= MAX_REMEMBERED,
    ),
  ) as Record<string, number>;
}
