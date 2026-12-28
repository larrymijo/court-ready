import { exerciseLabel } from '@/lib/exerciseCatalog';
import { searchExercises, type SearchIndex, type SearchResult } from '@/lib/searchExercises';
import { isWorkingSet } from '@/lib/stats';
import type { Equipment, ExerciseDef, MuscleGroup, Workout } from '@/lib/types';

export function exerciseCategory(exercise: ExerciseDef): string {
  if (exercise.kind === 'drill') return 'Warm-up drill';
  if (exercise.kind === 'stretch') return 'Cool-down stretch';
  return exerciseLabel(exercise.primary);
}

/** The exercises for a question and the filters, the best match first. */
export function browse(
  index: SearchIndex,
  query: string,
  filters: { muscle: MuscleGroup | null; equipment: Equipment | null },
  boost?: ReadonlyMap<string, number>,
): SearchResult {
  const { exercises, closest } = searchExercises(index, query, boost);
  const { muscle, equipment } = filters;
  return {
    closest,
    exercises: exercises.filter(
      (ex) => (!muscle || ex.primary === muscle || ex.secondary?.includes(muscle)) && (!equipment || ex.equipment === equipment),
    ),
  };
}

/**
 * What lifts an exercise a little in the search: it is in the plan in use, in another plan, or it was
 * done before (more so lately).
 */
export function ownBoost(input: {
  activePlan: ReadonlySet<string>;
  plans: readonly ExerciseDef[];
  recent: readonly ExerciseDef[];
  done: ReadonlySet<string>;
}): Map<string, number> {
  const boost = new Map<string, number>();
  const lift = (id: string, by: number) => boost.set(id, (boost.get(id) ?? 0) + by);
  for (const ex of input.plans) lift(ex.id, input.activePlan.has(ex.id) ? 2 : 0.5);
  for (const id of input.done) lift(id, 1);
  for (const ex of input.recent) lift(ex.id, 1);
  return boost;
}

/** The exercises done in most workouts of the last 90 days, most often first. */
export function oftenDone(workouts: readonly Workout[], available: ReadonlyMap<string, ExerciseDef>, now: number): ExerciseDef[] {
  const times = new Map<string, number>();
  for (const workout of workouts) {
    if (now - workout.startedAt > 90 * 86_400_000) break;
    for (const id of new Set(workout.exercises.filter((e) => e.sets.some(isWorkingSet)).map((e) => e.exerciseId))) {
      times.set(id, (times.get(id) ?? 0) + 1);
    }
  }
  // As often: the one done last comes first, because the map keeps the order it met them in.
  return [...times].sort((a, b) => b[1] - a[1]).flatMap(([id]) => available.get(id) ?? []);
}

/** History is stored newest first. An exercise appears once, after at least one logged working set. */
export function recentExercises(workouts: readonly Workout[], available: ReadonlyMap<string, ExerciseDef>) {
  const recent = new Map<string, ExerciseDef>();
  for (const workout of workouts) {
    if (!workout.finishedAt) continue;
    for (const row of workout.exercises) {
      const ex = available.get(row.exerciseId);
      if (ex && !recent.has(ex.id) && row.sets.some(isWorkingSet)) recent.set(ex.id, ex);
      if (recent.size === 5) return [...recent.values()];
    }
  }
  return [...recent.values()];
}
