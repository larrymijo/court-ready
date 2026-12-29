import { useMemo } from 'react';

import { exerciseTargets, recentSessions, type ExerciseTargets, type LastPerformance, type SetGoal } from '@/lib/progression';
import { isWorkingSet } from '@/lib/stats';
import type { ExerciseDef, Workout, WorkoutExercise } from '@/lib/types';
import { warmupSets, warmupsLeft, type WarmupSet } from '@/lib/warmup';
import { plannedSets, usualWeight } from '@/lib/workoutFlow';
import { planOfWorkout } from '@/lib/workoutPlan';
import { useExerciseLookup } from '@/store/useExerciseLookup';
import { historyOf, useStore } from '@/store/useStore';

export interface ExercisePlan {
  ex: ExerciseDef;
  last: LastPerformance | null;
  /** The exercise was done since, in another workout with another rep range. */
  otherRangeSince: boolean;
  /** Null for an exercise added without a target. */
  targets: ExerciseTargets | null;
  /** What each set will be logged as, in the order of the exercise's sets. */
  planned: SetGoal[];
  /** The suggested warm-up sets. They follow the weight of the first working set. */
  ladder: WarmupSet[];
  /** The ones of them that are still to do. */
  warmups: WarmupSet[];
  /** The most that was lifted last time or today: a weight far from it is probably a slip of the finger. */
  usual: number | null;
}

/** Everything the workout screen shows about one exercise that isn't in the workout itself. */
export function useExercisePlan(workout: Workout | null, we: WorkoutExercise | undefined): ExercisePlan | null {
  const lookup = useExerciseLookup();
  const workouts = useStore((s) => s.workouts);
  const plans = useStore((s) => s.plans);
  return useMemo(() => {
    if (!workout || !we) return null;
    const ex = lookup.get(we.exerciseId);
    const recent = recentSessions(we.exerciseId, historyOf(workout, workouts), we.target);
    // What today is compared with: the last session that asked for the same.
    const last = recent[0] ?? null;
    const targets = we.target
      ? exerciseTargets(ex, we.target, recent, {
          now: workout.startedAt,
          phase: workout.phase,
          progression: planOfWorkout(plans, workout)?.progression,
        })
      : null;
    const planned = plannedSets(we.sets, targets?.sets ?? last?.sets ?? [], !last);
    const firstWorking = we.sets.findIndex((s) => s.type === 'normal');
    // Nobody enters warm-up sets of a workout from last week.
    const ladder = workout.loggedLater || firstWorking < 0 ? [] : warmupSets(ex, planned[firstWorking].weight, workout.exercises, lookup.get);
    return { ex, last, otherRangeSince: !!last && last.date < last.lastDone, targets, planned, ladder, warmups: warmupsLeft(we, ladder), usual: usualWeight([...(last?.sets ?? []), ...we.sets.filter(isWorkingSet)]) };
  }, [workout, we, workouts, plans, lookup]);
}
