import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { readRestByExercise, restClock, restJustEnded } from '@/lib/rest';
import { migrate } from '@/store/migrations';
import { useStore } from '@/store/useStore';

import exportV6 from './fixtures/export-v6.json';
import exportV7 from './fixtures/export-v7.json';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const state = () => useStore.getState();
const first = () => state().active!.exercises[0];
let now = 0;

beforeEach(() => {
  now = new Date(2026, 10, 24, 12).getTime();
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  state().resetAll();
  state().startPlanWorkout('court-ready', 'uppera');
});
afterEach(() => { jest.restoreAllMocks(); });

/** Logs a set and starts its rest, as the workout screen does. */
function log(i: number): number {
  const we = first();
  const seconds = state().completeSet(we.id, we.sets[i].id, { weight: 20, reps: 8 });
  if (seconds > 0) state().startRest(seconds, 'x', { exerciseId: we.exerciseId, workoutExerciseId: we.id, setId: we.sets[i].id });
  return seconds;
}

describe('the rest between sets', () => {
  it('saves when a set was logged, and the rest up to the next one', () => {
    expect(log(0)).toBe(first().restSec);
    expect(first().sets[0]).toMatchObject({ done: true, doneAt: now });
    now += 171_000;
    log(1);
    expect(first().sets[0].restSec).toBe(171);
    expect(first().sets[1]).not.toHaveProperty('restSec');
  });

  it('ends the rest when it is skipped', () => {
    log(0);
    now += 40_000;
    state().clearRest();
    now += 60_000;
    log(1);
    expect(first().sets[0].restSec).toBe(40);
  });

  it('remembers a changed length for that exercise only', () => {
    const planned = log(0);
    state().adjustRest(15);
    expect(state().settings.restByExercise).toEqual({ [first().exerciseId]: planned + 15 });
    expect(log(1)).toBe(planned + 15);
    const other = state().active!.exercises[1];
    expect(state().completeSet(other.id, other.sets[0].id, { weight: 20, reps: 8 })).toBe(other.restSec);
  });

  it('gives more time from now when a rest that is over is made longer', () => {
    const planned = log(0);
    now += (planned + 40) * 1000;
    state().adjustRest(15);
    expect(restClock(state().rest, now)).toMatchObject({ left: 15, over: 0 });
    // The 40 seconds of waiting are not part of the length to remember.
    expect(state().settings.restByExercise).toEqual({ [first().exerciseId]: planned + 15 });
  });

  it('keeps counting, without a second signal, when a rest that is over is made shorter', () => {
    const planned = log(0);
    now += (planned + 40) * 1000;
    state().adjustRest(-15);
    expect(restClock(state().rest, now)).toMatchObject({ left: 0, over: 55 });
    expect(restJustEnded(state().rest, now)).toBe(false);
    expect(state().rest!.duration).toBe(planned - 15);
  });

  it('ends a running rest now when it is made shorter than the time already taken', () => {
    const planned = log(0);
    now += (planned - 10) * 1000;
    state().adjustRest(-15);
    expect(restClock(state().rest, now)).toMatchObject({ left: 0, over: 0 });
    expect(restJustEnded(state().rest, now)).toBe(true);
  });

  it('leaves the running rest and the saved time alone when a done set is changed', () => {
    log(0);
    const doneAt = first().sets[0].doneAt;
    const rest = state().rest;
    now += 20_000;
    state().uncompleteSet(first().id, first().sets[0].id);
    state().updateSet(first().id, first().sets[0].id, { reps: 9 });
    expect(log(0)).toBe(0);
    expect(first().sets[0]).toMatchObject({ reps: 9, doneAt });
    expect(state().rest).toBe(rest);
  });

  it('does not save a rest that was left running for hours', () => {
    log(0);
    now += 5 * 3_600_000;
    expect(restClock(state().rest, now)).toBeNull();
    log(1);
    expect(first().sets[0]).not.toHaveProperty('restSec');
  });
});

it('carries a new weight to the later sets that are not done', () => {
  state().addSet(first().id);
  log(0);
  state().setWeightFrom(first().id, first().sets[1].id, 24);
  expect(first().sets.map((s) => s.weight)).toEqual([20, ...first().sets.slice(1).map(() => 24)]);
});

it('counts down, then up, and signals only at the end', () => {
  const rest = { startedAt: 0, endsAt: 100_000, duration: 100, label: '' };
  expect(restClock(rest, 25_000)).toEqual({ left: 75, over: 0, share: 0.75 });
  expect(restClock(rest, 120_000)).toEqual({ left: 0, over: 20, share: 0 });
  expect([99_999, 100_100, 104_000].map((t) => restJustEnded(rest, t))).toEqual([false, true, false]);
});

describe('the step to version 7', () => {
  it('adds the rest settings and changes nothing else', () => {
    const settings = { ...exportV6.settings, restSound: true, restFullScreen: true, restByExercise: {} };
    const upgraded = migrate(exportV6, 6);
    expect(upgraded).toEqual({ ...exportV6, settings });
    expect(upgraded.workouts).toBe(exportV6.workouts);
    expect(migrate(upgraded, 6)).toEqual(upgraded);
  });

  it('keeps rest settings that are there, and does not throw without settings', () => {
    expect(migrate(exportV7, 6)).toEqual(exportV7);
    expect(migrate({ workouts: [] }, 6)).toEqual({ workouts: [] });
  });

  it('goes out in a backup and comes back the same', () => {
    expect(state().importData(JSON.stringify(exportV7))).toMatchObject({ ok: true });
    const out = JSON.parse(state().exportData());
    expect(out.settings.restByExercise).toEqual({ incline: 165 });
    expect(out.settings.restSound).toBe(false);
    expect(out.workouts).toEqual(exportV7.workouts);
  });

  it('drops remembered rests that are not a length of time', () => {
    expect(readRestByExercise({ a: 90, b: '90', c: -1, d: null, e: 99999 })).toEqual({ a: 90 });
    expect(readRestByExercise([1])).toEqual({});
  });
});
