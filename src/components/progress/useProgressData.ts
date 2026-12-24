import { useMemo } from 'react';

import { todayISO } from '@/lib/dates';
import { firstSessionDay, periodOptions, pickPeriod, type Period } from '@/lib/statsPeriod';
import { liftHistories, type LiftHistory } from '@/lib/statsLifts';
import { planComparison, trainingWeeks, type PlanComparison, type TrainingWeek } from '@/lib/statsWeeks';
import type { Plan, PlanState, Workout } from '@/lib/types';
import { useExerciseLookup } from '@/store/useExerciseLookup';
import { useProgressPeriod } from '@/store/useProgressPeriod';
import { useStore } from '@/store/useStore';

/** The periods to choose from and the chosen one, for Progress and the exercise pages. */
export function usePeriod(): { period: Period; options: Period[]; choose: (id: Period['id']) => void } {
  const workouts = useStore((s) => s.workouts);
  const plan = useStore((s) => s.plans.find((p) => p.id === s.activePlanId));
  const state = useStore((s) => s.planState[s.activePlanId]);
  const { id, choose } = useProgressPeriod();
  const today = todayISO();
  const options = useMemo(() => periodOptions({ today, workouts, plan, state }), [today, workouts, plan, state]);
  return { period: useMemo(() => pickPeriod(options, id), [options, id]), options, choose };
}

/** What more than one view of Progress works with. Worked out again only when something changed. */
export interface ProgressData {
  today: string;
  period: Period;
  workouts: Workout[];
  plan?: Plan;
  state?: PlanState;
  firstDay: string | null;
  weeks: TrainingWeek[];
  /** Null when the plan was in use for too little of the period to compare with. */
  comparison: PlanComparison | null;
  lifts: LiftHistory[];
}

export function useProgressData(): ProgressData {
  const workouts = useStore((s) => s.workouts);
  const plan = useStore((s) => s.plans.find((p) => p.id === s.activePlanId));
  const state = useStore((s) => s.planState[s.activePlanId]);
  const { find } = useExerciseLookup();
  const { period } = usePeriod();
  const firstDay = useMemo(() => firstSessionDay(workouts), [workouts]);
  const weeks = useMemo(() => trainingWeeks({ period, workouts, plan, state }), [period, workouts, plan, state]);
  const comparison = useMemo(() => planComparison(weeks, period, firstDay), [weeks, period, firstDay]);
  const lifts = useMemo(() => liftHistories(workouts, find), [workouts, find]);
  return { today: period.to, period, workouts, plan, state, firstDay, weeks, comparison, lifts };
}
