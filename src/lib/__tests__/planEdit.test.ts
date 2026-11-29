import { describe, expect, it } from '@jest/globals';

import { examplePlan, EXAMPLE_PLAN_IDS } from '@/data/plan-templates';
import { findExercise } from '@/lib/exerciseCatalog';
import {
  addExercisesToWorkout, addSessionToDay, copyDay, copyPlan, createGymWorkout, createSportSession, moveSession,
  moveWorkoutItem, newPlan, newPlanId, newSportSessionId, newWorkoutId, planFeedback, pruneUnscheduledSports, removeGymWorkout,
  removeSessionFromDay, removeSportSession, removeWorkoutItem, renamePlan, setDayNote, setLighterWeek,
  setProgression, setSessionOptional, setSuperset, setTargets, shiftWorkoutItem, suggestChecklists, updateGymWorkout,
  updateSportSession, updateWorkoutItem, validatePlan,
} from '@/lib/planEdit';
import { sportSessionForToday } from '@/lib/planView';
import { plannedMuscleSets } from '@/lib/stats';
import type { ExerciseDef, Plan, SessionRef } from '@/lib/types';

const gym = { kind: 'gym', workoutId: 'lift' } satisfies SessionRef;
const sport = { kind: 'sport', sessionId: 'run' } satisfies SessionRef;

function freeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  }
  return value;
}

function withSessions(): Plan {
  const plan = createGymWorkout(newPlan('p', 'Test plan'), gym.workoutId);
  return createSportSession(plan, sport.sessionId, 'running');
}

function withItems(): Plan {
  return addExercisesToWorkout(withSessions(), gym.workoutId, ['incline', 'curl', 'c_er'], findExercise).plan;
}

it('generates unique ids across calls, even after sessions are removed', () => {
  const ids = Array.from({ length: 40 }, () => [newPlanId(), newWorkoutId(), newSportSessionId()]).flat();
  expect(new Set(ids).size).toBe(ids.length);
  for (const id of EXAMPLE_PLAN_IDS) expect(ids).not.toContain(id);
  const workoutId = newWorkoutId();
  const sessionId = newSportSessionId();
  let plan = createGymWorkout(newPlan(newPlanId()), workoutId);
  plan = createSportSession(plan, sessionId, 'football');
  plan = removeSportSession(removeGymWorkout(plan, workoutId), sessionId);
  expect(createGymWorkout(plan, newWorkoutId()).workouts[0].id).not.toBe(workoutId);
  expect(createSportSession(plan, newSportSessionId(), 'football').sports[0].id).not.toBe(sessionId);
});

it('creates a clean week, trims a rename and deep-copies a plan into its own id', () => {
  const blank = freeze(newPlan('p'));
  expect(blank).toEqual({
    id: 'p', name: 'My training week', workouts: [], sports: [], progression: 'progress',
    week: Array.from({ length: 7 }, () => ({ sessions: [] })),
  });
  expect(blank.week[0].sessions).not.toBe(blank.week[1].sessions);
  expect(renamePlan(blank, '  Train  ')).toEqual({ ...blank, name: 'Train' });
  const source = freeze(examplePlan('court-ready')!);
  const copy = copyPlan(source, 'copy');
  expect(copy).toEqual({ ...source, id: 'copy', name: 'Court-Ready copy', example: undefined });
  expect(copy).not.toHaveProperty('example');
  expect(copy.workouts[0].items[0]).not.toBe(source.workouts[0].items[0]);
  expect(copy.sports[0]).not.toBe(source.sports[0]);
  expect(copy.week[0].sessions[0].ref).not.toBe(source.week[0].sessions[0].ref);
  expect(copy.cycle).not.toBe(source.cycle);
  expect(copy.targets).not.toBe(source.targets);
  expect(copyPlan(source, 'named', 'Named copy').name).toBe('Named copy');
});

it('shortens the default copy name and keeps the full suffix', () => {
  const source = newPlan('source', 'x'.repeat(40));
  const copy = copyPlan(source, 'copy');
  expect(copy.name).toBe(`${'x'.repeat(35)} copy`);
  expect(validatePlan(copy)).toEqual([]);
  const emojiSource = { ...source, name: `${'x'.repeat(34)}🏋️ plan` };
  expect(copyPlan(emojiSource, 'copy').name).toBe(`${'x'.repeat(34)} copy`);
});

it('clears a workout title when its name or focus changes', () => {
  const plan = freeze(examplePlan('court-ready')!);
  const workout = plan.workouts[0];
  expect(workout.title).toBeTruthy();
  for (const patch of [{ name: 'Push' }, { focus: 'Shoulders' }]) {
    expect(updateGymWorkout(plan, workout.id, patch).workouts[0]).not.toHaveProperty('title');
  }
  const unchanged = { focus: workout.focus, minutes: workout.minutes + 5 };
  expect(updateGymWorkout(plan, workout.id, unchanged).workouts[0].title).toBe(workout.title);
});

describe('week edits', () => {
  it('adds, reorders, marks optional, copies and removes sessions and day notes', () => {
    const blank = freeze(withSessions());
    const first = freeze(addSessionToDay(blank, 0, gym));
    const second = freeze(addSessionToDay(first, 0, sport, true));
    const moved = freeze(moveSession(second, 0, 1, 0));
    expect(moved.week[0].sessions.map((s) => s.ref)).toEqual([sport, gym]);
    const required = freeze(setSessionOptional(moved, 0, 0, false));
    const noted = freeze(setDayNote(required, 0, '  Twice  '));
    const target = freeze(setDayNote(addSessionToDay(noted, 2, gym), 2, 'Old note'));
    const copied = freeze(copyDay(target, 0, 2));
    expect(copied.week[2]).toEqual({ note: 'Old note', sessions: [{ ref: gym }, { ref: sport, optional: false }] });
    expect(copied.week[2].sessions[1].ref).not.toBe(copied.week[0].sessions[0].ref);
    expect(copyDay(copied, 2, 2)).toBe(copied);
    const rest = [0, 0].reduce((p, index) => removeSessionFromDay(freeze(p), 2, index), copied);
    expect(rest.week[2]).toEqual({ sessions: [], note: 'Old note' });
    expect(setDayNote(freeze(rest), 2, ' ').week[2]).not.toHaveProperty('note');
    expect(blank.week.every((day) => day.sessions.length === 0)).toBe(true);
  });

  it('skips gym and sport duplicates on the same day while allowing both on other days', () => {
    let plan = withSessions();
    plan = addSessionToDay(addSessionToDay(plan, 0, gym, true), 0, sport);
    const scheduled = freeze(plan);
    expect(addSessionToDay(scheduled, 0, gym, false)).toBe(scheduled);
    expect(addSessionToDay(scheduled, 0, sport, true)).toBe(scheduled);

    const nextDay = freeze(addSessionToDay(addSessionToDay(scheduled, 1, sport, true), 1, gym));
    expect(copyDay(nextDay, 0, 1)).toBe(nextDay);
    expect(nextDay.week[1].sessions).toEqual([{ ref: sport, optional: true }, { ref: gym }]);

    const sourceWithDuplicates = freeze({
      ...scheduled,
      week: [{ sessions: [...scheduled.week[0].sessions, { ref: sport, optional: true }] }, ...scheduled.week.slice(1)],
    });
    expect(copyDay(sourceWithDuplicates, 0, 1).week[1].sessions).toEqual(scheduled.week[0].sessions);
  });

  it('leaves the input alone for invalid days, indices and reference ids', () => {
    const plan = freeze(addSessionToDay(withSessions(), 0, gym));
    expect(addSessionToDay(plan, -1, gym)).toBe(plan);
    expect(addSessionToDay(plan, 7, gym)).toBe(plan);
    expect(addSessionToDay(plan, 0, { ...gym, workoutId: 'missing' })).toBe(plan);
    expect(moveSession(plan, 0, 0, 1)).toBe(plan);
    expect(moveSession(plan, 0, 0.5, 0)).toBe(plan);
    expect(setSessionOptional(plan, 0, -1, true)).toBe(plan);
    expect(removeSessionFromDay(plan, 0, 1)).toBe(plan);
    expect(copyDay(plan, 7, 0)).toBe(plan);
    expect(copyDay(plan, 0, 7)).toBe(plan);
    expect(setDayNote(plan, Number.NaN, 'Note')).toBe(plan);
  });
});

it('manages gym workouts and removes all week references while keeping other sessions', () => {
  const blank = freeze(newPlan('p'));
  const created = freeze(createGymWorkout(blank, gym.workoutId));
  expect(created.workouts[0]).toEqual({
    id: gym.workoutId, name: 'New workout', focus: '', minutes: 45, warmup: 'upper', cooldown: 'cool-upper',
    items: [], groups: {},
  });
  expect(createGymWorkout(created, gym.workoutId, 'Duplicate')).toBe(created);
  const patch = freeze({
    name: 'Legs', title: 'Leg day', focus: 'Quads', minutes: 55, warmup: 'lower',
    cooldown: 'cool-lower', optional: true, groups: { a: 'Alternate' },
  });
  const updated = freeze(updateGymWorkout(created, gym.workoutId, patch));
  expect(updated.workouts[0]).toMatchObject(patch);
  expect(updated.workouts[0].groups).not.toBe(patch.groups);
  expect(updateGymWorkout(updated, 'missing', patch)).toBe(updated);
  const sameIdSport = { kind: 'sport', sessionId: gym.workoutId } satisfies SessionRef;
  let planned = createSportSession(updated, sameIdSport.sessionId, 'football');
  planned = addSessionToDay(addSessionToDay(addSessionToDay(planned, 0, gym), 2, gym), 2, sameIdSport);
  const removed = removeGymWorkout(freeze(planned), gym.workoutId);
  expect(removed.workouts).toEqual([]);
  expect(removed.week[0].sessions).toEqual([]);
  expect(removed.week[2].sessions).toEqual([{ ref: sameIdSport }]);
  expect(removeGymWorkout(removed, 'missing')).toBe(removed);
});

it('suggests checklists by the share of lower-body hard sets', () => {
  const find = (id: string): ExerciseDef | undefined => {
    const exercise = findExercise(id);
    return id === 'curl' && exercise ? { ...exercise, primary: 'adductors' } : exercise;
  };
  const plan = freeze(withItems());
  const mixed = plan.workouts[0];
  expect(suggestChecklists(mixed, find)).toEqual({ warmup: 'lower', cooldown: 'cool-lower' });
  const upper = updateWorkoutItem(plan, gym.workoutId, mixed.items[0].key, { sets: 4 });
  expect(suggestChecklists(upper.workouts[0], find)).toEqual({ warmup: 'upper', cooldown: 'cool-upper' });
  expect(suggestChecklists(withSessions().workouts[0], find)).toEqual({ warmup: 'upper', cooldown: 'cool-upper' });
});

describe('workout items', () => {
  it('adds loggable exercises once, preserves the picker defaults and skips occupied keys', () => {
    const find = (id: string) => {
      const def = findExercise(id);
      if (id === 'curl' && def) return { ...def, dose: 'Each side', perSide: true };
      if (id === 'rdl' && def) return { ...def, archived: true };
      return def;
    };
    const initial = addExercisesToWorkout(withSessions(), gym.workoutId, ['incline'], find).plan;
    const workouts = initial.workouts.map((w) => ({ ...w, items: [{ ...w.items[0], key: '2' }] }));
    const plan = freeze({ ...initial, workouts });
    const result = addExercisesToWorkout(plan, gym.workoutId, ['incline', 'curl', 'curl', 'c_er', 'd_jog', 's_calf', 'rdl', 'missing'], find);
    expect(result.added).toBe(2);
    expect(result.plan.workouts[0].items).toEqual([
      { key: '2', exerciseId: 'incline', sets: 3, repsMin: 8, repsMax: 12, rir: '2', restSec: 120, cue: '' },
      { key: '3', exerciseId: 'curl', sets: 3, repsMin: 10, repsMax: 15, rir: '2', restSec: 75, cue: 'Each side', perSide: true },
      expect.objectContaining({ key: '4', exerciseId: 'c_er', sets: 3, rir: '2', restSec: 30 }),
    ]);
    expect(addExercisesToWorkout(plan, 'missing', ['curl'], find)).toEqual({ plan, added: 0 });
    expect(addExercisesToWorkout(plan, gym.workoutId, ['incline'], find).plan).toBe(plan);
  });

  it('clamps set, rep and rest edits and can reorder or remove items by their stable keys', () => {
    const plan = freeze(withItems());
    const key = plan.workouts[0].items[0].key;
    const high = freeze(updateWorkoutItem(plan, gym.workoutId, key, { sets: 99, repsMin: 200, repsMax: 1, restSec: 900, rir: '3' }));
    expect(high.workouts[0].items[0]).toMatchObject({ sets: 10, repsMin: 100, repsMax: 100, restSec: 600, rir: '3' });
    const low = freeze(updateWorkoutItem(high, gym.workoutId, key, { sets: 0, repsMin: -5, repsMax: 0, restSec: -8 }));
    expect(low.workouts[0].items[0]).toMatchObject({ sets: 1, repsMin: 1, repsMax: 1, restSec: 0 });
    const moved = freeze(moveWorkoutItem(low, gym.workoutId, 0, 2));
    expect(moved.workouts[0].items.map((item) => item.key)).toEqual(['2', '3', key]);
    expect(removeWorkoutItem(moved, gym.workoutId, key).workouts[0].items.map((item) => item.key)).toEqual(['2', '3']);
    expect(moveWorkoutItem(moved, gym.workoutId, 0, 3)).toBe(moved);
    expect(updateWorkoutItem(moved, gym.workoutId, 'missing', { sets: 4 })).toBe(moved);
    expect(removeWorkoutItem(moved, gym.workoutId, 'missing')).toBe(moved);
  });

  it('pairs items with group notes and cleans up a group when only one item remains', () => {
    const plan = freeze(withItems());
    const paired = freeze(setSuperset(plan, gym.workoutId, ['1', '2'], true));
    const group = paired.workouts[0].items[0].group!;
    expect(group).toBeTruthy();
    expect(paired.workouts[0].items[1].group).toBe(group);
    expect(paired.workouts[0].groups).toHaveProperty(group);
    let three = updateGymWorkout(paired, gym.workoutId, { groups: { [group]: 'Alternate' } });
    three = freeze(setSuperset(freeze(three), gym.workoutId, ['1', '2', '3'], true));
    const unpaired = freeze(setSuperset(three, gym.workoutId, ['1'], false));
    expect(unpaired.workouts[0].items.map((item) => item.group)).toEqual([undefined, group, group]);
    expect(unpaired.workouts[0].groups[group]).toBe('Alternate');
    const removed = removeWorkoutItem(unpaired, gym.workoutId, '2');
    expect(removed.workouts[0].items[1]).not.toHaveProperty('group');
    expect(removed.workouts[0].groups).toEqual({});
    expect(setSuperset(three, gym.workoutId, ['1', 'missing'], true)).toBe(three);
    expect(setSuperset(three, gym.workoutId, ['1'], true)).toBe(three);
  });

  it('clears separated partners and their note after unpairing or moving an item', () => {
    const plan = withItems();
    const three = freeze(setSuperset(plan, gym.workoutId, ['1', '2', '3'], true));
    const pair = freeze(setSuperset(plan, gym.workoutId, ['1', '2'], true));
    const unpaired = setSuperset(three, gym.workoutId, ['2'], false);
    const moved = moveWorkoutItem(pair, gym.workoutId, 2, 1);
    for (const { workouts: [workout] } of [unpaired, moved]) {
      expect(workout.items.every((item) => !('group' in item))).toBe(true);
      expect(workout.groups).toEqual({});
    }
  });

  it('keeps the note on only one run when a longer group is separated', () => {
    const base = addExercisesToWorkout(withItems(), gym.workoutId, ['benchpress', 'rdl'], findExercise).plan;
    const keys = base.workouts[0].items.map(({ key }) => key);
    expect(keys).toHaveLength(5);
    const five = setSuperset(base, gym.workoutId, keys, true);
    const group = five.workouts[0].items[0].group!;
    const noted = freeze(updateGymWorkout(five, gym.workoutId, { groups: { [group]: 'Alternate' } }));
    const [workout] = setSuperset(noted, gym.workoutId, [keys[2]], false).workouts;
    expect(workout.items.map((item) => item.group)).toEqual([group, group, undefined, undefined, undefined]);
    expect(workout.groups).toEqual({ [group]: 'Alternate' });
  });
});

describe('shifting workout items', () => {
  it.each([
    { key: '1', direction: 1, order: ['2', '1', '3'] },
    { key: '3', direction: -1, order: ['1', '3', '2'] },
  ] as const)('swaps adjacent single items when shifting $key by $direction', ({ key, direction, order }) => {
    const plan = freeze(withItems());
    const shifted = shiftWorkoutItem(plan, gym.workoutId, key, direction);
    expect(shifted.workouts[0].items.map((item) => item.key)).toEqual(order);
  });

  it.each([
    { key: '2', direction: 1, order: ['1', '3', '2', '4', '5', '6'] },
    { key: '3', direction: -1, order: ['1', '3', '2', '4', '5', '6'] },
    { key: '1', direction: 1, order: ['2', '3', '1', '4', '5', '6'] },
    { key: '2', direction: -1, order: ['2', '3', '1', '4', '5', '6'] },
    { key: '3', direction: 1, order: ['1', '4', '5', '2', '3', '6'] },
    { key: '4', direction: -1, order: ['1', '4', '5', '2', '3', '6'] },
    { key: '5', direction: 1, order: ['1', '2', '3', '6', '4', '5'] },
    { key: '6', direction: -1, order: ['1', '2', '3', '6', '4', '5'] },
  ] as const)('preserves supersets when shifting $key by $direction', ({ key, direction, order }) => {
    let plan = addExercisesToWorkout(withItems(), gym.workoutId, ['benchpress', 'rdl', 'legpress'], findExercise).plan;
    plan = setSuperset(setSuperset(plan, gym.workoutId, ['2', '3'], true), gym.workoutId, ['4', '5'], true);
    const groups = { 'superset-2': 'First pair', 'superset-4': 'Second pair' };
    plan = freeze(updateGymWorkout(plan, gym.workoutId, { groups }));
    const [workout] = shiftWorkoutItem(plan, gym.workoutId, key, direction).workouts;
    expect(workout.items).toEqual(order.map((itemKey) => plan.workouts[0].items[Number(itemKey) - 1]));
    expect(workout.groups).toBe(plan.workouts[0].groups);
  });

  it('returns the same plan at either end, with no items or when the workout or key is missing', () => {
    const plan = freeze(setSuperset(withItems(), gym.workoutId, ['1', '2', '3'], true));
    expect(shiftWorkoutItem(plan, gym.workoutId, '1', -1)).toBe(plan);
    expect(shiftWorkoutItem(plan, gym.workoutId, '3', 1)).toBe(plan);
    expect(shiftWorkoutItem(plan, gym.workoutId, 'missing', 1)).toBe(plan);
    expect(shiftWorkoutItem(plan, 'missing', '1', 1)).toBe(plan);
    const empty = freeze(withSessions());
    expect(shiftWorkoutItem(empty, gym.workoutId, '1', -1)).toBe(empty);
  });
});

it('uses sport defaults, clears empty overrides and removes only references to the deleted sport', () => {
  const plan = freeze(withSessions());
  expect(plan.sports[0]).toEqual({ id: sport.sessionId, name: 'Running', sport: 'running', minutes: 30 });
  const football = freeze(createSportSession(plan, 'ball', 'football'));
  expect(football.sports[1]).toEqual({ id: 'ball', name: 'Football', sport: 'football', minutes: 60 });
  expect(createSportSession(football, 'ball', 'basketball')).toBe(football);
  const custom = freeze(updateSportSession(football, sport.sessionId, {
    name: 'Intervals', minutes: 42, warmup: 'running-warmup', cooldown: 'running-cooldown',
  }));
  expect(custom.sports[0]).toMatchObject({ name: 'Intervals', minutes: 42, warmup: 'running-warmup', cooldown: 'running-cooldown' });
  const cleared = freeze(updateSportSession(custom, sport.sessionId, { minutes: null, warmup: '', cooldown: null }));
  expect(cleared.sports[0]).toEqual({ id: sport.sessionId, name: 'Intervals', sport: 'running' });
  expect(updateSportSession(cleared, 'ball', { sport: 'basketball' }).sports[1].name).toBe('Basketball');
  expect(updateSportSession(cleared, 'missing', { minutes: 5 })).toBe(cleared);
  const planned = addSessionToDay(addSessionToDay(addSessionToDay(cleared, 0, sport), 5, sport), 5, gym);
  const removed = removeSportSession(freeze(planned), sport.sessionId);
  expect(removed.sports.map((s) => s.id)).toEqual(['ball']);
  expect(removed.week[0].sessions).toEqual([]);
  expect(removed.week[5].sessions).toEqual([{ ref: gym }]);
  expect(removeSportSession(removed, 'missing')).toBe(removed);
});

it('prunes removed sports from the fallback picker and keeps optional sports and unscheduled gym workouts', () => {
  const retained = { kind: 'sport', sessionId: 'optional' } satisfies SessionRef;
  let plan = createSportSession(withItems(), retained.sessionId, 'running');
  plan = addSessionToDay(addSessionToDay(plan, 0, sport), 6, retained, true);
  plan = freeze(removeSessionFromDay(plan, 0, 0));
  const monday = '2026-11-23';
  expect(sportSessionForToday(plan, 'running', monday)?.id).toBe(sport.sessionId);

  const pruned = pruneUnscheduledSports(plan);
  expect(pruned.sports).toEqual([plan.sports[1]]);
  expect(pruned.week).toBe(plan.week);
  expect(pruned.workouts).toBe(plan.workouts);
  expect(sportSessionForToday(pruned, 'running', monday)?.id).toBe(retained.sessionId);
  expect(pruneUnscheduledSports(pruned)).toBe(pruned);
});

it('sets progression, whole lighter weeks and finite targets, including signed weight change', () => {
  const plan = freeze(newPlan('p'));
  const maintain = freeze(setProgression(plan, 'maintain'));
  expect(maintain.progression).toBe('maintain');
  const lighter = freeze(setLighterWeek(maintain, 4));
  expect(lighter.lighterWeekEvery).toBe(4);
  expect(setLighterWeek(lighter, 8).lighterWeekEvery).toBe(8);
  expect(setLighterWeek(lighter, null)).not.toHaveProperty('lighterWeekEvery');
  for (const invalid of [3, 9, 5.5, Infinity]) expect(setLighterWeek(lighter, invalid)).toBe(lighter);
  const cycle = freeze(examplePlan('court-ready')!);
  expect(setLighterWeek(cycle, 6)).toBe(cycle);
  expect(setLighterWeek(cycle, null)).toBe(cycle);
  const targets = freeze({ kcal: 2300, kcalRestDay: 0, proteinG: Infinity, steps: -1, stepsSportDay: 9000, weightPctPerWeek: [0.1, 0.2] as [number, number] });
  const targeted = freeze(setTargets(lighter, targets));
  expect(targeted.targets).toEqual({ kcal: 2300, stepsSportDay: 9000, weightPctPerWeek: [0.1, 0.2] });
  expect(targeted.targets?.weightPctPerWeek).not.toBe(targets.weightPctPerWeek);
  expect(setTargets(targeted, { weightPctPerWeek: [-0.2, -0.5] }).targets?.weightPctPerWeek).toEqual([-0.5, -0.2]);
  expect(setTargets(targeted, { weightPctPerWeek: [0.1, 0] }).targets?.weightPctPerWeek).toEqual([0, 0.1]);
  expect(setTargets(targeted, { proteinG: NaN, weightPctPerWeek: [0.1, Infinity] })).not.toHaveProperty('targets');
});

it('summarizes the hybrid week, counts repeated work and flags legs before sport across Sunday', () => {
  let plan = copyPlan(examplePlan('muscle-mass')!, 'hybrid', 'Hybrid week');
  plan = { ...plan, week: newPlan('blank').week };
  const [push, pull, legs] = plan.workouts.map((w) => ({ kind: 'gym', workoutId: w.id }) as const);
  plan = createSportSession(createSportSession(plan, 'football', 'football'), 'run', 'running');
  const football = { kind: 'sport', sessionId: 'football' } satisfies SessionRef;
  plan = updateSportSession(plan, football.sessionId, { name: 'Club football', minutes: 75 });
  const week = [push, football, pull, null, legs, sport, null];
  week.forEach((ref, day) => { if (ref) plan = addSessionToDay(plan, day, ref); });
  const feedback = planFeedback(freeze(plan), findExercise);
  expect(feedback).toEqual({
    sessions: { gym: 3, sport: 2, optional: 0 },
    minutesPerDay: [55, 75, 55, 0, 55, 30, 0],
    muscleSets: plannedMuscleSets(plan, 'build', findExercise),
    warnings: [{ kind: 'legsBeforeSport', day: 4, sessionId: 'run' }],
  });
  expect(feedback.muscleSets.quads).toBeGreaterThan(0);
  const extra = freeze(addSessionToDay(addSessionToDay(addSessionToDay(plan, 6, legs), 0, football), 3, push, true));
  expect(planFeedback(extra, findExercise)).toMatchObject({
    sessions: { gym: 4, sport: 3, optional: 1 },
    minutesPerDay: [130, 75, 55, 55, 55, 30, 55],
    warnings: [
      { kind: 'legsBeforeSport', day: 4, sessionId: 'run' },
      { kind: 'legsBeforeSport', day: 6, sessionId: 'football' },
    ],
  });
  const optionalLegs = setSessionOptional(plan, 4, 0, true);
  const optionalRun = setSessionOptional(plan, 5, 0, true);
  expect(planFeedback(optionalLegs, findExercise).warnings).toEqual([]);
  expect(planFeedback(optionalRun, findExercise).warnings).toEqual([]);
  expect(planFeedback(setSessionOptional(optionalLegs, 5, 0, true), findExercise).sessions)
    .toEqual({ gym: 2, sport: 1, optional: 2 });
});

it('validates only the listed structural problems', () => {
  const plan = freeze(withItems());
  const workout = plan.workouts[0];
  const item = workout.items[0];
  expect(validatePlan(newPlan('blank'))).toEqual([]);
  expect(validatePlan(plan)).toEqual([]);
  expect(validatePlan({ ...plan, name: ' ' })).toEqual(['emptyName']);
  expect(validatePlan({ ...plan, name: 'x'.repeat(41) })).toEqual(['nameTooLong']);
  expect(validatePlan({ ...plan, week: plan.week.slice(1) })).toEqual(['invalidWeekLength']);
  expect(validatePlan({ ...addSessionToDay(plan, 0, gym), workouts: [] })).toEqual(['invalidSessionReference']);
  expect(validatePlan({ ...addSessionToDay(plan, 0, sport), sports: [] })).toEqual(['invalidSessionReference']);
  expect(validatePlan({ ...plan, workouts: [workout, workout] })).toEqual(['duplicateWorkoutId']);
  expect(validatePlan({ ...plan, sports: [...plan.sports, plan.sports[0]] })).toEqual(['duplicateSportSessionId']);
  expect(validatePlan({ ...plan, workouts: [{ ...workout, items: [item, item] }] })).toEqual(['duplicateItemKey']);
  expect(validatePlan({ ...plan, lighterWeekEvery: 4.5 })).toEqual(['invalidLighterWeek']);
  expect(validatePlan({ ...plan, workouts: [{ ...workout, items: [{ ...item, sets: 0 }] }] })).toEqual(['invalidSets']);
  expect(validatePlan({ ...plan, workouts: [{ ...workout, items: [{ ...item, repsMin: 13, repsMax: 12 }] }] })).toEqual(['invalidReps']);
});
