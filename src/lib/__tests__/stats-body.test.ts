import { describe, expect, it } from '@jest/globals';
import { EXERCISE_BY_ID } from '@/data/exercises';
import { exercise, gym } from '@/lib/__fixtures__/training';
import { weeklyAdvice } from '@/lib/body';
import { addDaysISO, daysBetween, mondayOfISO } from '@/lib/dates';
import { weightRate } from '@/lib/dayLog';
import {
  formatChange,
  formatClock,
  formatDuration,
  formatElapsed,
  formatSet,
  parseNumber,
  plural,
  setLabels,
} from '@/lib/format';
import { detectPRs, e1rm, exerciseBests, exerciseSeries, hardSetCount, muscleSets, weekSummary, workoutSetCount, workoutVolume } from '@/lib/stats';
import type { DayLog, Workout } from '@/lib/types';

const get = (id: string) => EXERCISE_BY_ID[id];

function w(id: string, startedAt: number, exerciseId: string, sets: [number, number][]): Workout {
  return {
    id,
    name: 'x',
    startedAt,
    finishedAt: startedAt + 1,
    exercises: [
      {
        id: `${id}e`,
        exerciseId,
        restSec: 90,
        pain: null,
        note: '',
        sets: sets.map(([weight, reps], i) => ({ id: `${id}${i}`, type: 'normal', weight, reps, rir: null, done: true })),
      },
    ],
  };
}

describe('stats', () => {
  it('estimates 1RM with Epley', () => {
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(100, 10)).toBeCloseTo(133.33, 1);
    expect(e1rm(0, 10)).toBe(0);
  });

  it('counts volume and sets from working sets only', () => {
    const x = w('a', 1, 'incline', [[20, 10], [20, 8]]);
    x.exercises[0].sets.push({ id: 'wu', type: 'warmup', weight: 10, reps: 10, rir: null, done: true });
    expect(workoutVolume(x)).toBe(360);
    expect(workoutSetCount(x)).toBe(2);
  });

  it('detects weight, e1RM and volume PRs but not on the first session', () => {
    const first = w('a', 1000, 'incline', [[20, 10]]);
    expect(detectPRs(first, [], get)).toEqual([]);
    const second = w('b', 2000, 'incline', [[22, 8]]);
    const kinds = detectPRs(second, [first], get).map((p) => p.kind);
    expect(kinds).toContain('weight');
    expect(kinds).toContain('e1rm');
    expect(kinds).not.toContain('volume'); // 176 < 200
  });

  it('builds an exercise series oldest first', () => {
    const s = exerciseSeries('incline', [w('b', 2000, 'incline', [[22, 8]]), w('a', 1000, 'incline', [[20, 10]])]);
    expect(s.map((p) => p.topWeight)).toEqual([20, 22]);
  });

  it('keeps measured carry records and skips the one-rep max estimate', () => {
    const first = w('a', 1000, 'farmers_walk', [[20, 2]]);
    const second = w('b', 2000, 'farmers_walk', [[24, 3]]);
    const workouts = [second, first];
    expect(detectPRs(second, [first], get).map((pr) => pr.kind)).toEqual(['weight', 'volume']);
    expect(exerciseBests('farmers_walk', workouts).e1rm).toBeUndefined();
    expect(exerciseSeries('farmers_walk', workouts)[1]).toMatchObject({ topWeight: 24, bestE1rm: 0 });
  });

  it('gives pull-ups without weight a record at the end of the workout too', () => {
    const before = [gym('2026-11-01', [exercise('pullup', [[null, 8]])])];
    expect(detectPRs(gym('2026-11-08', [exercise('pullup', [[null, 9], [null, 7]])]), before, get)).toEqual([
      { exerciseId: 'pullup', kind: 'reps', value: 9, weight: 0, reps: 9 },
    ]);
    expect(detectPRs(gym('2026-11-08', [exercise('pullup', [[null, 8]])]), before, get)).toEqual([]);
    // The first belt weight is judged as weight, and body weight again later by its reps.
    const belt = gym('2026-11-15', [exercise('pullup', [[2.5, 8]])]);
    expect(detectPRs(belt, before, get).map((p) => p.kind)).toEqual(['weight', 'e1rm', 'volume']);
    expect(detectPRs(gym('2026-11-22', [exercise('pullup', [[null, 10]])]), [belt, ...before], get).map((p) => p.kind)).toEqual(['reps']);
    // A weight that was forgotten once is not a record in reps.
    expect(detectPRs(gym('2026-11-22', [exercise('incline', [[null, 20]])]), [gym('2026-11-01', [exercise('incline', [[22, 8]])])], get)).toEqual([]);
  });

  it('leaves care drills out of the hard sets', () => {
    const w = gym('2026-12-07', [exercise('c_er', [[null, 15], [null, 15]]), exercise('curl', [[12, 10]]), exercise('custom_x', [[10, 10]])]);
    expect(workoutSetCount(w)).toBe(4);
    expect(hardSetCount(w)).toBe(2);
    expect(weekSummary([w], '2026-12-07').sets).toBe(2);
  });

  it('counts hard sets per muscle (helpers count half)', () => {
    const sets = muscleSets([w('a', 1, 'incline', [[20, 10], [20, 10]])], get);
    expect(sets.chest).toBe(2);
    expect(sets.triceps).toBe(1);
  });
});

describe('the weekly check-in of the food plan', () => {
  const TODAY = '2026-10-28';
  /** Weigh-ins on every other morning of the last weeks: one number per week, the latest first. */
  const weeks = (...kg: number[]): DayLog[] =>
    kg.flatMap((weight, n) => [0, 2, 4, 6].map((d) => ({ date: addDaysISO(TODAY, -7 * n - d), weight }))).sort((a, b) => a.date.localeCompare(b.date));
  const withWaist = (logs: DayLog[], date: string, waist: number) => logs.map((d) => (d.date === date ? { ...d, waist } : d));

  it('says “perfect” for a 0.5–1 kg weekly drop, with the number of the weekly rate', () => {
    const logs = weeks(79.2, 80);
    const advice = weeklyAdvice(logs, TODAY);
    expect(advice).toMatchObject({ tone: 'ok', title: 'Down 0.8 kg in a week', detail: 'Perfect: change nothing.' });
    expect(advice!.change).toBeCloseTo(weightRate(logs, TODAY)!.kg);
  });

  it('flags a fast loss', () => {
    expect(weeklyAdvice(weeks(78.5, 80), TODAY)).toMatchObject({ tone: 'warn', title: 'Down 1.5 kg in a week' });
  });

  it('changes nothing after one flat week, or two', () => {
    for (const logs of [weeks(80, 80), weeks(80, 80, 80), weeks(80, 80, 80.7, 81.4)]) {
      expect(weeklyAdvice(logs, TODAY)).toMatchObject({ tone: 'info', title: 'Same weight as a week ago', detail: 'One week says little. Change nothing yet.' });
    }
    expect(weeklyAdvice(weeks(80.4, 80), TODAY)).toMatchObject({ tone: 'info', title: 'Up 0.4 kg in a week' });
  });

  it('says to eat less after three flat weeks, as the guide does', () => {
    expect(weeklyAdvice(weeks(80, 80, 80, 80), TODAY)).toMatchObject({ tone: 'warn', title: 'Same weight for 3 weeks' });
    expect(weeklyAdvice(weeks(79.9, 80, 80.2, 80.4), TODAY)).toMatchObject({ tone: 'warn', title: 'Down only 0.5 kg in 3 weeks' });
    expect(weeklyAdvice(weeks(80.6, 80.4, 80.2, 80), TODAY)).toMatchObject({ tone: 'warn', title: 'Up 0.6 kg in 3 weeks' });
    expect(weeklyAdvice(weeks(80, 80, 80, 80), TODAY)?.detail).toContain('cut 150 kcal');
  });

  it('does not judge a week by one or two mornings', () => {
    const single = [{ date: addDaysISO(TODAY, -7), weight: 80 }, { date: TODAY, weight: 79 }];
    expect(weeklyAdvice(single, TODAY)).toMatchObject({ tone: 'info', title: 'Weigh in more often' });
    expect(weeklyAdvice([{ date: TODAY, weight: 80 }], TODAY)).toBeNull();
    expect(weeklyAdvice(weeks(80, 80), '2026-11-20')).toBeNull();
  });

  it('praises a smaller waist at the same weight, when the tape can tell', () => {
    const logs = weeks(80, 80, 80, 80);
    const measured = (before: number, now: number) => weeklyAdvice(withWaist(withWaist(logs, addDaysISO(TODAY, -14), before), TODAY, now), TODAY)?.title;
    expect(measured(92, 91)).toBe('Same weight, smaller waist');
    expect(measured(92, 91.5)).toBe('Same weight, smaller waist');
    expect(measured(90, 89.9)).toBe('Same weight for 3 weeks');
    expect(measured(92, 92)).toBe('Same weight for 3 weeks');
    // A waist from long ago is no news.
    expect(weeklyAdvice([{ date: '2026-08-01', waist: 95 }, { date: '2026-09-01', waist: 91 }, ...logs], TODAY)?.title).toBe('Same weight for 3 weeks');
  });
});

describe('dates and format', () => {
  it('handles weeks and day differences across DST', () => {
    expect(mondayOfISO('2026-10-11')).toBe('2026-10-05');
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
  });

  it('formats clocks, durations and parses decimal commas', () => {
    expect(formatClock(65)).toBe('1:05');
    expect(formatDuration(62 * 60000)).toBe('1h 02m');
    expect(formatElapsed(3725_000)).toBe('1:02:05');
    expect(parseNumber('22,5')).toBe(22.5);
    expect(parseNumber('')).toBeNull();
  });

  it('formats sets for weighted, bodyweight and reps-only exercises', () => {
    const db = { tracking: 'weight_reps' as const, equipment: 'dumbbell' };
    const bw = { tracking: 'weight_reps' as const, equipment: 'bodyweight' };
    expect(formatSet(db, 22.5, 10)).toBe('22.5 kg × 10');
    expect(formatSet(db, 22.5, 10, true)).toBe('22.5 × 10');
    expect(formatSet(bw, null, 7)).toBe('BW × 7');
    expect(formatSet(bw, 2.5, 7)).toBe('+2.5 kg × 7');
    expect(formatSet({ tracking: 'reps', equipment: 'bodyweight' }, null, 12)).toBe('12 reps');
    expect(formatChange(-0.94)).toBe('−0.9 kg');
    expect(formatChange(0.04)).toBe('0 kg');
    expect(plural(1, 'set')).toBe('1 set');
    expect(plural(3, 'set')).toBe('3 sets');
  });

  it('labels warm-ups W and numbers working sets', () => {
    const t = (type: 'normal' | 'warmup') => ({ type });
    expect(setLabels([t('warmup'), t('warmup'), t('normal'), t('normal'), t('normal')])).toEqual(['W', 'W', '1', '2', '3']);
  });
});

describe('weekly check-in at the start of a week', () => {
  it('is not thrown off by one heavy morning', () => {
    const day = (date: string, weight: number) => ({ date, weight });
    const advice = weeklyAdvice([
      day('2026-09-29', 80), day('2026-09-30', 80), day('2026-10-02', 80), day('2026-10-05', 80),
      day('2026-10-07', 79.3), day('2026-10-09', 79.3), day('2026-10-10', 79.3), day('2026-10-12', 79.9),
    ], '2026-10-12');
    expect(advice).toMatchObject({ tone: 'ok', title: 'Down 0.6 kg in a week' });
  });
});
