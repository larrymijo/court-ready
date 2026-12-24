import { describe, expect, it } from '@jest/globals';

import { COURT_READY_PLAN as PLAN } from '@/data/plan-templates/court-ready';
import { at, exercise, gym, sport } from '@/lib/__fixtures__/training';
import { findExercise } from '@/lib/exerciseCatalog';
import { liftHistories, liftTrend, type LiftTrend } from '@/lib/statsLifts';
import { changePct, keyLift, lighterWeeksText, offPlanText, periodTotals, trainingMinutes, volumeShort } from '@/lib/statsOverview';
import type { MuscleStat } from '@/lib/statsMuscles';
import type { TrainingWeek } from '@/lib/statsWeeks';
import type { Workout } from '@/lib/types';

const find = (id: string) => findExercise(id);
const range = { from: '2026-12-07', to: '2026-12-13' };
const totals = (workouts: Workout[]) => periodTotals(workouts, range, liftHistories(workouts, find));

/** The same workout with the rest after each set, in seconds. */
function rested(w: Workout, seconds: (number | undefined)[]): Workout {
  let i = 0;
  return { ...w, exercises: w.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, restSec: seconds[i++] })) })) };
}

describe('periodTotals', () => {
  it('adds up gym and sport, and counts sets, kilos and rest from gym only', () => {
    const before = gym('2026-11-30', [exercise('incline', [[22, 8]])]);
    const a = rested(gym('2026-12-07', [exercise('incline', [[22, 10], [22, 9]]), exercise('curl', [[12, 10]])]), [150, 130, undefined]);
    const b = { ...gym('2026-12-09', [exercise('c_er', [[null, 15]]), exercise('curl', [[12, 11]])]), finishedAt: at('2026-12-09', 12, 40) };
    const c = sport('2026-12-10', 'volleyball', { minutes: 90 });
    expect(totals([c, b, a, before])).toEqual({
      sessions: 3,
      sets: 4, // the care drill isn't a hard set
      volume: 22 * 19 + 12 * 21,
      records: 2,
      minutes: 60 + 40 + 90,
      gymMinutes: 50,
      restSec: 140,
    });
  });

  it('has no averages without gym workouts or timed rests', () => {
    expect(totals([])).toEqual({ sessions: 0, sets: 0, volume: 0, records: 0, minutes: 0, gymMinutes: null, restSec: null });
    expect(totals([gym('2026-12-07', [exercise('curl', [[12, 10]])])]).restSec).toBeNull();
  });

  it("doesn't take a long absence for a rest", () => {
    expect(totals([rested(gym('2026-12-07', [exercise('curl', [[12, 10], [12, 10]])]), [90, 700])]).restSec).toBe(90);
  });
});

describe('trainingMinutes', () => {
  it('ends a workout that was left open at its last set', () => {
    const w = { ...gym('2026-12-07', [exercise('curl', [[12, 10], [12, 9]])]), finishedAt: at('2026-12-08', 8) };
    expect(trainingMinutes(w)).toBeNull();
    w.exercises[0].sets[0].doneAt = at('2026-12-07', 12, 20);
    w.exercises[0].sets[1].doneAt = at('2026-12-07', 12, 45);
    expect(trainingMinutes(w)).toBe(45);
    expect(trainingMinutes({ ...w, finishedAt: at('2026-12-07', 13, 5) })).toBe(65);
    expect(totals([w])).toMatchObject({ minutes: 45, gymMinutes: 45 });
  });

  it('takes the logged minutes of a sport session', () => {
    expect(trainingMinutes(sport('2026-12-07', 'volleyball', { minutes: 95 }))).toBe(95);
  });
});

describe('compared with before', () => {
  it('gives the change in whole percents', () => {
    expect([changePct(254, 206), changePct(92, 100), changePct(100, 100), changePct(5, 0)]).toEqual(['+23%', '−8%', 'same', null]);
  });

  it('writes kilos short enough for a tile', () => {
    expect([0, 640, 999.6, 8420, 9949, 9960, 74_843, 999_600, 1_249_800].map(volumeShort)).toEqual([
      '0 kg', '640 kg', '1.0 t', '8.4 t', '9.9 t', '10 t', '75 t', '1.0k t', '1.2k t',
    ]);
  });
});

describe('texts about the weeks and the plan', () => {
  const week = (monday: string, lighter: boolean) => ({ monday, lighter, days: [{ date: monday }] }) as unknown as TrainingWeek;
  it('names the lighter weeks', () => {
    const today = '2026-12-13';
    expect(lighterWeeksText([week('2026-11-16', false)], today)).toBe('');
    expect(lighterWeeksText([week('2026-11-23', true)], today)).toBe('The week of 23 Nov was a lighter week.');
    expect(lighterWeeksText([week('2026-10-19', true), week('2026-11-23', true)], today)).toBe('The weeks of 19 Oct and 23 Nov were lighter weeks.');
    expect(lighterWeeksText(['2026-09-07', '2026-10-19', '2026-11-23'].map((d) => week(d, true)), today)).toBe('3 of the weeks were lighter weeks.');
    expect(lighterWeeksText([week(today, true)], today)).toBe('This is a lighter week.');
  });

  const stat = (muscle: string, flag: 'below' | 'above' | null, planPerWeek = 5) => ({ muscle, flag, planPerWeek }) as MuscleStat;
  it('names the muscles that are off the plan', () => {
    const legs = ['hamstrings', 'quads', 'glutes', 'calves'].map((m) => stat(m, 'below'));
    const list = [stat('chest', null), stat('triceps', 'above'), ...legs, stat('core', 'below'), stat('adductors', null, 0)];
    expect(offPlanText(list, 'below')).toBe('Hamstrings, quads, glutes, calves and core are below plan.');
    expect(offPlanText(list, 'below', true)).toBe('Legs and core are below plan.');
    expect(offPlanText(list, 'above', true)).toBe('Triceps are above plan.');
    expect(offPlanText([stat('core', 'below'), stat('quads', null)], 'below', true)).toBe('Core is below plan.');
    expect(offPlanText([stat('quads', 'below'), stat('calves', null)], 'below', true)).toBe('Quads are below plan.');
    expect(offPlanText([stat('core', null)], 'below')).toBe('');
  });
});

describe('keyLift', () => {
  const twice = (id: string, times = 2): Workout[] => Array.from({ length: times }, (_, i) => gym(`2026-12-0${i + 1}`, [exercise(id, [[20, 8 + i]])]));
  const trends = (workouts: Workout[]) =>
    liftHistories(workouts, find).flatMap((l) => liftTrend(l, { from: '2026-12-01', to: '2026-12-31' }) ?? []) as LiftTrend[];

  it("is the plan's first main lift that can be compared", () => {
    expect(keyLift(PLAN, trends([...twice('curl', 4), ...twice('csrow'), ...twice('incline')]))?.id).toBe('incline');
    expect(keyLift(PLAN, trends([...twice('curl', 4), ...twice('csrow')]))?.id).toBe('csrow');
  });

  it('is another lift of the plan, or else the one trained most', () => {
    expect(keyLift(PLAN, trends([...twice('benchpress', 4), ...twice('curl')]))?.id).toBe('curl');
    expect(keyLift(PLAN, trends([...twice('benchpress', 4), ...twice('backsquat')]))?.id).toBe('benchpress');
    expect(keyLift(undefined, trends(twice('benchpress')))?.id).toBe('benchpress');
    expect(keyLift(PLAN, trends([gym('2026-12-01', [exercise('incline', [[20, 8]])])]))).toBeNull();
  });
});
