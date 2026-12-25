import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { exercise, gym } from '@/lib/__fixtures__/training';
import { nextExercise } from '@/lib/workoutFlow';
import { currentWeekGaps } from '@/components/workout/useSuggestions';
import { useStore } from '@/store/useStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const state = () => useStore.getState();
const exercises = () => state().active!.exercises;
let now = 0;
const goto = (day: string, hour = 18) => {
  now = new Date(`${day}T${hour}:00:00`).getTime();
};

beforeEach(() => {
  goto('2026-12-01');
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  // The store asks for today's date through `new Date()`.
  jest.useFakeTimers({ now, doNotFake: ['queueMicrotask', 'nextTick'] });
  state().resetAll();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const goal = { target: { sets: 2, repsMin: 10, repsMax: 15, rir: '1' }, restSec: 75 };

describe('adding an exercise with a goal', () => {
  it('gives it the sets, the goal, the rest and the weight to aim for', () => {
    useStore.setState({ workouts: [gym('2026-11-30', [exercise('pushdown', [[22.5, 15], [22.5, 15], [22.5, 15]])])] });
    state().startEmpty();
    expect(state().addExercises(['pushdown'], { pushdown: goal })).toBe(1);
    const [added] = exercises();
    expect(added).toMatchObject({ exerciseId: 'pushdown', restSec: 75, target: goal.target, pain: null, note: '' });
    // 15 reps on every set last time: a step up.
    expect(added.sets.map((s) => [s.weight, s.reps, s.done, s.type])).toEqual([[25, null, false, 'normal'], [25, null, false, 'normal']]);
    // It is no item of the plan, so nothing takes it for one.
    expect(added.itemKey).toBeUndefined();
    expect(added.group).toBeUndefined();
  });

  it('leaves the others as they were added before, in the order chosen', () => {
    state().startEmpty();
    expect(state().addExercises(['curl', 'pushdown'], { pushdown: goal })).toBe(2);
    expect(exercises().map((e) => [e.exerciseId, e.sets.length, e.target])).toEqual([['curl', 3, undefined], ['pushdown', 2, goal.target]]);
  });

  it('does nothing without a workout or for an exercise it doesn’t know', () => {
    expect(state().addExercises(['curl'], { curl: goal })).toBe(0);
    state().startEmpty();
    expect(state().addExercises(['nope'], { nope: goal })).toBe(0);
  });
});

describe('from the last set to the additions and back', () => {
  /** Does a workout of the plan, less the exercises left out. */
  const train = (day: string, id: string, without: string[] = []) => {
    goto(day);
    jest.setSystemTime(now);
    expect(state().startPlanWorkout('court-ready', id)).toBe(true);
    for (const e of exercises().filter((x) => without.includes(x.exerciseId))) state().removeExercise(e.id);
    for (const e of exercises()) for (const s of e.sets) state().completeSet(e.id, s.id, { weight: 20, reps: 10 });
  };

  it('offers what the week is missing, once', () => {
    state().setPlanStart('court-ready', '2026-10-12');
    train('2026-11-30', 'uppera');
    state().finishWorkout();
    train('2026-12-07', 'uppera', ['curl', 'pushdown']);
    // Left out today: the workouts to come don't train the arms enough to make up for it.
    expect(currentWeekGaps().additions.map((a) => [a.ex.id, a.reason])).toEqual([
      ['pushdown', 'Left out of Upper A today'],
      ['curl', 'Left out of Upper A today'],
    ]);
    state().finishWorkout();
    train('2026-12-09', 'lower');
    state().finishWorkout();
    train('2026-12-12', 'upperb');

    const gaps = currentWeekGaps();
    expect(gaps.additions.map((a) => [a.ex.id, a.reason])).toEqual([
      ['pushdown', 'Left out of Upper A on Monday'],
      ['curl', 'Left out of Upper A on Monday'],
    ]);
    const count = exercises().length;
    for (const a of gaps.additions) state().addExercises([a.ex.id], { [a.ex.id]: { target: a.target, restSec: a.restSec } });
    expect(exercises().slice(count).map((e) => [e.exerciseId, e.sets.length])).toEqual([['pushdown', 2], ['curl', 2]]);
    expect(nextExercise(exercises(), count - 1)).toBe(count);
    for (const e of exercises().slice(count)) for (const s of e.sets) state().completeSet(e.id, s.id, { weight: 20, reps: 12 });
    expect(currentWeekGaps()).toEqual({ additions: [], short: 0, gymDaysLeft: 0 });

    state().finishWorkout();
    const saved = state().workouts[0].exercises;
    expect(saved.slice(-2).map((e) => [e.exerciseId, e.target?.sets, e.sets.length])).toEqual([['pushdown', 2, 2], ['curl', 2, 2]]);
  });
});
