import { beforeEach, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { examplePlan } from '@/data/plan-templates';
import { STORE_KEY } from '@/lib/channel';
import { newPlan, removeGymWorkout, removeSportSession, removeWorkoutItem, renamePlan, updateGymWorkout } from '@/lib/planEdit';
import type { Plan, Workout } from '@/lib/types';
import { DATA_VERSION } from '@/store/migrations';
import { keepSafetyCopy } from '@/store/safetyCopy';
import { useStore } from '@/store/useStore';
import exportV6 from './fixtures/export-v6.json';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const state = useStore.getState;
const draft = (): Plan => state().planDraft!;

beforeEach(async () => {
  await AsyncStorage.clear();
  state().resetAll();
});

it('starts one blank draft, rejects an unknown source and ignores writes to another id', () => {
  const before = state();
  expect(state().beginPlanDraft('unknown')).toBe(false);
  expect(state().beginPlanDraft('unknown', true)).toBe(false);
  state().setPlanDraft(newPlan('different'));
  expect(state()).toBe(before);
  expect(state().beginPlanDraft()).toBe(true);
  expect(draft()).toEqual(newPlan(draft().id, 'My training week'));
  expect(draft().id).toBeTruthy();
  expect(before.plans.some((p) => p.id === draft().id)).toBe(false);
  const started = state();
  expect(state().beginPlanDraft()).toBe(false);
  expect(state().beginPlanDraft('court-ready', true)).toBe(false);
  state().setPlanDraft(newPlan('different'));
  expect(state()).toBe(started);
});

it('deep-copies an example for editing and only replaces its saved slot on save', () => {
  expect(state().startPlanWorkout('court-ready', 'uppera')).toBe(true);
  const { plans, activePlanId, planState, settings, active, activeSport, workouts } = state();
  const original = plans[0];
  expect(state().beginPlanDraft(original.id)).toBe(true);
  expect(draft()).toEqual(original);
  expect(draft().example).toBe('court-ready');
  expect(draft().workouts[0].items[0]).not.toBe(original.workouts[0].items[0]);
  expect(draft().week[0].sessions[0].ref).not.toBe(original.week[0].sessions[0].ref);
  const edited = renamePlan(updateGymWorkout(draft(), 'uppera', { name: 'Chest day' }), 'My week');
  state().setPlanDraft(edited);
  expect(state().plans).toBe(plans);
  expect(state().plans.find((p) => p.id === state().activePlanId)).toBe(original);
  expect(state().savePlanDraft()).toBe(true);
  expect(state().plans).toEqual([edited, ...plans.slice(1)]);
  expect(state().plans[1]).toBe(plans[1]);
  expect(state().planDraft).toBeNull();
  expect(state()).toMatchObject({ activePlanId, planState, settings, active, activeSport, workouts });
  expect(state().active).toBe(active);
  expect(state().planState).toBe(planState);
  expect(state().settings).toBe(settings);
});

it('copies into a fresh id, appends on save and starts the new plan only on activation', () => {
  const before = state();
  const source = before.plans[1];
  expect(state().beginPlanDraft(source.id, true)).toBe(true);
  const copy = draft();
  expect(copy.id).not.toBe(source.id);
  expect(copy.name).toBe(source.name + ' copy');
  expect(copy).not.toHaveProperty('example');
  expect(copy.workouts).toEqual(source.workouts);
  expect(copy.workouts).not.toBe(source.workouts);
  expect(state().savePlanDraft()).toBe(true);
  expect(state().plans).toEqual([...before.plans, copy]);
  expect(state().planDraft).toBeNull();
  expect(state().activePlanId).toBe(before.activePlanId);
  expect(state().planState).toBe(before.planState);
  expect(state().planState[copy.id]).toBeUndefined();
  expect(state().activatePlan(copy.id, 'continue')).toBe(true);
  expect(state().planState[copy.id].start).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

it('refuses to save without a valid draft and discards without editing saved data', () => {
  const before = state();
  expect(state().savePlanDraft()).toBe(false);
  expect(state()).toBe(before);
  state().beginPlanDraft('court-ready');
  state().setPlanDraft(renamePlan(draft(), '   '));
  const invalid = state();
  expect(state().savePlanDraft()).toBe(false);
  expect(state()).toBe(invalid);
  state().discardPlanDraft();
  expect(state()).toEqual(before);
});

it('persists unfinished changes and loads them from storage', async () => {
  state().beginPlanDraft('court-ready');
  state().setPlanDraft(renamePlan(draft(), 'Unfinished week'));
  const expected = draft();
  const saved = (await AsyncStorage.getItem(STORE_KEY))!;
  expect(JSON.parse(saved)).toMatchObject({ version: DATA_VERSION, state: { planDraft: expected } });
  state().resetAll();
  expect(state().planDraft).toBeNull();
  await AsyncStorage.setItem(STORE_KEY, saved);
  await useStore.persist.rehydrate();
  expect(draft()).toEqual(expected);
  expect(state().plans[0].name).toBe('Court-Ready');
});

it.each([false, 'bad', [], { workouts: [], sports: [], week: [] }])('drops a junk draft on hydration (%j)', async (planDraft) => {
  state().beginPlanDraft();
  const saved = JSON.parse((await AsyncStorage.getItem(STORE_KEY))!);
  await AsyncStorage.setItem(STORE_KEY, JSON.stringify({ ...saved, state: { ...saved.state, planDraft } }));
  await useStore.persist.rehydrate();
  expect(state().planDraft).toBeNull();
  expect(state().plans[0]).toEqual(examplePlan('court-ready'));
});

it('omits the draft from backups and drops it when importing or restoring a safety copy', async () => {
  state().beginPlanDraft('court-ready');
  state().setPlanDraft(renamePlan(draft(), 'Before update'));
  const saved = JSON.parse((await AsyncStorage.getItem(STORE_KEY))!);
  await keepSafetyCopy(saved.state, DATA_VERSION);
  expect(JSON.parse(state().exportData())).not.toHaveProperty('planDraft');
  expect(state().importData(JSON.stringify({ ...exportV6, planDraft: draft() })).ok).toBe(true);
  expect(state().planDraft).toBeNull();
  expect(state().plans).toEqual(exportV6.plans);
  state().beginPlanDraft();
  expect((await state().restoreSafetyCopy()).ok).toBe(true);
  expect(state().planDraft).toBeNull();
  expect(state().plans[0]).toEqual(examplePlan('court-ready'));
});

it('clears a draft only when deleting the saved plan it edits', () => {
  state().beginPlanDraft('definition');
  const pending = draft();
  expect(state().deletePlan('muscle-mass')).toBe(true);
  expect(state().planDraft).toBe(pending);
  expect(state().deletePlan('definition')).toBe(true);
  expect(state().planDraft).toBeNull();
});

it('resets by example marker, keeps the saved id and clears only its own draft', () => {
  const original = examplePlan('definition')!;
  const renamed = { ...original, id: 'other-id', name: 'My definition', workouts: [], week: newPlan('blank').week };
  const custom = newPlan('custom');
  useStore.setState({ plans: [...state().plans.slice(0, 2), renamed, custom] });
  expect(state().resetExamplePlan('definition')).toBe(false);
  expect(state().resetExamplePlan(custom.id)).toBe(false);
  state().beginPlanDraft('muscle-mass');
  const unrelated = draft();
  expect(state().resetExamplePlan(renamed.id)).toBe(true);
  expect(state().plans[2]).toEqual({ ...original, id: renamed.id });
  expect(state().planDraft).toBe(unrelated);
  state().discardPlanDraft();
  state().beginPlanDraft(renamed.id);
  const { activePlanId, planState, workouts } = state();
  expect(state().resetExamplePlan(renamed.id)).toBe(true);
  expect(state().planDraft).toBeNull();
  expect(state().activePlanId).toBe(activePlanId);
  expect(state().planState).toBe(planState);
  expect(state().workouts).toBe(workouts);
});

it('adds exercises only to the draft and removes an archived custom exercise from it', () => {
  const plan = state().plans[0];
  const workoutId = plan.workouts[0].id;
  const result = state().createCustomExercise({ name: 'Test slide', primary: 'quads', equipment: 'band', tracking: 'reps' });
  if (!result.ok) throw new Error(result.error);
  const { id } = result;
  expect(state().addDraftExercises(workoutId, [id])).toBe(0);
  state().beginPlanDraft(plan.id);
  expect(state().addDraftExercises('missing', [id])).toBe(0);
  expect(state().addDraftExercises(workoutId, [id, id, 'd_jog'])).toBe(1);
  expect(state().addDraftExercises(workoutId, [id])).toBe(0);
  expect(state().plans[0]).toBe(plan);
  expect(draft().workouts[0].items.at(-1)?.exerciseId).toBe(id);
  expect(state().removeCustomExercise(id)).toBe(true);
  expect(draft().workouts[0].items).toEqual(plan.workouts[0].items);
  expect(state().addDraftExercises(workoutId, [id])).toBe(0);
  expect(state().customExercises[0]).toMatchObject({ id, archived: true });
});

it('adds exercises to the saved plan and matching draft together so they survive a draft save', () => {
  const plan = state().plans[0];
  const { id: workoutId, items } = plan.workouts[0];
  state().beginPlanDraft(plan.id);
  state().setPlanDraft(removeWorkoutItem(draft(), workoutId, items[0].key));
  state().addDraftExercises(workoutId, ['pullup']);

  const listener = jest.fn();
  const unsubscribe = useStore.subscribe(listener);
  const added = state().addPlanExercises(plan.id, workoutId, [items[0].exerciseId, 'pushup', 'pullup']);
  unsubscribe();

  expect(added).toBe(2);
  expect(listener).toHaveBeenCalledTimes(1);
  expect(state().plans[0].workouts[0].items.slice(-2).map((item) => item.exerciseId)).toEqual(['pushup', 'pullup']);
  const expected = [...items.slice(1).map((item) => item.exerciseId), 'pullup', 'pushup'];
  expect(draft().workouts[0].items.map((item) => item.exerciseId)).toEqual(expected);
  expect(state().savePlanDraft()).toBe(true);
  expect(state().plans[0].workouts[0].items.map((item) => item.exerciseId)).toEqual(expected);
});

it('leaves a draft copy and a matching draft without the workout untouched by saved additions', () => {
  const plan = state().plans[0];
  const workoutId = plan.workouts[0].id;
  state().beginPlanDraft(plan.id, true);
  const copy = draft();
  expect(state().addPlanExercises(plan.id, workoutId, ['pushup'])).toBe(1);
  expect(draft()).toBe(copy);

  state().discardPlanDraft();
  state().beginPlanDraft(plan.id);
  state().setPlanDraft(removeGymWorkout(draft(), workoutId));
  const withoutWorkout = draft();
  expect(state().addPlanExercises(plan.id, workoutId, ['pullup'])).toBe(1);
  expect(draft()).toBe(withoutWorkout);
});

it('keeps finished gym and sport records deep-equal through rename, save, reset and removal', () => {
  const planId = 'court-ready';
  const gym: Workout = {
    id: 'finished-lift', name: 'Original gym name', planId, planName: 'Court-Ready', sessionId: 'uppera',
    startedAt: 3000, finishedAt: 4000,
    exercises: [{
      id: 'lift', exerciseId: 'incline', itemKey: '1', restSec: 120, pain: null, note: '',
      sets: [{ id: 'set', type: 'normal', weight: 12, reps: 9, rir: 2, done: true }],
    }],
  };
  const sport: Workout = {
    id: 'finished-sport', name: 'Original sport name', planId, planName: 'Court-Ready', sessionId: 'volleyball',
    kind: 'sport', sport: 'volleyball', startedAt: 1000, finishedAt: 2000, exercises: [], minutes: 60, effort: 6,
  };
  const history = [gym, sport];
  const snapshot: unknown = JSON.parse(JSON.stringify(history));
  useStore.setState({ workouts: history });
  const checkHistory = () => {
    expect(state().workouts).toBe(history);
    expect(state().workouts).toEqual(snapshot);
  };

  expect(state().beginPlanDraft(planId)).toBe(true);
  checkHistory();
  state().setPlanDraft(renamePlan(updateGymWorkout(draft(), 'uppera', { name: 'Renamed gym' }), 'Renamed plan'));
  checkHistory();
  expect(state().savePlanDraft()).toBe(true);
  expect(state().plans[0].workouts[0].name).toBe('Renamed gym');
  checkHistory();
  expect(state().resetExamplePlan(planId)).toBe(true);
  checkHistory();
  expect(state().beginPlanDraft(planId)).toBe(true);
  state().setPlanDraft(removeSportSession(removeGymWorkout(draft(), 'uppera'), 'volleyball'));
  checkHistory();
  expect(state().savePlanDraft()).toBe(true);
  expect(state().plans[0].workouts.some((w) => w.id === 'uppera')).toBe(false);
  expect(state().plans[0].sports.some((s) => s.id === 'volleyball')).toBe(false);
  checkHistory();
  expect(state().deletePlan(planId, 'definition')).toBe(true);
  checkHistory();
});
