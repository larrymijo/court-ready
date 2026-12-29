import { describe, expect, it } from '@jest/globals';

import { getExercise } from '@/data/exercises';
import type { WorkoutExercise, WorkoutSet } from '@/lib/types';
import { warmupSets, warmupsLeft } from '@/lib/warmup';

const text = (id: string, kg: number | null, before: Pick<WorkoutExercise, 'exerciseId' | 'sets'>[] = []) =>
  warmupSets(getExercise(id), kg, before, getExercise).map((s) => `${s.weight}×${s.reps}`).join(' ');

/** "x" done, "o" open, "w" open warm-up, "W" done warm-up. */
const sets = (marks: string): WorkoutSet[] =>
  [...marks].map((m, i) => ({ id: `${i}`, type: m.toLowerCase() === 'w' ? 'warmup' : 'normal', weight: 20, reps: 8, rir: null, done: m === 'x' || m === 'W' }));
const did = (exerciseId: string, marks: string) => ({ exerciseId, sets: sets(marks) });

describe('the warm-up sets of the first heavy lift', () => {
  // The steps that were drawn and agreed for the bench press and the squat.
  it.each([
    ['benchpress', 20, ''],
    ['benchpress', 40, '20×10'],
    ['benchpress', 60, '20×10 42.5×5'],
    ['benchpress', 80, '20×10 40×6 55×4 67.5×2'],
    ['benchpress', 100, '20×10 50×6 70×4 85×2'],
    ['backsquat', 140, '20×10 55×6 85×4 105×3 125×1'],
    ['incline', 28, '14×10 20×5 24×2'],
    ['legpress', 120, '60×10 85×5 100×2'],
  ])('%s at %s kg', (id, kg, steps) => {
    expect(text(id, kg)).toBe(steps);
  });

  it('only get heavier, and stay below the working weight', () => {
    for (const id of ['benchpress', 'backsquat', 'conventional_deadlift', 'incline', 'legpress', 'cablerow', 'barbell_row']) {
      for (let kg = 2.5; kg <= 240; kg += 2.5) {
        const steps = warmupSets(getExercise(id), kg, [], getExercise);
        const weights = steps.map((s) => s.weight);
        expect(weights).toEqual([...new Set(weights)].sort((a, b) => a - b));
        expect(weights.every((w) => w > 0 && w < kg)).toBe(true);
      }
    }
  });

  it('is one easy set when the weight is very light', () => {
    expect(text('incline', 8)).toBe('4×8');
  });
});

describe('which lifts get warm-up sets', () => {
  it('a later heavy lift gets two, when its muscle isn’t warm yet', () => {
    expect(text('csrow', 30, [did('incline', 'xx')])).toBe('18×6 24×3');
    expect(text('backsquat', 100, [did('benchpress', 'xx')])).toBe('60×6 80×3');
    expect(text('incline', 22, [did('benchpress', 'xx')])).toBe('');
  });

  it('what is only planned or warmed up doesn’t warm anything', () => {
    expect(text('csrow', 30, [did('incline', 'oo'), did('benchpress', 'Woo')])).toBe('16×10 22×5 26×2');
  });

  it('small exercises, bodyweight moves and an unknown weight get none', () => {
    expect([text('cablefly', 15), text('curl', 14), text('pullup', 10), text('incline', null), text('incline', 0)]).toEqual(['', '', '', '', '']);
  });
});

describe('the warm-up sets still to do', () => {
  const ladder = warmupSets(getExercise('benchpress'), 80, [], getExercise);
  const left = (marks: string, skipWarmup?: boolean) => warmupsLeft({ sets: sets(marks), ...(skipWarmup ? { skipWarmup } : {}) }, ladder).map((s) => s.weight);

  it('go on after the ones that are done', () => {
    expect(left('ooo')).toEqual([20, 40, 55, 67.5]);
    expect(left('WWooo')).toEqual([55, 67.5]);
    expect(left('WWWWWooo')).toEqual([]);
  });

  it('follow a changed weight without starting again', () => {
    const heavier = warmupSets(getExercise('benchpress'), 120, [], getExercise);
    expect(warmupsLeft({ sets: sets('WWooo') }, heavier).map((s) => s.weight)).toEqual([72.5, 90, 107.5]);
  });

  it('leave out what was skipped: after the third step comes the fourth', () => {
    const did = (weight: number) => ({ sets: [{ ...sets('W')[0], weight }, ...sets('ooo')] });
    expect(warmupsLeft(did(55), ladder).map((s) => s.weight)).toEqual([67.5]);
    expect(warmupsLeft(did(20), ladder).map((s) => s.weight)).toEqual([40, 55, 67.5]);
  });

  it('are none once a real set is done, when skipped, or with warm-up sets of its own waiting', () => {
    expect([left('xoo'), left('ooo', true), left('Wwooo')]).toEqual([[], [], []]);
  });
});
