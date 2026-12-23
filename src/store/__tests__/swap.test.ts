import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { currentSet, nextExercise } from '@/lib/workoutFlow';
import { useStore } from '@/store/useStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const state = () => useStore.getState();
const exercises = () => state().active!.exercises;
let now = 0;

beforeEach(() => {
  now = new Date(2026, 10, 24, 12).getTime();
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  state().resetAll();
  state().startPlanWorkout('court-ready', 'uppera');
});
afterEach(() => { jest.restoreAllMocks(); });

const log = (weId: string, i: number, fill = { weight: 20, reps: 8 }) => {
  const we = exercises().find((e) => e.id === weId)!;
  const seconds = state().completeSet(we.id, we.sets[i].id, fill);
  if (seconds > 0) state().startRest(seconds, 'x', { exerciseId: we.exerciseId, workoutExerciseId: we.id, setId: we.sets[i].id });
};

describe('swapping an exercise with sets logged', () => {
  it('leaves those sets, the pain and the note with the exercise they were done on', () => {
    const count = exercises().length;
    const { id, sets, restSec, itemKey, target } = exercises()[0];
    log(id, 0);
    state().setPain(id, 5);
    state().setNote(id, 'Front of the shoulder');
    state().swapExercise(id, 'alt_floorpress');

    expect(exercises()).toHaveLength(count + 1);
    const [logged, swapped] = exercises();
    expect(logged).toMatchObject({ exerciseId: 'incline', pain: 5, note: 'Front of the shoulder', itemKey });
    expect(logged.sets.map((s) => s.id)).toEqual([sets[0].id]);
    expect(logged.sets[0]).toMatchObject({ weight: 20, reps: 8, done: true });
    // The page on screen goes on with the new exercise and the sets that are left.
    expect(swapped).toMatchObject({ id, exerciseId: 'alt_floorpress', pain: null, note: '', restSec, itemKey });
    expect(swapped.sets.map((s) => s.id)).toEqual(sets.slice(1).map((s) => s.id));
    expect(swapped.sets.some((s) => s.done)).toBe(false);
    expect(swapped.target).toEqual({ ...target, sets: sets.length - 1 });
    expect(new Set(exercises().map((e) => e.id)).size).toBe(count + 1);
  });

  it('saves both in history', () => {
    const { id } = exercises()[0];
    log(id, 0);
    state().setPain(id, 4);
    state().swapExercise(id, 'alt_floorpress');
    log(id, 0, { weight: 30, reps: 9 });
    state().finishWorkout();
    const saved = state().workouts[0].exercises;
    expect(saved.map((e) => [e.exerciseId, e.pain, e.sets.map((s) => [s.weight, s.reps])])).toEqual([
      ['incline', 4, [[20, 8]]],
      ['alt_floorpress', null, [[30, 9]]],
    ]);
  });

  it('still saves the rest after the set that was logged before the swap', () => {
    const { id } = exercises()[0];
    log(id, 0);
    state().swapExercise(id, 'alt_floorpress');
    now += 95_000;
    log(id, 0);
    expect(exercises()[0].sets[0].restSec).toBe(95);
  });

  it('gives an exercise that was finished a new set to start with', () => {
    const { id, sets } = exercises()[0];
    sets.forEach((_, i) => log(id, i));
    state().swapExercise(id, 'alt_floorpress');
    const [logged, swapped] = exercises();
    expect(logged.sets).toHaveLength(sets.length);
    expect(swapped.sets).toHaveLength(1);
    expect(currentSet(swapped)).toMatchObject({ type: 'normal', reps: null, done: false });
  });

  it('keeps going round a superset', () => {
    const a = exercises().findIndex((e) => e.group);
    const { id, group } = exercises()[a];
    log(id, 0);
    state().swapExercise(id, 'alt_floorpress');
    expect(exercises().slice(a, a + 3).map((e) => e.group)).toEqual([group, group, group]);
    log(id, 0);
    expect(nextExercise(exercises(), a + 1)).toBe(a + 2);
  });
});

describe('swapping an exercise before its first set', () => {
  it('replaces it in place', () => {
    const count = exercises().length;
    const { id, sets, target } = exercises()[0];
    state().swapExercise(id, 'alt_floorpress');
    expect(exercises()).toHaveLength(count);
    expect(exercises()[0]).toMatchObject({ id, exerciseId: 'alt_floorpress', pain: null, target });
    expect(exercises()[0].sets.map((s) => s.id)).toEqual(sets.map((s) => s.id));
  });

  it('drops warm-up sets that were worked out for the other exercise', () => {
    const { id, sets } = exercises()[0];
    state().insertWarmups(id, [{ weight: 10, reps: 10 }, { weight: 14, reps: 5 }]);
    state().swapExercise(id, 'alt_floorpress');
    expect(exercises()[0].sets.map((s) => [s.id, s.type])).toEqual(sets.map((s) => [s.id, 'normal']));
  });
});
