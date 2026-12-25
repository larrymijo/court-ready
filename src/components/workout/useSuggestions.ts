import { useMemo } from 'react';

import { isoFromTimestamp } from '@/lib/dates';
import { findExercise } from '@/lib/exerciseCatalog';
import { dueThisWeek, trainingHistory, type SuggestContext } from '@/lib/suggest';
import type { Workout } from '@/lib/types';
import { weekGaps, type WeekGaps } from '@/lib/weekGaps';
import { useStore } from '@/store/useStore';

/** What the suggestions work from: the history and, for a workout, what is in it and what the week still holds. */
export function useSuggestContext(workout: Workout | null): SuggestContext {
  const workouts = useStore((s) => s.workouts);
  const custom = useStore((s) => s.customExercises);
  const plan = useStore((s) => s.plans.find((p) => p.id === s.activePlanId));
  const state = useStore((s) => s.planState[s.activePlanId]);
  // Every set logged makes a new workout object. The suggestions only care which exercises are in it.
  const ids = workout?.exercises.map((e) => e.exerciseId).join(' ') ?? '';
  const { planId, sessionId, startedAt } = workout ?? {};
  const history = useMemo(() => trainingHistory(workouts, custom), [workouts, custom]);
  const due = useMemo(() => {
    if (startedAt === undefined) return new Map<string, string>();
    const active: Workout = { id: 'active', name: '', planId, sessionId, startedAt, exercises: [] };
    return dueThisWeek(plan, state, workouts, active, isoFromTimestamp(startedAt));
  }, [plan, state, workouts, planId, sessionId, startedAt]);
  return useMemo(() => ({ ...history, due, inWorkout: new Set(ids.split(' ')) }), [history, due, ids]);
}

/** What to add at the end of the workout in progress, as things stand in the store right now. */
export function currentWeekGaps(): WeekGaps {
  const { active, workouts, customExercises, plans, activePlanId, planState } = useStore.getState();
  if (!active) return { additions: [], short: 0, gymDaysLeft: 0 };
  return weekGaps({
    active,
    workouts,
    plan: plans.find((p) => p.id === activePlanId),
    state: planState[activePlanId],
    find: (id) => findExercise(id, customExercises),
    ctx: trainingHistory(workouts, customExercises),
  });
}
