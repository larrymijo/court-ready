import { describe, expect, it } from '@jest/globals';

import { idleStep, lastSetAt, loggedSets } from '@/lib/idle';
import { workoutDurationMs } from '@/lib/stats';
import { trainingMinutes } from '@/lib/statsOverview';
import type { Workout, WorkoutSet } from '@/lib/types';
import { isUnusualWeight } from '@/lib/workoutFlow';

const MIN = 60_000;
const HOUR = 60 * MIN;
const start = new Date(2026, 11, 28, 17).getTime();

const done = (minutes: number): WorkoutSet => ({ id: `s${minutes}`, type: 'normal', weight: 20, reps: 8, rir: null, done: true, doneAt: start + minutes * MIN });
const open: WorkoutSet = { id: 'open', type: 'normal', weight: 20, reps: null, rir: null, done: false };
const workout = (...sets: WorkoutSet[]): Workout => ({
  id: 'w', name: 'Upper A', startedAt: start, exercises: [{ id: 'e', exerciseId: 'incline', restSec: 90, sets, pain: null, note: '' }],
});

describe('an idle workout', () => {
  it('counts from the last set', () => {
    const w = workout(done(5), done(9), open);
    expect(lastSetAt(w)).toBe(start + 9 * MIN);
    expect(loggedSets(w)).toBe(2);
    expect(idleStep(w, 0, start + 9 * MIN + HOUR - 1)).toBe('none');
    expect(idleStep(w, 0, start + 9 * MIN + HOUR)).toBe('ask');
    expect(idleStep(w, 0, start + 9 * MIN + 3 * HOUR - 1)).toBe('ask');
    expect(idleStep(w, 0, start + 9 * MIN + 3 * HOUR)).toBe('finish');
  });

  it('counts from its start while nothing is logged', () => {
    expect(lastSetAt(workout(open))).toBe(start);
    expect(idleStep(workout(), 0, start + HOUR)).toBe('ask');
  });

  it('starts counting again when something was changed in it', () => {
    const touched = start + 2 * HOUR;
    expect(idleStep(workout(done(5)), touched, touched + HOUR - 1)).toBe('none');
    expect(idleStep(workout(done(5)), touched, touched + HOUR)).toBe('ask');
  });

  it('does not take the time of a set that was opened again', () => {
    expect(lastSetAt(workout(done(5), { ...done(50), done: false }))).toBe(start + 5 * MIN);
  });
});

describe('the length of a workout that was left open', () => {
  const overnight = (w: Workout): Workout => ({ ...w, finishedAt: start + 14.5 * HOUR });

  it('runs to its last set everywhere', () => {
    const w = overnight(workout(done(5), done(48)));
    expect(workoutDurationMs(w)).toBe(48 * MIN);
    expect(trainingMinutes(w)).toBe(48);
  });

  it('stays as it is when the times of the sets are not known, and is left out of averages', () => {
    const old = overnight(workout({ ...done(5), doneAt: undefined }));
    expect(workoutDurationMs(old)).toBe(14.5 * HOUR);
    expect(trainingMinutes(old)).toBeNull();
  });

  it('is not touched for a normal workout, or one in progress', () => {
    expect(workoutDurationMs({ ...workout(done(5)), finishedAt: start + 70 * MIN })).toBe(70 * MIN);
    expect(workoutDurationMs(workout(done(5)), start + 6 * HOUR)).toBe(6 * HOUR);
  });
});

describe('a weight that looks like a slip of the finger', () => {
  it.each([
    [220, 28, 2, true],
    [2.8, 28, 2, true],
    [100, 60, 2.5, true],
    [30, 28, 2, false],
    [40, 28, 2, false],
    [20, 28, 2, false],
    // A light weight doubles in one step.
    [8, 4, 2, false],
    [10, 5, 1, false],
    [50, 5, 1, true],
  ])('%s kg when it is usually %s', (weight, usual, step, unusual) => {
    expect(isUnusualWeight(weight, usual, step)).toBe(unusual);
  });

  it('never is without something to compare with, and may be light for a warm-up', () => {
    expect(isUnusualWeight(220, null, 2)).toBe(false);
    expect(isUnusualWeight(null, 28, 2)).toBe(false);
    expect(isUnusualWeight(20, 100, 2.5, true)).toBe(false);
    expect(isUnusualWeight(200, 100, 2.5, true)).toBe(true);
  });
});
