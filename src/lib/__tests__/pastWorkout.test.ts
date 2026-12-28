import { describe, expect, it } from '@jest/globals';

import { examplePlan } from '@/data/plan-templates';
import { exercise, gym } from '@/lib/__fixtures__/training';
import { oftenDone } from '@/lib/browseExercises';
import { getExercise } from '@/lib/exerciseCatalog';
import { guessPastWorkout } from '@/lib/pastWorkout';
import type { Workout } from '@/lib/types';

const plan = examplePlan('court-ready')!;
const at = (iso: string) => new Date(iso).getTime();
/** A workout of Court-Ready with 50 minutes from this moment on. */
const done = (sessionId: string, iso: string): Workout => ({
  ...gym(iso.slice(0, 10), []), planId: 'court-ready', sessionId, startedAt: at(iso), finishedAt: at(iso) + 50 * 60_000,
});

// Court-Ready: Upper A on Monday, Lower on Wednesday, Upper B on Saturday, and an optional Bonus.
describe('what a past workout starts with', () => {
  it('is the last planned gym day that has no workout, at the usual time and length', () => {
    const workouts = [done('uppera', '2026-12-28T17:32:00'), done('lower', '2026-12-23T18:00:00'), done('uppera', '2026-12-21T17:00:00')];
    // Tuesday the 29th: Saturday's Upper B is missing.
    expect(guessPastWorkout(plan, workouts, '2026-12-29')).toEqual({ startedAt: at('2026-12-26T17:30:00'), minutes: 50, workoutId: 'upperb' });
  });

  it('is yesterday when nothing is missing', () => {
    const workouts = [done('uppera', '2026-12-28T17:00:00'), done('upperb', '2026-12-26T10:00:00'), done('lower', '2026-12-23T18:00:00')];
    expect(guessPastWorkout(plan, workouts, '2026-12-29')).toMatchObject({ startedAt: at('2026-12-28T17:00:00'), workoutId: 'uppera' });
  });

  it('has a sensible time without any history, and no workout in a plan without gym days', () => {
    expect(guessPastWorkout(plan, [], '2026-12-29')).toEqual({ startedAt: at('2026-12-28T18:00:00'), minutes: 60, workoutId: 'uppera' });
    const empty = { ...plan, workouts: [], week: plan.week.map(() => ({ sessions: [] })) };
    expect(guessPastWorkout(empty, [], '2026-12-29')).toEqual({ startedAt: at('2026-12-28T18:00:00'), minutes: 60 });
  });
});

describe('what is done often', () => {
  const byId = new Map(['curl', 'incline', 'pushdown', 'csrow'].map((id) => [id, getExercise(id)]));
  const now = at('2026-12-28T12:00:00');

  it('counts workouts, not sets, of the last 90 days', () => {
    const list = [
      gym('2026-12-26', [exercise('incline', [[22, 8]]), exercise('curl', [[10, 10], [10, 10], [10, 10]])]),
      gym('2026-12-21', [exercise('incline', [[22, 8]]), exercise('missing', [[1, 1]])]),
      gym('2026-08-01', [exercise('csrow', [[20, 8]])]),
    ];
    expect(oftenDone(list, byId, now).map((e) => e.id)).toEqual(['incline', 'curl']);
    expect(oftenDone([], byId, now)).toEqual([]);
  });
});
