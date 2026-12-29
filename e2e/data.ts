// Made-up training, built with the app's own rules. Not anyone's real data.
import { examplePlans } from '@/data/plan-templates';
import { addDaysISO, mondayOfISO, parseISODate, todayISO } from '@/lib/dates';
import { findExercise } from '@/lib/exerciseCatalog';
import { daySessions } from '@/lib/plans';
import { buildSportRecord, insertNewestFirst } from '@/lib/sportSession';
import { detectPRs } from '@/lib/stats';
import type { DayLog, Workout } from '@/lib/types';
import { DATA_VERSION } from '@/store/migrations';
import { buildPlanWorkout } from '@/store/planData';

const HOUR = 3_600_000;

/** What the phone has saved after this many weeks of Court-Ready, as the store writes it. */
export function trainedFor(weeks: number) {
  const plans = examplePlans();
  const plan = plans[0];
  const start = addDaysISO(mondayOfISO(todayISO()), -7 * weeks);
  const state = { start };
  let workouts: Workout[] = [];
  const dayLogs: DayLog[] = [];
  for (let day = 0; day < weeks * 7; day++) {
    const date = addDaysISO(start, day);
    const at = parseISODate(date).getTime() + 17 * HOUR;
    dayLogs.push({ date, weight: 80 - day * 0.02, kcal: 2100, proteinG: 160, steps: 9000, sleepMin: 440, ...(day % 14 === 0 ? { waist: 90 - day * 0.05 } : {}) });
    for (const session of daySessions(plan, day % 7)) {
      if (session.optional) continue;
      if (session.kind === 'sport') {
        const record = buildSportRecord({
          id: `sport-${date}`, sport: session.session.sport, name: session.session.name, startedAt: at, finishedAt: at + 1.5 * HOUR,
          minutes: 80, effort: 6, match: false, warmupDone: true, cooldownDone: true,
          plan: { planId: plan.id, planName: plan.name, sessionId: session.session.id },
        });
        if (record) workouts = insertNewestFirst(workouts, record);
        continue;
      }
      const active = buildPlanWorkout(plan, state, session.workout.id, { history: workouts, today: date, now: at })!;
      active.id = `gym-${date}`;
      let time = at;
      for (const e of active.exercises) {
        for (const s of e.sets) {
          time += 3 * 60_000;
          Object.assign(s, { weight: findExercise(e.exerciseId)!.tracking === 'reps' ? null : (s.weight ?? 20), reps: e.target!.repsMin + (day % 3), rir: 1, done: true, doneAt: time, restSec: 90 });
        }
      }
      const finished: Workout = { ...active, finishedAt: time, warmupDone: true, cooldownDone: true };
      finished.prs = detectPRs(finished, workouts, (id) => findExercise(id));
      workouts = insertNewestFirst(workouts, finished);
    }
  }
  return {
    version: DATA_VERSION,
    state: {
      settings: {
        programStart: start, restTimer: true, vibrate: true, restSound: false, restFullScreen: false, restByExercise: {},
        mealPresets: [{ id: 'm1', name: 'Oats', kcal: 480, proteinG: 38 }], keepAwake: true, lastExportAt: null,
      },
      workouts, active: null as Workout | null, warmupChecked: [], cooldownChecked: [], activeSport: null, dayLogs, body: [], rest: null as { duration: number } | null, plans, planDraft: null,
      customExercises: [], activePlanId: plan.id, planState: { [plan.id]: state },
    },
  };
}

export type Saved = ReturnType<typeof trainedFor>;
