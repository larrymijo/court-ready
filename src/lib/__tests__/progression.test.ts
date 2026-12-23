import { describe, expect, it } from '@jest/globals';
import { getExercise } from '@/data/exercises';
import { exerciseTargets, goalNote, lastPerformance, maxRir, recentSessions, setsText } from '@/lib/progression';
import type { ExerciseDef, SetTarget, Workout } from '@/lib/types';

function workout(id: string, startedAt: number, exerciseId: string, sets: [number | null, number][]): Workout {
  return {
    id,
    name: 'Upper A',
    startedAt,
    finishedAt: startedAt + 3600_000,
    exercises: [
      {
        id: `${id}-e`,
        exerciseId,
        restSec: 120,
        pain: null,
        note: '',
        sets: sets.map(([weight, reps], i) => ({ id: `${id}-${i}`, type: 'normal', weight, reps, rir: null, done: true })),
      },
    ],
  };
}

const target = { sets: 3, repsMin: 6, repsMax: 10, rir: '1–2' };

describe('lastPerformance', () => {
  it('returns the most recent finished session for the exercise', () => {
    const ws = [
      workout('a', 1000, 'incline', [[20, 10]]),
      workout('b', 5000, 'incline', [[22, 9], [22, 8]]),
      workout('c', 9000, 'curl', [[10, 12]]),
    ];
    expect(lastPerformance('incline', ws)).toMatchObject({ workoutId: 'b', sets: [{ weight: 22, reps: 9 }, { weight: 22, reps: 8 }] });
  });

  it('ignores warm-up and unfinished sets', () => {
    const w = workout('a', 1000, 'incline', [[22, 9]]);
    w.exercises[0].sets.push({ id: 'w', type: 'warmup', weight: 12, reps: 10, rir: null, done: true });
    w.exercises[0].sets.push({ id: 'x', type: 'normal', weight: 22, reps: null, rir: null, done: false });
    expect(lastPerformance('incline', [w])?.sets).toHaveLength(1);
  });

  it('returns null when the exercise was never done', () => {
    expect(lastPerformance('incline', [])).toBeNull();
  });
});

const DAY = 86_400_000;
const NOW = 100 * DAY;
const incline = getExercise('incline');

type Past = { days: number; sets: [number | null, number, number?][]; patch?: Partial<Workout>; pain?: number; rir?: string };

/** The targets after these earlier sessions, newest first. */
function targetsAfter(past: Past[], opts: { ex?: ExerciseDef; target?: SetTarget; phase?: Workout['phase']; progression?: 'progress' | 'maintain' } = {}) {
  const ex = opts.ex ?? incline;
  const t = opts.target ?? target;
  const workouts = past.map((p, n) => {
    const w = workout(`w${n}`, NOW - p.days * DAY, ex.id, p.sets.map(([kg, reps]) => [kg, reps]));
    const [e] = w.exercises;
    e.pain = p.pain ?? null;
    e.target = { ...t, rir: p.rir ?? t.rir };
    e.sets.forEach((s, i) => { s.rir = p.sets[i][2] ?? null; });
    return { ...w, ...p.patch };
  });
  return exerciseTargets(ex, t, recentSessions(ex.id, workouts), { now: NOW, phase: opts.phase, progression: opts.progression });
}
const reps = (t: { sets: { reps: number | null }[] }) => t.sets.map((s) => s.reps);

describe('exerciseTargets', () => {
  it("is the roadmap's example: 10, 9, 8 becomes 10, 10, 9", () => {
    const t = targetsAfter([{ days: 7, sets: [[22, 10], [22, 9], [22, 8]] }]);
    expect(t).toMatchObject({ kind: 'repeat', weight: 22 });
    expect(reps(t)).toEqual([10, 10, 9]);
    expect(setsText(incline, t.sets)).toBe('22 kg × 10 · 10 · 9');
  });

  it('adds weight and restarts at the bottom when every set reached the top', () => {
    const t = targetsAfter([{ days: 7, sets: [[22, 10], [22, 10], [22, 11]] }]);
    expect(t).toMatchObject({ kind: 'increase', weight: 24 });
    expect(reps(t)).toEqual([6, 6, 6]);
  });

  it('uses the weight step of the exercise, exactly for a custom one', () => {
    const fly = getExercise('cablefly');
    const flyTarget = { sets: 2, repsMin: 10, repsMax: 15, rir: '1' };
    expect(targetsAfter([{ days: 7, sets: [[15, 15], [15, 15]] }], { ex: fly, target: flyTarget }).weight).toBe(17.5);
    const custom = { ...incline, id: 'custom_plates', increment: 0.1 };
    expect(targetsAfter([{ days: 7, sets: [[7.25, 10]] }], { ex: custom }).weight).toBe(7.35);
  });

  it('gives every planned set a goal when last time had fewer', () => {
    expect(reps(targetsAfter([{ days: 7, sets: [[22, 8], [22, 7]] }]))).toEqual([9, 8, 8]);
  });

  it('adds weight sooner when the logged effort was clearly too easy', () => {
    // 9 reps with 3 left, asked for 1–2 left: 10 were there on every set.
    expect(targetsAfter([{ days: 7, sets: [[22, 9, 3], [22, 9, 3], [22, 9, 3]] }])).toMatchObject({ kind: 'increase', weight: 24 });
    // Not on every set, too few reps, or not logged.
    expect(targetsAfter([{ days: 7, sets: [[22, 9, 3], [22, 9, 2], [22, 9, 3]] }]).kind).toBe('repeat');
    expect(targetsAfter([{ days: 7, sets: [[22, 7, 3], [22, 7, 3]] }]).kind).toBe('repeat');
    expect(targetsAfter([{ days: 7, sets: [[22, 9], [22, 9]] }]).kind).toBe('repeat');
  });

  it('does not call a set too easy when the plan asked for easy sets', () => {
    expect(targetsAfter([{ days: 7, sets: [[22, 9, 3], [22, 9, 3]], rir: '3' }]).kind).toBe('repeat');
    expect(targetsAfter([{ days: 7, sets: [[22, 9, 4], [22, 9, 4]], rir: 'Easy' }]).kind).toBe('repeat');
    expect(targetsAfter([{ days: 7, sets: [[22, 9, 4], [22, 9, 4]], patch: { phase: 'deload' } }]).kind).toBe('repeat');
  });

  it('steps down after two sessions running under the range, not after one', () => {
    const low: Past['sets'] = [[22, 5], [22, 5], [22, 4]];
    expect(targetsAfter([{ days: 3, sets: low }]).weight).toBe(22);
    const t = targetsAfter([{ days: 3, sets: low }, { days: 7, sets: low }]);
    expect(t).toMatchObject({ kind: 'decrease', weight: 20 });
    expect(reps(t)).toEqual([6, 6, 6]);
    // The weight went down in between: give the lighter one a chance.
    expect(targetsAfter([{ days: 3, sets: low }, { days: 7, sets: [[24, 5], [24, 5]] }]).kind).toBe('repeat');
    // A lighter week in between does not count as a session.
    expect(targetsAfter([{ days: 3, sets: low, patch: { phase: 'deload' } }, { days: 7, sets: low }]).kind).toBe('repeat');
  });

  it('starts about 10% lighter after more than two weeks', () => {
    const sets: Past['sets'] = [[100, 10], [100, 10], [100, 10]];
    const press = getExercise('legpress');
    expect(targetsAfter([{ days: 14, sets }], { ex: press }).kind).toBe('increase');
    expect(targetsAfter([{ days: 15, sets }], { ex: press })).toMatchObject({ kind: 'return', weight: 90 });
    expect(targetsAfter([{ days: 21, sets: [[22, 8], [22, 8]] }]).weight).toBe(20);
    // One step down from 4 kg would be half the weight.
    const small = targetsAfter([{ days: 21, sets: [[4, 8]] }]);
    expect(small.weight).toBe(4);
    expect(small.reason).toContain('same weight');
  });

  it('keeps the weight in a lighter week, and after a break too', () => {
    const t = targetsAfter([{ days: 30, sets: [[22, 10], [22, 10], [22, 10]] }], { phase: 'deload' });
    expect(t).toMatchObject({ kind: 'repeat', weight: 22 });
  });

  it('matches last time in a plan that holds its weights', () => {
    const t = targetsAfter([{ days: 7, sets: [[22, 12], [22, 10], [22, 10]] }], { progression: 'maintain' });
    expect(t).toMatchObject({ kind: 'repeat', weight: 22, reason: 'Match last time.' });
    expect(reps(t)).toEqual([12, 10, 10]);
  });

  it("follows the guide's pain rules: 3 adds no weight, 4 or more goes lighter", () => {
    const top: Past['sets'] = [[22, 10], [22, 10], [22, 10]];
    expect(targetsAfter([{ days: 7, sets: top, pain: 2 }]).kind).toBe('increase');
    expect(targetsAfter([{ days: 7, sets: top, pain: 3 }])).toMatchObject({ kind: 'repeat', weight: 22 });
    expect(targetsAfter([{ days: 7, sets: top, pain: 5 }])).toMatchObject({ kind: 'decrease', weight: 20 });
  });

  it('counts reps for moves without weight', () => {
    const pushup = getExercise('pushup');
    const easy = { sets: 2, repsMin: 8, repsMax: 25, repsLabel: 'stop 2 reps before failure', rir: '2' };
    expect(reps(targetsAfter([{ days: 7, sets: [[null, 25], [null, 12]] }], { ex: pushup, target: easy }))).toEqual([26, 13]);
    const range = { sets: 2, repsMin: 8, repsMax: 15, rir: '2' };
    expect(targetsAfter([{ days: 7, sets: [[null, 15], [null, 15]] }], { ex: pushup, target: range })).toMatchObject({ kind: 'harder', weight: null });
  });

  it('puts weight on a belt for bodyweight lifts', () => {
    const pullup = getExercise('pullup');
    const t = targetsAfter([{ days: 7, sets: [[0, 10], [0, 10]] }], { ex: pullup });
    expect(t).toMatchObject({ kind: 'increase', weight: pullup.increment });
    expect(t.reason).toContain('on a belt');
    expect(targetsAfter([{ days: 7, sets: [[0, 8], [0, 7]] }], { ex: pullup }).weight).toBeNull();
  });

  it('asks for a first weight when there is no history', () => {
    const t = targetsAfter([]);
    expect(t).toMatchObject({ kind: 'start', weight: null });
    expect(t.sets).toEqual([{ weight: null, reps: 6 }, { weight: null, reps: 6 }, { weight: null, reps: 6 }]);
  });
});

it('maxRir reads the effort texts of the plans', () => {
  expect(['1–2', '0–1', '1 · last set 0', '3–4', 'Easy', undefined].map(maxRir)).toEqual([2, 1, 1, 4, null, null]);
});

it('goalNote compares a set with the same set last time', () => {
  const last = { weight: 22, reps: 8, rir: null };
  expect(goalNote({ weight: 22, reps: 9 }, last)).toBe('One more rep than last time');
  expect(goalNote({ weight: 22, reps: 8 }, last)).toBe('Same as last time');
  expect(goalNote({ weight: 24, reps: 6 }, last)).toBe('2 kg more than last time');
  expect(goalNote({ weight: 22, reps: 9 }, undefined)).toBe('');
});
