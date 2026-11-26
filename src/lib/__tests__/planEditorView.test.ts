import { expect, it } from '@jest/globals';

import { findExercise } from '@/lib/exerciseCatalog';
import {
  addExercisesToWorkout, addSessionToDay, createGymWorkout, createSportSession, newPlan,
  renamePlan, updateGymWorkout, updateSportSession,
} from '@/lib/planEdit';
import {
  checklistChoices, editorDay, editorNumberChange, editorSaveProblem, editorTotals, editorWeek, fieldNumber,
  plansExitRoutes, pruneEmptyWorkouts, resolveDraftChecklists, setEditorSessionOptional,
} from '@/lib/planEditorView';

const gym = { kind: 'gym', workoutId: 'gym' } as const;
const sport = { kind: 'sport', sessionId: 'sport' } as const;

it('exits to plans and removes editor history whether plans was visited or not', () => {
  const tabs = { name: '(tabs)', key: 'tabs' };
  const plans = { name: 'plans/index', key: 'plans' };
  const editor = { name: 'plans/editor/week', key: 'week' };
  const options = { name: 'plans/editor/options', key: 'options' };
  const detail = { name: 'plans/[id]/index', key: 'detail' };
  expect(plansExitRoutes([tabs, plans, editor, options])).toEqual([tabs, plans]);
  expect(plansExitRoutes([tabs, plans, detail])).toEqual([tabs, plans]);
  expect(plansExitRoutes([editor, options])).toEqual([{ name: 'plans/index' }]);
  expect(plansExitRoutes([detail])).toEqual([{ name: 'plans/index' }]);
  expect(plansExitRoutes([tabs, editor, plans, options])).toEqual([tabs, { name: 'plans/index' }]);
});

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

it('prunes only empty gym workouts without a gym reference on any day', () => {
  let plan = createGymWorkout(createGymWorkout(legs(), 'scheduled'), sport.sessionId);
  plan = createSportSession(plan, sport.sessionId, 'running');
  plan = addSessionToDay(plan, 6, { kind: 'gym', workoutId: 'scheduled' }, true);
  plan = addSessionToDay(plan, 0, sport);
  const prepared = pruneEmptyWorkouts(plan);
  expect(prepared.workouts.map(({ id }) => id)).toEqual([gym.workoutId, 'scheduled']);
  expect(plan.workouts).toHaveLength(3);
  expect(prepared.week).toBe(plan.week);
  expect(prepared.sports).toBe(plan.sports);
  expect(pruneEmptyWorkouts(prepared)).toBe(prepared);
});

it('parses signed decimal targets and rejects partial numbers and invalid day links', () => {
  expect(fieldNumber('-0,5')).toBe(-0.5);
  expect(fieldNumber('0')).toBe(0);
  for (const value of ['', '-', '4.', '1e2', 'Infinity']) expect(fieldNumber(value)).toBeUndefined();
  expect(editorDay('0')).toBe(0);
  expect(editorDay('6')).toBe(6);
  for (const day of [undefined, '', '7', '01', '-1']) expect(editorDay(day)).toBe(-1);
});

it('keeps the draft value on invalid input and clears only optional fields', () => {
  const range = { min: 1, max: 10 };
  for (const text of ['', '-', '0', '11', '2.5']) expect(editorNumberChange(text, range)).toBeUndefined();
  expect(editorNumberChange('10', range)).toEqual({ value: 10 });
  expect(editorNumberChange('', { ...range, optional: true })).toEqual({ value: undefined });
  expect(editorNumberChange('-0,5', { min: -10, max: 10, decimal: true })).toEqual({ value: -0.5 });
});
