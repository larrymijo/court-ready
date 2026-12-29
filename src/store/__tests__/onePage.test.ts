import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { examplePlan } from '@/data/plan-templates';
import { exercise, gym } from '@/lib/__fixtures__/training';
import { idleStep } from '@/lib/idle';
import type { Workout } from '@/lib/types';
import { useStore } from '@/store/useStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const state = () => useStore.getState();
const active = () => state().active!;
const HOUR = 3_600_000;
const at = (iso: string) => new Date(iso).getTime();
let now = 0;

beforeEach(() => {
  now = at('2026-12-28T18:00:00');
  jest.useFakeTimers({ now, doNotFake: ['queueMicrotask', 'nextTick'] });
  state().resetAll();
  // Court-Ready in week 5: a week of the build phase.
  useStore.setState({ planState: { 'court-ready': { start: '2026-11-30' } } });
});
afterEach(() => {
  jest.useRealTimers();
});

describe('a suggested warm-up set', () => {
  it('goes before the working sets, ends the rest before it, and asks for a minute', () => {
    state().startPlanWorkout('court-ready', 'uppera');
    const [first] = active().exercises;
    const one = state().logWarmup(first.id, { weight: 14, reps: 10 });
    state().startRest(60, 'Rest', { workoutExerciseId: first.id, setId: one });
    jest.setSystemTime(now + 70_000);
    const two = state().logWarmup(first.id, { weight: 20, reps: 5 });
    expect(state().rest).toBeNull();
    const { sets } = active().exercises[0];
    expect(sets.slice(0, 2)).toMatchObject([
      { id: one, type: 'warmup', weight: 14, reps: 10, done: true, restSec: 70 },
      { id: two, type: 'warmup', weight: 20, reps: 5, done: true },
    ]);
    expect(sets.slice(2)).toEqual(first.sets);
    // The one that was unticked and is ticked again keeps its time and starts no rest.
    state().uncompleteSet(first.id, two);
    expect(state().completeSet(first.id, two, { weight: 20, reps: 5 })).toBe(0);
  });

  it('that the owner made himself rests a minute too, whatever the exercise rests', () => {
    state().startPlanWorkout('court-ready', 'uppera');
    const [first] = active().exercises;
    state().toggleSetType(first.id, first.sets[0].id);
    expect(state().completeSet(first.id, first.sets[0].id, { weight: 14, reps: 10 })).toBe(60);
    expect(state().completeSet(first.id, first.sets[1].id, { weight: 22, reps: 8 })).toBe(first.restSec);
  });

  it('can be skipped: what was done stays, and the mark isn’t saved with the workout', () => {
    state().startPlanWorkout('court-ready', 'uppera');
    const [first] = active().exercises;
    state().logWarmup(first.id, { weight: 14, reps: 10 });
    state().skipWarmup(first.id);
    expect(active().exercises[0]).toMatchObject({ skipWarmup: true });
    state().skipWarmup(first.id, false);
    expect(active().exercises[0]).toMatchObject({ skipWarmup: false });
    state().skipWarmup(first.id);
    expect(active().exercises[0].sets.map((s) => s.type)).toEqual(['warmup', 'normal', 'normal', 'normal']);
    state().completeSet(first.id, first.sets[0].id, { weight: 22, reps: 8 });
    const id = state().finishWorkout();
    const saved = state().workouts.find((w) => w.id === id)!;
    expect(saved.exercises[0]).not.toHaveProperty('skipWarmup');
    expect(saved.exercises[0].sets.map((s) => s.type)).toEqual(['warmup', 'normal']);
  });
});

describe('moving an exercise', () => {
  it('changes the order, and a superset moves as a whole', () => {
    state().startPlanWorkout('court-ready', 'uppera');
    const ids = () => active().exercises.map((e) => e.exerciseId);
    const before = ids();
    expect(before.slice(2, 6)).toEqual(['cablefly', 'pulldown', 'lateral', 'facepull']);
    state().moveExercise(active().exercises[5].id, -1);
    expect(ids().slice(2, 6)).toEqual(['cablefly', 'lateral', 'facepull', 'pulldown']);
    state().moveExercise(active().exercises[3].id, 1);
    expect(ids()).toEqual(before);
    state().moveExercise(active().exercises[0].id, -1);
    state().moveExercise('nope', 1);
    expect(ids()).toEqual(before);
  });
});

describe('a past workout', () => {
  const saturday = at('2026-12-26T17:30:00');
  const older = { ...gym('2026-12-19', [exercise('incline', [[24, 8], [24, 8]])]), planId: 'court-ready', sessionId: 'uppera' };
  const newer = { ...gym('2026-12-27', [exercise('incline', [[26, 8], [26, 8]])]), planId: 'court-ready', sessionId: 'uppera' };
  const incline = (w: Workout) => w.exercises.find((e) => e.exerciseId === 'incline')!;

  beforeEach(() => {
    useStore.setState({ workouts: [newer, older] });
  });

  it('starts from what was known then, and takes the week of its day', () => {
    expect(state().startPast({ startedAt: saturday, minutes: 55, planId: 'court-ready', workoutId: 'uppera' })).toBe(true);
    expect(active()).toMatchObject({ name: 'Upper A', loggedLater: true, startedAt: saturday, finishedAt: saturday + 55 * 60_000, week: 4 });
    // 24 kg a week before; the 26 kg came a day later.
    expect(incline(active()).sets[0].weight).toBe(24);
  });

  it('is saved in its place with its own times, and without times for the sets', () => {
    state().startPast({ startedAt: saturday, minutes: 55, planId: 'court-ready', workoutId: 'uppera' });
    const e = incline(active());
    state().tickExercise(e.id, true, e.sets.map(() => ({ weight: 28, reps: 8 })));
    expect(incline(active()).sets.map((s) => [s.weight, s.reps, s.done])).toEqual([[24, 8, true], [24, 8, true], [24, 8, true]]);
    const [other] = active().exercises.filter((x) => x.id !== e.id);
    expect(state().completeSet(other.id, other.sets[0].id, { weight: 20, reps: 10 })).toBe(0);
    const id = state().finishWorkout();
    expect(state().active).toBeNull();
    expect(state().workouts.map((w) => w.id)).toEqual([newer.id, id, older.id]);
    const saved = state().workouts[1];
    expect(saved).toMatchObject({ startedAt: saturday, finishedAt: saturday + 55 * 60_000, loggedLater: true });
    expect(saved.exercises.flatMap((x) => x.sets).every((s) => s.doneAt === undefined && s.restSec === undefined)).toBe(true);
  });

  it('takes a record from a later workout that is none any more', () => {
    useStore.setState({ workouts: [{ ...newer, prs: [{ exerciseId: 'incline', kind: 'weight', value: 26, weight: 26, reps: 8 }] }, older] });
    state().startPast({ startedAt: saturday, minutes: 60, planId: 'court-ready', workoutId: 'uppera' });
    const e = incline(active());
    state().setWeightFrom(e.id, e.sets[0].id, 30);
    state().tickExercise(e.id, true, e.sets.map(() => ({ weight: null, reps: 8 })));
    state().finishWorkout();
    expect(state().workouts[0].prs).toEqual([]);
    expect(state().workouts[1].prs!.map((pr) => pr.kind)).toContain('weight');
  });

  it('follows its day while nothing is ticked, and keeps what was ticked after that', () => {
    // Week 7 of Court-Ready is a lighter week: here the one of Saturday the 26th.
    useStore.setState({ planState: { 'court-ready': { start: '2026-11-09' } } });
    state().startPast({ startedAt: at('2026-12-19T17:30:00'), minutes: 60, planId: 'court-ready', workoutId: 'uppera' });
    expect(active()).toMatchObject({ week: 6 });
    expect(incline(active()).sets.length).toBeGreaterThan(2);
    state().setPastTime(saturday, 60);
    expect(active()).toMatchObject({ week: 7, phase: 'deload' });
    expect(incline(active()).sets).toHaveLength(2);
    const e = incline(active());
    state().tickExercise(e.id, true, [{ weight: 24, reps: 8 }, { weight: 24, reps: 8 }]);
    state().setPastTime(at('2026-12-18T10:00:00'), 45);
    expect(active()).toMatchObject({ week: 6, startedAt: at('2026-12-18T10:00:00'), finishedAt: at('2026-12-18T10:45:00') });
    expect(incline(active()).sets.map((s) => s.done)).toEqual([true, true]);
    state().tickExercise(e.id, false);
    expect(incline(active()).sets.some((s) => s.done)).toBe(false);
  });

  it('keeps what was changed before the first tick when the day changes', () => {
    const change = [
      () => state().addExercises(['curl']),
      () => state().swapExercise(incline(active()).id, 'alt_inclinemachine'),
      () => state().removeExercise(incline(active()).id),
      () => state().addSet(incline(active()).id),
      () => state().setNote(incline(active()).id, 'Seat 4'),
      () => state().renameWorkout('Hotel gym'),
    ];
    for (const make of change) {
      state().startPast({ startedAt: saturday, minutes: 60, planId: 'court-ready', workoutId: 'uppera' });
      make();
      const { name, exercises } = active();
      state().setPastTime(at('2026-12-25T10:00:00'), 60);
      expect(active()).toMatchObject({ name, startedAt: at('2026-12-25T10:00:00') });
      expect(active().exercises).toEqual(exercises);
    }
  });

  it('can be another workout, that starts empty', () => {
    expect(state().startPast({ startedAt: saturday, minutes: 60 })).toBe(true);
    expect(active()).toMatchObject({ name: 'Workout', loggedLater: true, exercises: [] });
    state().addExercises(['incline']);
    expect(incline(active()).sets.map((s) => s.weight)).toEqual([24, 24]);
    expect(state().startPast({ startedAt: saturday, minutes: 60, planId: 'court-ready', workoutId: 'nope' })).toBe(false);
    expect(active().exercises).toHaveLength(1);
  });

  it('isn’t finished by itself, however long ago it was', () => {
    // The clock of an idle workout would say so; the app leaves past workouts out of it.
    state().startPast({ startedAt: saturday, minutes: 60, planId: 'court-ready', workoutId: 'uppera' });
    expect(idleStep(active(), 0, now)).toBe('finish');
    expect(active().loggedLater).toBe(true);
    expect(now - saturday).toBeGreaterThan(3 * HOUR);
  });
});

describe('adding to a finished workout', () => {
  const workout = () => state().workouts.find((w) => w.id === 'monday')!;
  beforeEach(() => {
    useStore.setState({
      workouts: [
        { ...gym('2026-12-28', [exercise('incline', [[24, 8]])]), id: 'later', startedAt: at('2026-12-28T10:00:00'), prs: [{ exerciseId: 'incline', kind: 'weight', value: 24, weight: 24, reps: 8 }] },
        { ...gym('2026-12-21', [exercise('incline', [[22, 8]])]), id: 'monday', prs: [] },
        gym('2026-12-14', [exercise('incline', [[20, 8]]), exercise('curl', [[10, 10]])]),
      ],
    });
  });

  it('puts a set after the last one, and works the records out again from there', () => {
    state().addSetTo('monday', workout().exercises[0].id, { weight: 26, reps: 8, rir: 1 });
    expect(workout().exercises[0].sets.map((s) => [s.weight, s.reps, s.rir, s.done])).toEqual([[22, 8, null, true], [26, 8, 1, true]]);
    expect(workout().prs!.map((pr) => `${pr.kind} ${pr.weight}`)).toContain('weight 26');
    expect(state().workouts[0].prs).toEqual([]);
  });

  it('puts an exercise at the end with its first set', () => {
    state().addExerciseTo('monday', 'curl', { weight: 12, reps: 10, rir: null });
    expect(workout().exercises.map((e) => e.exerciseId)).toEqual(['incline', 'curl']);
    expect(workout().prs!.some((pr) => pr.exerciseId === 'curl' && pr.kind === 'weight')).toBe(true);
  });

  it('does nothing without reps, or for what isn’t there', () => {
    const before = state().workouts;
    state().addSetTo('monday', workout().exercises[0].id, { weight: 26, reps: 0, rir: null });
    state().addSetTo('monday', 'nope', { weight: 26, reps: 8, rir: null });
    state().addExerciseTo('nope', 'curl', { weight: 12, reps: 10, rir: null });
    state().addExerciseTo('monday', 'nope', { weight: 12, reps: 10, rir: null });
    expect(state().workouts).toBe(before);
  });
});

it('ticks all of a checklist at once', () => {
  state().tickChecklist('warmup', [0, 1, 2]);
  state().tickChecklist('cooldown', [0]);
  expect([state().warmupChecked, state().cooldownChecked]).toEqual([[0, 1, 2], [0]]);
  expect(examplePlan('court-ready')!.workouts[0].warmup).toBe('upper');
});
