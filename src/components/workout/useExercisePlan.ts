import { useMemo } from 'react';

import { exerciseTargets, lastPerformance, recentSessions, type ExerciseTargets, type LastPerformance, type SetGoal } from '@/lib/progression';
import type { ExerciseDef, Workout, WorkoutExercise } from '@/lib/types';
import { warmupSets, type WarmupSet } from '@/lib/warmup';
import { plannedSets } from '@/lib/workoutFlow';
import { planOfWorkout } from '@/lib/workoutPlan';
import { useExerciseLookup } from '@/store/useExerciseLookup';
import { useStore } from '@/store/useStore';

export interface ExercisePlan {
  ex: ExerciseDef;
  last: LastPerformance | null;
  /** Null for an exercise added without a target. */
  targets: ExerciseTargets | null;
  /** What each set will be logged as, in the order of the exercise's sets. */
  planned: SetGoal[];
  /** Warm-up sets to offer; empty when none are needed, or they are already there. */
  warmups: WarmupSet[];
}

/** Everything the workout screen shows about one exercise that isn't in the workout itself. */
export function useExercisePlan(workout: Workout | null, we: WorkoutExercise | undefined): ExercisePlan | null {
  const lookup = useExerciseLookup();
  const workouts = useStore((s) => s.workouts);
  const plans = useStore((s) => s.plans);
  return useMemo(() => {
    if (!workout || !we) return null;
    const ex = lookup.get(we.exerciseId);
    const last = lastPerformance(we.exerciseId, workouts);
    const targets = we.target
      ? exerciseTargets(ex, we.target, recentSessions(we.exerciseId, workouts), {
          now: workout.startedAt,
          phase: workout.phase,
          progression: planOfWorkout(plans, workout)?.progression,
        })
      : null;
    const planned = plannedSets(we.sets, targets?.sets ?? last?.sets ?? [], !last);
    const firstWorking = we.sets.findIndex((s) => s.type === 'normal');
    const started = we.sets.some((s) => s.done || s.type === 'warmup');
    const warmups = started || firstWorking < 0 ? [] : warmupSets(ex, planned[firstWorking].weight, workout.exercises, lookup.get);
    return { ex, last, targets, planned, warmups };
  }, [workout, we, workouts, plans, lookup]);
}
