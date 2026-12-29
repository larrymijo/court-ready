// Warm-up sets for heavy lifts: lighter sets before the first real one. The heavier the lift, the more
// steps. They follow the working weight, so a changed weight changes the steps that are still to come.
import { roundToStep } from '@/lib/progression';
import { isWorkingSet } from '@/lib/stats';
import type { ExerciseDef, MuscleGroup, WorkoutExercise } from '@/lib/types';

export interface WarmupSet {
  weight: number;
  reps: number;
}

/** The rest after a warm-up set, in seconds. */
export const WARMUP_REST_SEC = 60;

/** An empty barbell. Nothing on a bar can be lighter. */
const BAR_KG = 20;
/** The empty bar as a step; every other step is a share of the working weight. */
const BAR = 0;

/** A step: the share of the working weight, and the reps. */
type Step = readonly [share: number, reps: number];

/** The steps for a barbell, by the most the working weight may be. */
const BARBELL: readonly { upTo: number; steps: readonly Step[] }[] = [
  { upTo: 40, steps: [[BAR, 10]] },
  { upTo: 60, steps: [[BAR, 10], [0.7, 5]] },
  { upTo: 100, steps: [[BAR, 10], [0.5, 6], [0.7, 4], [0.85, 2]] },
  { upTo: Infinity, steps: [[BAR, 10], [0.4, 6], [0.6, 4], [0.75, 3], [0.9, 1]] },
];
/** Dumbbells, machines and cables. */
const OTHERS: readonly Step[] = [[0.5, 10], [0.7, 5], [0.85, 2]];
/** So light that one easy set is enough. */
const LIGHT: readonly Step[] = [[0.6, 8]];
/** A later heavy lift: the body is warm, this muscle isn't yet. */
const LATER: readonly Step[] = [[0.6, 6], [0.8, 3]];

/** Heavy enough to warm up for: a compound lift logged with an outside weight. */
function isHeavyLift(ex: ExerciseDef): boolean {
  return ex.kind === 'standard' && !ex.isolation && ex.tracking === 'weight_reps' && ex.equipment !== 'bodyweight';
}

function stepsFor(ex: ExerciseDef, kg: number, step: number, later: boolean): readonly Step[] {
  const barbell = ex.equipment === 'barbell';
  if (!barbell && kg < Math.max(5 * step, 10)) return LIGHT;
  if (later) return LATER;
  return barbell ? BARBELL.find((b) => kg <= b.upTo)!.steps : OTHERS;
}

/**
 * All warm-up sets for an exercise at a working weight, given what has been done before it in the
 * workout. The first heavy lift gets the full ladder and the first heavy lift for a muscle that isn't warm
 * yet a short one. Isolation work and warm muscles get none.
 */
export function warmupSets(
  ex: ExerciseDef,
  workingWeight: number | null,
  before: readonly Pick<WorkoutExercise, 'exerciseId' | 'sets'>[],
  getExercise: (id: string) => ExerciseDef,
): WarmupSet[] {
  if (!workingWeight || workingWeight <= 0 || !isHeavyLift(ex)) return [];
  let heavyDone = false;
  const warm = new Set<MuscleGroup>();
  for (const e of before) {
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
  const out: WarmupSet[] = [];
  for (const [share, reps] of stepsFor(ex, workingWeight, step, heavyDone)) {
    const weight = Math.max(floor, roundToStep(workingWeight * share, step));
    // Rounding can land on the working weight or on the set before: that set adds nothing.
    if (weight >= workingWeight || weight === out[out.length - 1]?.weight) continue;
    out.push({ weight, reps });
  }
  return out;
}

/**
 * The warm-up sets still to do. None once a real set is done, when they were skipped, or while the
 * exercise has warm-up sets of its own waiting. What was done counts by number, so a weight that was
 * changed halfway doesn't start the ladder again, and only heavier steps follow, so a step that was
 * skipped isn't asked for afterwards.
 */
export function warmupsLeft(we: Pick<WorkoutExercise, 'sets' | 'skipWarmup'>, ladder: readonly WarmupSet[]): WarmupSet[] {
  if (we.skipWarmup || we.sets.some((s) => (s.type === 'warmup' ? !s.done : s.done))) return [];
  const done = we.sets.filter((s) => s.type === 'warmup').map((s) => s.weight ?? 0);
  return ladder.slice(done.length).filter((step) => step.weight > Math.max(0, ...done));
}
