import { roundToStep } from '@/lib/progression';
import { isWorkingSet } from '@/lib/stats';
import type { ExerciseDef, MuscleGroup, WorkoutExercise } from '@/lib/types';

export interface WarmupSet {
  weight: number;
  reps: number;
}

/** An empty barbell. Nothing on a bar can be lighter. */
const BAR_KG = 20;

/** Heavy enough to warm up for: a compound lift logged with an outside weight. */
function isHeavyLift(ex: ExerciseDef): boolean {
  return ex.kind === 'standard' && !ex.isolation && ex.tracking === 'weight_reps' && ex.equipment !== 'bodyweight';
}

/**
 * The warm-up sets for an exercise, given what has been done so far in the workout:
 * the session's first heavy lift gets 50% × 10, 70% × 5 and 85% × 2; the first heavy lift for a
 * muscle not worked yet gets 60% × 6 and 80% × 3; isolation work and warm muscles get none. A very
 * light working weight gets one set.
 */
export function warmupSets(
  ex: ExerciseDef,
  workingWeight: number | null,
  done: readonly Pick<WorkoutExercise, 'exerciseId' | 'sets'>[],
  getExercise: (id: string) => ExerciseDef,
): WarmupSet[] {
  if (!workingWeight || workingWeight <= 0 || !isHeavyLift(ex)) return [];
  let heavyDone = false;
  const warm = new Set<MuscleGroup>();
  for (const e of done) {
    if (!e.sets.some(isWorkingSet)) continue;
    const def = getExercise(e.exerciseId);
    if (def.kind !== 'standard') continue;
    if (isHeavyLift(def)) heavyDone = true;
    warm.add(def.primary);
    def.secondary?.forEach((m) => warm.add(m));
  }
  if (warm.has(ex.primary)) return [];

  const step = ex.increment > 0 ? ex.increment : 1;
  const floor = ex.equipment === 'barbell' ? BAR_KG : step;
  const light = workingWeight < Math.max(5 * step, 10);
  const plan: [number, number][] = light
    ? [[0.6, 8]]
    : heavyDone
      ? [[0.6, 6], [0.8, 3]]
      : [[0.5, 10], [0.7, 5], [0.85, 2]];

  const out: WarmupSet[] = [];
  for (const [share, reps] of plan) {
    const weight = Math.max(floor, roundToStep(workingWeight * share, step));
    // Rounding can land on the working weight or on the set before: that set adds nothing.
    if (weight >= workingWeight || weight === out[out.length - 1]?.weight) continue;
    out.push({ weight, reps });
  }
  return out;
}
