import { describe, expect, it } from '@jest/globals';

import {
  averageOf, bodyEntries, dayLine, dayPatchError, formatSleep, formatWeight, lastWith, readDayLogs, readMealPresets, weightChange, weightRate, weightSeries, withDay,
  type DayPatch,
} from '@/lib/dayLog';
import type { DayLog } from '@/lib/types';

describe('readDayLogs', () => {
  it('sorts by date and joins two entries for one day, the later one first', () => {
    expect(readDayLogs([{ date: '2026-12-02', weight: 80 }, { date: '2026-12-01', weight: 79 }, { date: '2026-12-02', weight: 81, waist: 85 }])).toEqual([
      { date: '2026-12-01', weight: 79 }, { date: '2026-12-02', weight: 81, waist: 85 },
    ]);
    expect(readDayLogs([{ date: '2026-12-02', weight: 80 }, { date: '2026-12-02', weight: 'x', kcal: 100 }])).toEqual([
      { date: '2026-12-02', weight: 80, kcal: 100 },
    ]);
  });

  it('keeps odd numbers that were typed once: they are the owner’s to correct', () => {
    const odd = [{ date: '2026-12-01', weight: 7.95 }, { date: '2026-12-02', waist: 850 }, { date: '2026-12-03', weight: 0 }];
    expect(readDayLogs(odd)).toEqual(odd);
  });

  it('survives junk', () => {
    for (const junk of [undefined, null, 'x', 3, {}]) expect(readDayLogs(junk)).toEqual([]);
    expect(readDayLogs([[], { date: 5 }, { date: '2026-12-01' }, { date: '2026-12-01', rested: 2.5, steps: -4, kcal: NaN }])).toEqual([]);
  });

  it('keeps fields it does not know', () => {
    expect(readDayLogs([{ date: '2026-12-01', weight: 80, mood: 'good' }])).toEqual([{ date: '2026-12-01', weight: 80, mood: 'good' }]);
  });
});

it('changes one day without touching the list it was given', () => {
  const logs: DayLog[] = [{ date: '2026-12-01', weight: 80 }];
  expect(withDay(logs, '2026-12-01', { weight: null, steps: 0 })).toEqual([{ date: '2026-12-01', steps: 0 }]);
  expect(logs).toEqual([{ date: '2026-12-01', weight: 80 }]);
});

it('gives the old weigh-in list only days with a weight or a waist', () => {
  expect(bodyEntries([{ date: '2026-12-01', kcal: 1 }, { date: '2026-12-02', waist: 85, kcal: 1 }, { date: '2026-12-03', weight: 80 }])).toEqual([
    { date: '2026-12-02', waist: 85 }, { date: '2026-12-03', weight: 80 },
  ]);
});

it('keeps meals with a name and at least one number', () => {
  expect(readMealPresets([
    { id: '1', name: ' Oats ', kcal: 480, proteinG: 38 }, { id: '1', name: 'Twice', kcal: 1 }, { id: '2', name: 'Shake', kcal: '1', proteinG: 25 },
    { id: '3', name: '', kcal: 1 }, { id: '4', name: 'Nothing' }, { name: 'No id', kcal: 1 }, null,
  ])).toEqual([{ id: '1', name: 'Oats', kcal: 480, proteinG: 38 }, { id: '2', name: 'Shake', proteinG: 25 }]);
  expect(readMealPresets('x')).toEqual([]);
});

describe('what can be typed', () => {
  it.each<[DayPatch, string | null]>([
    [{ weight: 79.4, waist: 85, kcal: 0, proteinG: 165, steps: 12000, sleepMin: 440, rested: 5 }, null],
    [{ weight: 7.95 }, 'Weight must be from 30 to 250 kg.'],
    [{ waist: 850 }, 'Waist must be from 40 to 200 cm.'],
    [{ kcal: 21000 }, 'Calories must be from 0 to 15,000 kcal.'],
    [{ proteinG: 1650 }, 'Protein must be from 0 to 600 g.'],
    [{ steps: 640000 }, 'Steps must be from 0 to 100,000.'],
    [{ sleepMin: 1500 }, 'Sleep must be 24 hours or less.'],
    [{ weight: null, steps: null }, null],
  ])('%j', (patch, error) => {
    expect(dayPatchError(patch)).toBe(error);
  });
});

describe('averages', () => {
  const logs: DayLog[] = [
    { date: '2026-12-01', weight: 80, kcal: 2000 },
    { date: '2026-12-04', weight: 79.4 },
    { date: '2026-12-08', weight: 79.2, kcal: 2200 },
    { date: '2026-12-14', weight: 78.6, kcal: 1800 },
  ];

  it('takes the seven days that end on a date, and says how many had a value', () => {
    expect(averageOf(logs, 'kcal', '2026-12-08')).toEqual({ value: 2200, count: 1 });
    expect(averageOf(logs, 'kcal', '2026-12-07')).toEqual({ value: 2000, count: 1 });
    expect(averageOf(logs, 'kcal', '2026-12-14')).toEqual({ value: 2000, count: 2 });
    expect(averageOf(logs, 'steps', '2026-12-14')).toBeNull();
    expect(averageOf([], 'kcal', '2026-12-14')).toBeNull();
  });

  it('works across a month and a clock change', () => {
    const october: DayLog[] = [{ date: '2026-10-24', steps: 100 }, { date: '2026-10-25', steps: 200 }, { date: '2026-10-31', steps: 300 }];
    expect(averageOf(october, 'steps', '2026-10-31')).toEqual({ value: 250, count: 2 });
  });

  it('gives every weigh-in its 7-day average', () => {
    expect(weightSeries([...logs, { date: '2026-12-15', kcal: 1 }]).map((p) => [p.date, p.weight, Number(p.average.toFixed(2))])).toEqual([
      ['2026-12-01', 80, 80], ['2026-12-04', 79.4, 79.7], ['2026-12-08', 79.2, 79.3], ['2026-12-14', 78.6, 78.9],
    ]);
  });

  it('compares the 7-day average with a week earlier, and says nothing about an old trend', () => {
    const rate = weightRate(logs, '2026-12-14')!;
    expect(rate.kg).toBeCloseTo(78.9 - 79.7);
    expect(rate.pct).toBeCloseTo((-0.8 / 79.7) * 100);
    expect(weightRate(logs, '2026-12-25')).toBeNull();
    expect(weightRate(logs.slice(0, 1), '2026-12-02')).toBeNull();
  });

  it('gives the change over a period, from its first weigh-in on', () => {
    const weigh = (values: Record<string, number>) => Object.entries(values).map(([date, weight]) => ({ date, weight }));
    const month = weigh({ '2026-11-10': 80, '2026-11-14': 79.6, '2026-11-16': 79.4, '2026-12-08': 78, '2026-12-12': 77.8 });
    // The averages of the seven days up to 16 Nov (79.67) and up to 12 Dec (77.9).
    const change = weightChange(month, { from: '2026-11-16', to: '2026-12-13' })!;
    expect(change.kg).toBeCloseTo(77.9 - 79.6667, 3);
    expect(change).toMatchObject({ from: '2026-11-16', whole: true });
    expect(weightSeries(month).filter((p) => p.date >= '2026-11-16').map((p) => p.average)[0]).toBeCloseTo(79.6667, 3);
  });

  it('takes the first week as a whole when nothing was weighed before it', () => {
    const days = [{ date: '2026-12-01', weight: 80 }, { date: '2026-12-05', weight: 79 }, { date: '2026-12-10', weight: 78.5 }];
    const period = { from: '2026-11-16', to: '2026-12-13' };
    // 1 to 7 Dec (79.5) against 4 to 10 Dec (78.75), and only since 1 Dec.
    expect(weightChange(days, period)).toEqual({ kg: 78.75 - 79.5, from: '2026-12-01', whole: false });
    expect(weightChange(days.slice(0, 2), period)).toBeNull();
    expect(weightChange(days.slice(0, 1), period)).toBeNull();
    expect(weightChange(days, { from: '2026-12-11', to: '2026-12-13' })).toBeNull();
    expect(weightChange([], period)).toBeNull();
  });

  it('finds the last value up to a day', () => {
    expect(lastWith(logs, 'weight', '2026-12-07')?.weight).toBe(79.4);
    expect(lastWith(logs, 'kcal', '2026-12-07')?.date).toBe('2026-12-01');
    expect(lastWith(logs, 'weight', '2026-11-30')).toBeUndefined();
  });
});

it('writes sleep, weights and a whole day', () => {
  expect([440, 425, 420, 0, 59.6].map(formatSleep)).toEqual(['7 h 20', '7 h 05', '7 h 00', '0 h 00', '1 h 00']);
  expect([79.38, 80, 79.96].map(formatWeight)).toEqual(['79.4', '80', '80']);
  expect(dayLine({ date: '2026-12-01', weight: 79.4, waist: 85, kcal: 1640, proteinG: 120, steps: 6412, sleepMin: 440, rested: 4 }))
    .toBe('79.4 kg · waist 85 cm · 7 h 20 · rested 4/5 · 1,640 kcal · 120 g protein · 6,412 steps');
  expect(dayLine({ date: '2026-12-01', steps: 0 })).toBe('0 steps');
});
