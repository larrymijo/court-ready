// The order of a workout in progress: which set is next, and which exercise comes after it.
import type { SetGoal } from '@/lib/progression';
import type { ExerciseDef, WorkoutExercise, WorkoutSet } from '@/lib/types';

/** From the guide's pain rules: 3 is a dull ache to be careful with, 4 or more means stop. */
export const PAIN_CAREFUL = 3;
export const PAIN_STOP = 4;

/** Stopped for today because it hurt. The sets it has left are not asked for any more. */
export function isStopped(we: Partial<Pick<WorkoutExercise, 'pain'>>): boolean {
  return (we.pain ?? 0) >= PAIN_STOP;
}

/** The set to log now: the first one that isn't done. */
export function currentSet(we: Pick<WorkoutExercise, 'sets'> | undefined): WorkoutSet | undefined {
  return we?.sets.find((s) => !s.done);
}

/** Whether there is still something to do on it today. */
export function hasSetsLeft(we: Pick<WorkoutExercise, 'sets'> & Partial<Pick<WorkoutExercise, 'pain'>>): boolean {
  return currentSet(we) !== undefined && !isStopped(we);
}

/** Indexes of the exercises in the same superset, in a row around `index`. Just `index` for a straight exercise. */
export function supersetOf(exercises: readonly Pick<WorkoutExercise, 'group'>[], index: number): number[] {
  const group = exercises[index]?.group;
  if (!group) return [index];
  let from = index;
  let to = index;
  while (exercises[from - 1]?.group === group) from--;
  while (exercises[to + 1]?.group === group) to++;
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

/** The exercises as they stand on the page: the partners of a superset together. */
export function groupsOf(exercises: readonly Pick<WorkoutExercise, 'group'>[]): number[][] {
  const groups: number[][] = [];
  for (let i = 0; i < exercises.length; i += groups[groups.length - 1].length) groups.push(supersetOf(exercises, i));
  return groups;
}

/** The number of each exercise on the page: "1", "2", "3a", "3b". It goes by the place, also after moving one. */
export function exerciseNumbers(exercises: readonly Pick<WorkoutExercise, 'group'>[]): string[] {
  return groupsOf(exercises).flatMap((group, n) => group.map((_, i) => `${n + 1}${group.length > 1 ? 'abcdefgh'[i] : ''}`));
}

/** The exercises after moving one past the one before or after it. A superset moves as a whole. */
export function moveExercises<E extends Pick<WorkoutExercise, 'group'>>(exercises: readonly E[], index: number, by: -1 | 1): readonly E[] {
  const groups = groupsOf(exercises);
  const at = groups.findIndex((g) => g.includes(index));
  if (at < 0 || !groups[at + by]) return exercises;
  [groups[at], groups[at + by]] = [groups[at + by], groups[at]];
  return groups.flat().map((i) => exercises[i]);
}

/**
 * The exercise to show after a set was logged on `index`. Warm-up sets stay on their exercise until
 * they are done. A superset goes round its partners. Then the next exercise with sets left, then an
 * earlier one that was skipped. One that was stopped for pain is passed over. Null when every set is done.
 */
export function nextExercise(
  exercises: readonly (Pick<WorkoutExercise, 'group' | 'sets'> & Partial<Pick<WorkoutExercise, 'pain'>>)[],
  index: number,
): number | null {
  const open = (i: number) => hasSetsLeft(exercises[i]);
  if (exercises[index] && open(index) && currentSet(exercises[index])?.type === 'warmup') return index;

  const partners = supersetOf(exercises, index);
  const at = partners.indexOf(index);
  for (let n = 1; n <= partners.length; n++) {
    const i = partners[(at + n) % partners.length];
    if (open(i)) return i;
  }
  for (let n = 1; n < exercises.length; n++) {
    const i = (index + n) % exercises.length;
    if (open(i)) return i;
  }
  return null;
}

/**
 * Whether a weight is probably a slip of the finger: far from what is usual for the exercise. Small
 * differences never are, because light weights jump by a lot of percent (4 to 8 kg).
 */
export function isUnusualWeight(weight: number | null, usual: number | null, step: number, warmup = false): boolean {
  if (!weight || !usual || Math.abs(weight - usual) <= Math.max(6, 3 * step)) return false;
  return weight >= usual * 1.6 || (!warmup && weight <= usual * 0.4);
}

/** The heaviest of these sets: what a new weight is compared with. Null when none had a weight. */
export function usualWeight(sets: readonly Pick<WorkoutSet, 'weight'>[]): number | null {
  return Math.max(0, ...sets.map((s) => s.weight ?? 0)) || null;
}

/** What has to be entered before a set can be logged. A weighted lift needs its weight; 0 is fine for an empty machine. */
export function missingFrom(ex: Pick<ExerciseDef, 'tracking' | 'equipment'>, { weight, reps }: SetGoal): string | null {
  if (ex.tracking === 'weight_reps' && ex.equipment !== 'bodyweight' && weight == null) return 'Enter the weight';
  return reps ? null : 'Enter the reps';
}

/** Where a workout opens: the exercise logged last if it goes on, or null for the start page. */
export function resumeAt(exercises: readonly WorkoutExercise[]): number | null {
  let latest = -1;
  let latestAt = 0;
  exercises.forEach((e, i) =>
    e.sets.forEach((s) => {
      if (s.done && (s.doneAt ?? 0) >= latestAt) {
        latest = i;
        latestAt = s.doneAt ?? 0;
      }
    }),
  );
  return latest < 0 ? null : nextExercise(exercises, latest);
}

/**
 * What each set of the exercise will be logged as, unless it is changed: what is entered in the
 * set, then the goal, then what was just done. Shown on the set and on the Log button, so what you
 * see is what is saved. `goals` are the working sets' goals (exerciseTargets, or last time's sets
 * for an exercise without a target). `followToday`: without a history, reps follow today's last set.
 */
export function plannedSets(sets: readonly WorkoutSet[], goals: readonly SetGoal[], followToday = false): SetGoal[] {
  let working = 0;
  const seen: Record<WorkoutSet['type'], SetGoal> = {
    normal: { weight: null, reps: null },
    warmup: { weight: null, reps: null },
  };
  return sets.map((s) => {
    const goal = s.type === 'normal' ? goals[Math.min(working++, goals.length - 1)] : undefined;
    const today = seen[s.type];
    const reps = followToday ? (today.reps ?? goal?.reps) : (goal?.reps ?? today.reps);
    const out = { weight: s.weight ?? today.weight ?? goal?.weight ?? null, reps: s.reps ?? reps ?? null };
    if (s.done) seen[s.type] = out;
    return out;
  });
}
