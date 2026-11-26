import { expect, it } from '@jest/globals';

import { findExercise } from '@/lib/exerciseCatalog';
import {
  addExercisesToWorkout, addSessionToDay, createGymWorkout, createSportSession, newPlan,
  renamePlan, updateGymWorkout, updateSportSession,
} from '@/lib/planEdit';
import {
  checklistChoices, editorDay, editorSaveProblem, editorTotals, editorWeek, exerciseRepPatch, fieldNumber,
  resolveDraftChecklists, setEditorSessionOptional,
} from '@/lib/planEditorView';

const gym = { kind: 'gym', workoutId: 'gym' } as const;
const sport = { kind: 'sport', sessionId: 'sport' } as const;

function legs() {
  const plan = createGymWorkout(newPlan('p'), gym.workoutId, 'Legs');
  return addExercisesToWorkout(plan, gym.workoutId, ['legpress', 'rdl'], findExercise).plan;
}

it('shows the Monday-first schedule and excludes optional sessions from the time and warnings', () => {
  let plan = createSportSession(legs(), sport.sessionId, 'running');
  plan = updateSportSession(plan, sport.sessionId, { name: 'Easy run' });
  plan = addSessionToDay(addSessionToDay(addSessionToDay(plan, 6, gym), 0, sport), 0, gym, true);
  const week = editorWeek(plan);
  expect(week[0]).toMatchObject({
    day: 0, name: 'Monday', short: 'MON',
    sessions: [{ ref: sport, name: 'Easy run', minutes: 30, optional: false }, { ref: gym, optional: true }],
  });
  expect(week[1].sessions).toEqual([]);
  const totals = editorTotals(plan, findExercise, week);
  expect(totals.lines).toEqual([
    { label: 'Gym sessions', value: '1' },
    { label: 'Sport sessions', value: '1' },
    { label: 'Optional sessions', value: '1' },
    { label: 'Planned time', value: '1h 15m' },
  ]);
  expect(totals.warnings).toEqual(['Sunday trains legs before Easy run.']);
  expect(totals.muscles).toEqual(expect.arrayContaining([expect.objectContaining({ label: 'Hamstrings' })]));
});

it('can make one occurrence of an older optional workout required', () => {
  let plan = updateGymWorkout(legs(), gym.workoutId, { optional: true });
  plan = addSessionToDay(addSessionToDay(plan, 0, gym), 2, gym);
  expect(editorWeek(plan)[0].sessions[0].optional).toBe(true);
  const updated = editorWeek(setEditorSessionOptional(plan, 0, 0, false));
  expect(updated[0].sessions[0].optional).toBe(false);
  expect(updated[2].sessions[0].optional).toBe(true);
});

it('explains structural and incomplete draft problems in plain words', () => {
  const blank = newPlan('p');
  expect(editorSaveProblem(renamePlan(blank, ''))).toBe('Give the plan a name in Plan options.');
  expect(editorSaveProblem(blank)).toBe('Add at least one session to the week.');
  expect(editorSaveProblem(addSessionToDay(createGymWorkout(blank, gym.workoutId, 'Legs'), 0, gym)))
    .toBe('Add an exercise to Legs.');
  expect(editorSaveProblem(addSessionToDay(legs(), 0, gym))).toBeUndefined();
});

it('resolves automatic gym checklists on save and preserves an explicit choice', () => {
  const plan = updateGymWorkout(legs(), gym.workoutId, { warmup: '', cooldown: 'cool-upper' });
  const resolved = resolveDraftChecklists(plan, findExercise);
  expect(resolved.workouts[0]).toMatchObject({ warmup: 'lower', cooldown: 'cool-upper' });
  expect(plan.workouts[0].warmup).toBe('');
  expect(checklistChoices('gym', 'warmup', 'lower').map(({ value }) => value)).toEqual(['', 'upper', 'lower']);
  expect(checklistChoices('sport', 'warmup', 'game').map(({ value }) => value)).toContain('game');
});

it('parses signed decimal targets and rejects partial numbers and invalid day links', () => {
  expect(fieldNumber('-0,5')).toBe(-0.5);
  expect(fieldNumber('0')).toBe(0);
  for (const value of ['', '-', '4.', '1e2', 'Infinity']) expect(fieldNumber(value)).toBeUndefined();
  expect(editorDay('0')).toBe(0);
  expect(editorDay('6')).toBe(6);
  for (const day of [undefined, '', '7', '01', '-1']) expect(editorDay(day)).toBe(-1);
});

it('holds unfinished rep ranges until both bounds are valid together', () => {
  const [item] = legs().workouts[0].items;
  expect(exerciseRepPatch(item, { repsMax: undefined })).toBeUndefined();
  expect(exerciseRepPatch(item, { repsMax: 5 })).toBeUndefined();
  expect(exerciseRepPatch(item, { repsMin: 4, repsMax: 5 })).toEqual({ repsMin: 4, repsMax: 5 });
});
