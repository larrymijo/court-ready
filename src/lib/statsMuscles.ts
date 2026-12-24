// Hard sets per muscle in a period, and what the plan asked for in the same time. Gym only: a sport
// session has no sets.
import { addDaysISO } from '@/lib/dates';
import { recordKind } from '@/lib/plans';
import { inRange, sessionDay, type Period } from '@/lib/statsPeriod';
import { muscleSets, plannedMuscleSets, workoutMuscleSets } from '@/lib/stats';
import type { PlanComparison, TrainingWeek } from '@/lib/statsWeeks';
import type { ExerciseDef, MuscleGroup, Plan, Workout } from '@/lib/types';

/** The muscles a body map and a set count make sense for, in the order used when they are equal. */
export const TRAINED_MUSCLES = [
  'chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'quads', 'hamstrings', 'glutes', 'adductors', 'calves', 'core',
] as const satisfies readonly MuscleGroup[];
export type TrainedMuscle = (typeof TRAINED_MUSCLES)[number];

export const BELOW_PLAN = 0.85;
export const ABOVE_PLAN = 1.15;

export interface MuscleStat {
  muscle: TrainedMuscle;
  /** Hard sets in the period. */
  sets: number;
  /** Compared with the muscle that got the most, 0 to 1: the brightness on the body map. */
  share: number;
  /** Hard sets per week. In "This week": the sets so far. */
  perWeek: number;
  /** What the plan asks for per week in the same time; null when there is no plan to compare with. */
  planPerWeek: number | null;
  /** Under 85% or over 115% of the plan. Never in "This week", which isn't over yet. */
  flag: 'below' | 'above' | null;
  /** The last four weeks, oldest first. */
  recent: number[];
}

type Find = (id: string) => ExerciseDef | undefined;
type Sets = Partial<Record<MuscleGroup, number>>;

/** The last four times seven days, with today once it is a full day. */
function recentWeeks(workouts: readonly Workout[], period: Period, find: Find): Sets[] {
  const lastDay = period.open ? addDaysISO(period.to, -1) : period.to;
  return [3, 2, 1, 0].map((back) => {
    const to = addDaysISO(lastDay, -7 * back);
    const range = { from: addDaysISO(to, -6), to };
    return muscleSets(workouts.filter((w) => w.finishedAt && inRange(sessionDay(w), range)), find);
  });
}

/** Every muscle, the most trained first. */
export function muscleStats(input: {
  period: Period;
  workouts: readonly Workout[];
  weeks: readonly TrainingWeek[];
  comparison: PlanComparison | null;
  plan?: Plan;
  find: Find;
}): MuscleStat[] {
  const { period, weeks, comparison, plan, find } = input;
  const gym = input.workouts.filter((w) => recordKind(w) === 'gym');
  const inPeriod = gym.filter((w) => w.finishedAt && inRange(sessionDay(w), period));
  const sets = muscleSets(inPeriod, find);
  const recent = recentWeeks(gym, period, find);
  const thisWeek = period.id === 'week';

  let perWeek: Sets = {};
  let planned: Sets | null = null;
  let divisor = period.weeks;
  if (comparison && plan) {
    divisor = comparison.weeks;
    perWeek = comparison.whole ? sets : muscleSets(inPeriod.filter((w) => comparison.has(sessionDay(w))), find);
    planned = {};
    if (thisWeek) {
      planned = plannedMuscleSets(plan, weeks[weeks.length - 1].phase ?? 'build', find);
    } else {
      for (const w of weeks) {
        for (const { workout, phase } of w.workouts) {
          for (const [m, n] of Object.entries(workoutMuscleSets(workout, phase, find)) as [MuscleGroup, number][]) {
            planned[m] = (planned[m] ?? 0) + n;
          }
        }
      }
    }
  } else {
    perWeek = sets;
  }

  const most = Math.max(0, ...TRAINED_MUSCLES.map((m) => sets[m] ?? 0));
  return TRAINED_MUSCLES.map((muscle): MuscleStat => {
    const total = sets[muscle] ?? 0;
    const done = perWeek[muscle] ?? 0;
    const asked = planned ? (planned[muscle] ?? 0) : null;
    const ratio = asked ? done / asked : null;
    return {
      muscle,
      sets: total,
      share: most > 0 ? total / most : 0,
      perWeek: done / divisor,
      planPerWeek: asked === null ? null : asked / divisor,
      flag: thisWeek || ratio === null ? null : ratio < BELOW_PLAN ? 'below' : ratio > ABOVE_PLAN ? 'above' : null,
      recent: recent.map((w) => w[muscle] ?? 0),
    };
  }).sort((a, b) => b.sets - a.sets);
}

/** The six steps of the body map, from no sets to the most trained muscle. */
export const SHARE_STEPS = [0, 0.001, 0.25, 0.45, 0.65, 0.85] as const;

/** Which of the six steps a share falls in: 0 for no sets, 5 for the brightest. */
export function shareStep(share: number): number {
  let step = 0;
  SHARE_STEPS.forEach((from, i) => {
    if (i > 0 && share >= from) step = i;
  });
  return step;
}
