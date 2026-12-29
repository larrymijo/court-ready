import { describe, expect, it } from '@jest/globals';

import type { WorkoutExercise, WorkoutSet } from '@/lib/types';
import { exerciseNumbers, groupsOf, hasSetsLeft, isStopped, missingFrom, moveExercises, nextExercise, plannedSets, resumeAt, supersetOf, usualWeight } from '@/lib/workoutFlow';

/** "x" done, "o" open, "w" open warm-up, "W" done warm-up. */
function ex(marks: string, group?: string, exerciseId = 'incline'): WorkoutExercise {
  const sets = [...marks].map((m, i): WorkoutSet => ({
    id: `${i}`, type: m.toLowerCase() === 'w' ? 'warmup' : 'normal', weight: 20, reps: 8, rir: null, done: m === 'x' || m === 'W',
  }));
  return { id: `${exerciseId}-${marks}`, exerciseId, group, restSec: 90, sets, pain: null, note: '' };
}

describe('nextExercise', () => {
  it('stays on a straight exercise until its sets are done, then goes on', () => {
    expect(nextExercise([ex('xo'), ex('oo')], 0)).toBe(0);
    expect(nextExercise([ex('xx'), ex('oo')], 0)).toBe(1);
  });

  it('goes round a superset, and leaves out a partner that is done', () => {
    const list = [ex('ooo'), ex('xoo', 'a5'), ex('oo', 'a5'), ex('oo')];
    expect(supersetOf(list, 1)).toEqual([1, 2]);
    expect(nextExercise(list, 1)).toBe(2);
    expect(nextExercise(list, 2)).toBe(1);
    // Round 3 is 5a only.
    expect(nextExercise([ex('xxo', 'a5'), ex('xx', 'a5'), ex('oo')], 1)).toBe(0);
    expect(nextExercise([ex('xxo', 'a5'), ex('xx', 'a5'), ex('oo')], 0)).toBe(0);
    expect(nextExercise([ex('xxx', 'a5'), ex('xx', 'a5'), ex('oo')], 0)).toBe(2);
  });

  it('finishes the warm-up sets before changing to the partner', () => {
    expect(nextExercise([ex('Wwoo', 'a'), ex('oo', 'a')], 0)).toBe(0);
  });

  it('comes back to an exercise that was skipped, and ends when all is done', () => {
    expect(nextExercise([ex('oo'), ex('xx')], 1)).toBe(0);
    expect(nextExercise([ex('xx'), ex('xx')], 1)).toBeNull();
    expect(nextExercise([], 0)).toBeNull();
  });
});

describe('an exercise stopped for pain', () => {
  const hurt = (marks: string, pain: number, group?: string): WorkoutExercise => ({ ...ex(marks, group), pain });

  it('is stopped from pain 4 on', () => {
    expect([null, 0, 3, 4, 10].map((pain) => isStopped({ pain }))).toEqual([false, false, false, true, true]);
    expect(hasSetsLeft(hurt('xo', 3))).toBe(true);
    expect(hasSetsLeft(hurt('xo', 4))).toBe(false);
  });

  it('is passed over, also in a superset and when others come round again', () => {
    expect(nextExercise([hurt('xo', 5), ex('oo')], 0)).toBe(1);
    expect(nextExercise([hurt('xo', 5), ex('xx'), ex('oo')], 1)).toBe(2);
    expect(nextExercise([hurt('xo', 5), ex('xx')], 1)).toBeNull();
    expect(nextExercise([ex('xoo', 'a'), hurt('xoo', 6, 'a'), ex('oo')], 0)).toBe(0);
    // Its warm-up sets don't hold you either.
    expect(nextExercise([hurt('Wwoo', 4), ex('oo')], 0)).toBe(1);
  });

  it('is not where a workout reopens', () => {
    const list = [hurt('xo', 5), ex('oo')];
    list[0].sets[0].doneAt = 5;
    expect(resumeAt(list)).toBe(1);
  });
});

it('a workout reopens after the set logged last, or on its start page', () => {
  const a = ex('oo');
  const b = ex('xo');
  b.sets[0].doneAt = 5;
  expect(resumeAt([a, b])).toBe(1);
  expect(resumeAt([a, ex('oo')])).toBeNull();
});

describe('plannedSets', () => {
  const goals = [{ weight: 22, reps: 10 }, { weight: 22, reps: 9 }];
  const open = (patch: Partial<WorkoutSet> = {}): WorkoutSet => ({ id: 'x', type: 'normal', weight: null, reps: null, rir: null, done: false, ...patch });

  it('uses what is entered, then the goal; warm-ups take no goal', () => {
    const sets = [open({ type: 'warmup', weight: 12, reps: 10 }), open({ reps: 7 }), open({ weight: 24 }), open()];
    expect(plannedSets(sets, goals)).toEqual([
      { weight: 12, reps: 10 },
      { weight: 22, reps: 7 },
      { weight: 24, reps: 9 },
      { weight: 22, reps: 9 },
    ]);
  });

  it('follows the set just done when the exercise is new', () => {
    const sets = [open({ weight: 30, reps: 12, done: true }), open()];
    expect(plannedSets(sets, [{ weight: null, reps: 6 }], true)[1]).toEqual({ weight: 30, reps: 12 });
    expect(plannedSets([open()], [])).toEqual([{ weight: null, reps: null }]);
  });
});

describe('the exercises as they stand on the page', () => {
  const list = [ex('oo'), ex('oo'), ex('ooo', 'a5'), ex('oo', 'a5'), ex('oo', 'a6'), ex('oo', 'a6'), ex('oo')];

  it('keep supersets together and are numbered by their place', () => {
    expect(groupsOf(list)).toEqual([[0], [1], [2, 3], [4, 5], [6]]);
    expect(exerciseNumbers(list)).toEqual(['1', '2', '3a', '3b', '4a', '4b', '5']);
    expect(groupsOf([])).toEqual([]);
  });

  it('move past the one before or after, a superset as a whole', () => {
    const at = (moved: readonly WorkoutExercise[]) => moved.map((e) => list.indexOf(e));
    expect(at(moveExercises(list, 3, -1))).toEqual([0, 2, 3, 1, 4, 5, 6]);
    expect(at(moveExercises(list, 2, 1))).toEqual([0, 1, 4, 5, 2, 3, 6]);
    expect(at(moveExercises(list, 6, -1))).toEqual([0, 1, 2, 3, 6, 4, 5]);
    // The first one can't go up, the last one can't go down.
    expect(moveExercises(list, 0, -1)).toBe(list);
    expect(moveExercises(list, 6, 1)).toBe(list);
  });
});

describe('before a set is logged', () => {
  it('a weighted lift needs its weight, and every set its reps', () => {
    const lift = { tracking: 'weight_reps', equipment: 'dumbbell' } as const;
    expect(missingFrom(lift, { weight: null, reps: 8 })).toBe('Enter the weight');
    expect(missingFrom(lift, { weight: 20, reps: null })).toBe('Enter the reps');
    expect(missingFrom(lift, { weight: 20, reps: 0 })).toBe('Enter the reps');
    // An empty machine is fine.
    expect(missingFrom(lift, { weight: 0, reps: 8 })).toBeNull();
    expect(missingFrom({ ...lift, equipment: 'bodyweight' }, { weight: null, reps: 8 })).toBeNull();
    expect(missingFrom({ ...lift, tracking: 'reps' }, { weight: null, reps: 8 })).toBeNull();
  });

  it('its weight is compared with the heaviest set there is', () => {
    expect(usualWeight([{ weight: 20 }, { weight: 26 }, { weight: null }])).toBe(26);
    expect([usualWeight([]), usualWeight([{ weight: null }, { weight: 0 }])]).toEqual([null, null]);
  });
});
