// What the app will ask for the next time a workout comes up, shown right after finishing it.
import { addDaysISO, isoFromTimestamp, parseISODate, weekdayIndex } from '@/lib/dates';
import { daySessions, prescribeItem } from '@/lib/plans';
import { exerciseTargets, recentSessions, setsText } from '@/lib/progression';
import type { ExerciseDef, GymWorkout, PhaseId, Plan, PlanState, Workout } from '@/lib/types';
import { workoutPosition } from '@/store/planData';

export interface NextTime {
  phase: PhaseId;
  exercises: { id: string; name: string; goal: string; reason: string }[];
}

/** The next day the plan has this workout, after `day`. A week later when its week doesn't have it. */
function nextDay(plan: Plan, gym: GymWorkout, day: string): string {
  for (let n = 1; n <= 7; n++) {
    const date = addDaysISO(day, n);
    if (daySessions(plan, weekdayIndex(parseISODate(date))).some((s) => s.kind === 'gym' && s.workout.id === gym.id)) return date;
  }
  return addDaysISO(day, 7);
}

/**
 * The goals of the plan's exercises for the next time, with the sets and effort of the week that will
 * be: a lighter week asks for half. Null for a workout without a saved plan. Exercises that were added
 * or swapped in are left out, because the plan doesn't have them.
 */
export function nextTime(input: {
  workout: Workout;
  workouts: readonly Workout[];
  plan: Plan | undefined;
  state: PlanState | undefined;
  isActive: boolean;
  find: (id: string) => ExerciseDef | undefined;
}): NextTime | null {
  const { workout, workouts, plan, state, isActive, find } = input;
  const gym = plan?.workouts.find((w) => w.id === workout.sessionId);
  if (!plan || !gym) return null;
  const day = isoFromTimestamp(workout.startedAt);
  const next = nextDay(plan, gym, day);
  const { phase } = workoutPosition(plan, state, next, isActive);
  const now = parseISODate(next).getTime() + (workout.startedAt - parseISODate(day).getTime());
  const exercises = workout.exercises.flatMap((e) => {
    const item = gym.items.find((i) => i.key === e.itemKey && i.exerciseId === e.exerciseId);
    const ex = find(e.exerciseId);
    if (!item || !ex || ex.archived || ex.kind !== 'standard') return [];
    const target = prescribeItem(item, ex, gym, { phase });
    const { sets, reason } = exerciseTargets(ex, target, recentSessions(ex.id, workouts, target), { now, phase, progression: plan.progression });
    return [{ id: e.id, name: ex.name, goal: setsText(ex, sets), reason }];
  });
  return { phase, exercises };
}
