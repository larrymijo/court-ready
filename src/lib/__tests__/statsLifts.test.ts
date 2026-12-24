import { describe, expect, it } from '@jest/globals';

import { exercise, gym, sport } from '@/lib/__fixtures__/training';
import { findExercise, getExercise } from '@/lib/exerciseCatalog';
import {
  bestSetChange,
  bestSetText,
  liftHistories,
  liftHistory,
  liftTrend,
  maxText,
  oftenText,
  pctText,
  rankLifts,
  recordCount,
  recordGroups,
  sessionLine,
  wholePct,
} from '@/lib/statsLifts';
import type { Workout } from '@/lib/types';

const find = (id: string) => findExercise(id);
const ALL = { from: '2026-01-01', to: '2026-12-31' };
const of = (workouts: Workout[], id: string) => liftHistories(workouts, find).find((l) => l.id === id)!;

describe('liftHistories', () => {
  it('takes one point per session from its best set, oldest first', () => {
    const lift = of([gym('2026-12-07', [exercise('incline', [[24, 8], [24, 7]])]), gym('2026-11-30', [exercise('incline', [[22, 10], [20, 14]])])], 'incline');
    expect(lift.measure).toBe('max');
    expect(lift.sessions.map((s) => s.day)).toEqual(['2026-11-30', '2026-12-07']);
    // 22 × 10 is 29.3, 20 × 14 is 29.3 too; the first one is kept. 24 × 8 is 30.4.
    expect(lift.sessions.map((s) => maxText(s.score))).toEqual(['29.3 kg', '30.4 kg']);
    expect(lift.sessions[1]).toMatchObject({ best: { weight: 24, reps: 8 }, topWeight: 24, topReps: 8, volume: 24 * 15, record: true, light: false });
    expect(lift.sessions[0].record).toBe(false);
  });

  it('counts only working sets that were done, and joins an exercise that is in a workout twice', () => {
    const w = gym('2026-12-07', [exercise('incline', [[22, 8]], { pain: 2 }), exercise('incline', [[22, 9]], { pain: 1 })]);
    w.exercises[0].sets.push({ id: 'wu', type: 'warmup', weight: 60, reps: 5, rir: null, done: true });
    w.exercises[0].sets.push({ id: 'open', type: 'normal', weight: 60, reps: 5, rir: null, done: false });
    const [session] = of([w], 'incline').sessions;
    expect(session.sets).toHaveLength(2);
    expect(session).toMatchObject({ topWeight: 22, topReps: 9, volume: 22 * 17, pain: 2 });
  });

  it('leaves out care drills, sport, unknown exercises and workouts in progress', () => {
    const workouts = [
      gym('2026-12-07', [exercise('c_er', [[null, 15]]), exercise('gone', [[20, 10]]), exercise('curl', [[12, 10]])]),
      sport('2026-12-08', 'volleyball'),
      { ...gym('2026-12-09', [exercise('incline', [[22, 8]])]), finishedAt: undefined },
    ];
    expect(liftHistories(workouts, find).map((l) => l.id)).toEqual(['curl']);
  });

  it('marks lighter weeks and game mode', () => {
    const lift = of([gym('2026-12-07', [exercise('incline', [[22, 8]])], { phase: 'deload' }), gym('2026-12-14', [exercise('incline', [[22, 8]])], { gameMode: true }), gym('2026-12-21', [exercise('incline', [[22, 8]])], { phase: 'push' })], 'incline');
    expect(lift.sessions.map((s) => s.light)).toEqual([true, true, false]);
  });

  it('reads an exercise the app only knows from old workouts', () => {
    const def = getExercise('gone');
    const lift = liftHistory(def, [gym('2026-12-07', [exercise('gone', [[20, 10]]), exercise('curl', [[12, 10]])])]);
    expect(lift.sessions).toHaveLength(1);
    expect(lift.sessions[0].topWeight).toBe(20);
    expect(liftHistory(getExercise('c_er'), [gym('2026-12-07', [exercise('c_er', [[null, 15]])])]).sessions).toHaveLength(1);
    expect(liftHistory(getExercise('curl'), []).sessions).toEqual([]);
  });
});

describe('records', () => {
  it('is a new best estimated max, counted once per lift and workout', () => {
    const workouts = [
      gym('2026-11-02', [exercise('incline', [[22, 8]])]),
      gym('2026-11-09', [exercise('incline', [[22, 9], [22, 10]]), exercise('curl', [[12, 10]])]),
      // Heavier, but a lower estimate: no record. The same estimate again is none either.
      gym('2026-11-16', [exercise('incline', [[24, 5]]), exercise('curl', [[12, 11]])]),
      gym('2026-11-23', [exercise('incline', [[22, 10]])]),
    ];
    const lifts = liftHistories(workouts, find);
    expect(recordCount(lifts, ALL)).toBe(2);
    expect(recordCount(lifts, { from: '2026-11-16', to: '2026-11-30' })).toBe(1);
    expect(recordGroups(lifts, ALL).map((g) => [g.workoutId, g.records.map((r) => bestSetText(r.def, r.best))])).toEqual([
      [workouts[2].id, ['12 kg × 11']],
      [workouts[1].id, ['22 kg × 10']],
    ]);
  });

  it('is a new best number of reps where no weight is logged', () => {
    const lift = of([6, 7, 7, 9, 8].map((reps, i) => gym(`2026-11-0${i + 1}`, [exercise('pullup', [[null, reps]])])), 'pullup');
    expect(lift.measure).toBe('best');
    expect(lift.sessions.map((s) => s.record)).toEqual([false, true, false, true, false]);
    const pushups = of([8, 10].map((reps, i) => gym(`2026-11-0${i + 1}`, [exercise('pushup', [[null, reps]])])), 'pushup');
    expect(pushups.sessions[1].record).toBe(true);
  });

  it('goes on when a pull-up gets its first belt weight', () => {
    const sets: [number | null, number][] = [[null, 10], [2.5, 7], [2.5, 10], [5, 8], [null, 10]];
    const lift = of(sets.map((s, i) => gym(`2026-11-0${i + 1}`, [exercise('pullup', [s])])), 'pullup');
    expect(lift.measure).toBe('best');
    expect(lift.sessions.map((s) => s.record)).toEqual([false, false, true, false, false]);
  });

  it('is the heavier, then the longer walk for a carry', () => {
    const lift = of([[24, 2], [24, 3], [28, 1]].map((s, i) => gym(`2026-11-0${i + 1}`, [exercise('farmers_walk', [s as [number, number]])])), 'farmers_walk');
    expect(lift.measure).toBe('best');
    expect(lift.sessions.map((s) => s.record)).toEqual([false, true, true]);
  });
});

describe('liftTrend and rankLifts', () => {
  const session = (day: string, id: string, weight: number | null, reps: number, extra: Partial<Workout> = {}) =>
    gym(day, [exercise(id, [[weight, reps]])], extra);

  it('compares the first and the latest session of the period', () => {
    const lift = of([session('2026-10-26', 'incline', 20, 8), session('2026-11-16', 'incline', 22, 9), session('2026-11-30', 'incline', 22, 7), session('2026-12-07', 'incline', 24, 8)], 'incline');
    const trend = liftTrend(lift, { from: '2026-11-16', to: '2026-12-13' })!;
    expect(trend.sessions).toHaveLength(3);
    expect([maxText(trend.first.score), maxText(trend.last.score)]).toEqual(['28.6 kg', '30.4 kg']);
    expect(trend.change).toBeCloseTo(1.8);
    expect(trend.pct).toBeCloseTo(6.29, 1);
  });

  it('leaves lighter sessions out of the comparison, but keeps them in the line', () => {
    const lift = of([session('2026-11-16', 'incline', 22, 9), session('2026-11-30', 'incline', 24, 8), session('2026-12-07', 'incline', 22, 5, { phase: 'deload' })], 'incline');
    const trend = liftTrend(lift, ALL)!;
    expect(trend.last.day).toBe('2026-11-30');
    expect(trend.sessions).toHaveLength(3);
    expect(liftTrend(of([session('2026-11-16', 'incline', 22, 9), session('2026-12-07', 'incline', 22, 5, { phase: 'deload' })], 'incline'), ALL)).toBeNull();
  });

  it('ranks by percent, and keeps apart what did not gain, what has no max, and what was done once', () => {
    const workouts = [
      session('2026-11-16', 'incline', 22, 9), session('2026-12-07', 'incline', 24, 8), // +6%
      session('2026-11-17', 'curl', 12, 10), session('2026-12-08', 'curl', 14, 10), // +17%
      session('2026-11-18', 'facepull', 20, 15), session('2026-12-09', 'facepull', 20, 15), // 0%
      session('2026-11-19', 'legpress', 150, 10), session('2026-12-10', 'legpress', 140, 10), // −7%
      session('2026-11-20', 'pullup', null, 6), session('2026-12-11', 'pullup', null, 9),
      session('2026-11-21', 'pushup', null, 12), session('2026-12-12', 'pushup', null, 12),
      session('2026-11-22', 'calf', 90, 10),
      session('2026-08-03', 'rdl', 70, 10),
    ];
    const ranking = rankLifts(liftHistories(workouts, find), { from: '2026-11-16', to: '2026-12-13' });
    expect(ranking.up.map((t) => [t.id, wholePct(t.pct)])).toEqual([['curl', 17], ['incline', 6]]);
    expect(ranking.flat.map((t) => [t.id, wholePct(t.pct)])).toEqual([['facepull', 0], ['legpress', -7]]);
    expect(ranking.best.map((t) => [t.id, bestSetChange(t.first.best, t.last.best)])).toEqual([['pullup', '+3 reps'], ['pushup', 'same']]);
    expect(ranking.tooFew).toBe(1);
  });

  it('calls a lift stronger only when the screen shows it: half a percent is rounded up', () => {
    expect([0.4, 0.5, 12.5, -0.4, -0.5, -7.2].map(wholePct)).toEqual([0, 1, 13, 0, -1, -7]);
    expect(Object.is(wholePct(-0.2), 0)).toBe(true);
    expect([16.1, 0.2, -0.2, -4.9].map(pctText)).toEqual(['+16%', '0%', '0%', '−5%']);
  });
});

describe('a session in words', () => {
  const session = (extra: { rir?: number; restSec?: number }[], today = '2026-12-13') => {
    const w = gym('2026-12-07', [exercise('incline', extra.map(() => [22, 8]))], { name: 'Upper A' });
    w.exercises[0].sets = w.exercises[0].sets.map((s, i) => ({ ...s, ...extra[i] }));
    return sessionLine(of([w], 'incline').sessions[0], today);
  };
  it('gives the day with effort and rest, or else the workout', () => {
    expect(session([{ rir: 2, restSec: 150 }, { rir: 1, restSec: 130 }, { rir: 1 }])).toBe('Mon 7 Dec · RIR 1–2 · rest 2:20');
    expect(session([{ rir: 3 }, { rir: 3 }])).toBe('Mon 7 Dec · RIR 3');
    expect(session([{}])).toBe('Mon 7 Dec · Upper A');
    expect(session([{}], '2027-12-13')).toBe('Mon 7 Dec 2026 · Upper A');
  });

  it('says how often a lift was done', () => {
    expect([[9, 9], [8, 4], [6, 4], [1, 4], [2, 0.5]].map(([n, weeks]) => oftenText(n, weeks))).toEqual([
      'once a week', 'twice a week', '1.5 a week', '0.3 a week', 'twice a week',
    ]);
  });
});

describe('best sets in words', () => {
  const pullup = getExercise('pullup');
  it('shows weight only when there was some', () => {
    expect(bestSetText(pullup, { weight: 0, reps: 9 })).toBe('9 reps');
    expect(bestSetText(pullup, { weight: 0, reps: 1 })).toBe('1 rep');
    expect(bestSetText(pullup, { weight: 2.5, reps: 6 })).toBe('+2.5 kg × 6');
    expect(bestSetText(getExercise('farmers_walk'), { weight: 24, reps: 2 })).toBe('24 kg × 2');
    expect(bestSetText(getExercise('pushup'), { weight: 0, reps: 11 })).toBe('11 reps');
  });

  it('says what changed, the weight first', () => {
    expect(bestSetChange({ weight: 0, reps: 10 }, { weight: 2.5, reps: 7 })).toBe('+2.5 kg');
    expect(bestSetChange({ weight: 5, reps: 8 }, { weight: 2.5, reps: 8 })).toBe('−2.5 kg');
    expect(bestSetChange({ weight: 0, reps: 9 }, { weight: 0, reps: 8 })).toBe('−1 rep');
  });
});
