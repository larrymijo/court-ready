import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { COURT_READY_PLAN } from '@/data/plan-templates/court-ready';
import { examplePlans } from '@/data/plan-templates';
import { newPlan } from '@/lib/planEdit';
import { DATA_VERSION, isNewerData, migrate } from '@/store/migrations';
import { readSafetyCopy } from '@/store/safetyCopy';
import { useStore } from '@/store/useStore';

// Made-up backups in the shapes the app has written. Not anyone's real data.
import activeWorkout from './fixtures/active-workout.json';
import exportV1 from './fixtures/export-v1.json';
import exportV2 from './fixtures/export-v2.json';
import exportV3 from './fixtures/export-v3.json';
import exportV4 from './fixtures/export-v4.json';
import exportV5 from './fixtures/export-v5.json';
import exportV6 from './fixtures/export-v6.json';
import exportV7 from './fixtures/export-v7.json';
import exportV8 from './fixtures/export-v8.json';
import exportV9 from './fixtures/export-v9.json';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

/** The settings versions 7 and 8 add. Everything else must come through as it was. */
const NEW_SETTINGS = { restSound: true, restFullScreen: false, restByExercise: {}, mealPresets: [] };

/** What version 1 of the app kept in the phone's storage. */
const v1State = {
  settings: exportV1.settings,
  workouts: exportV1.workouts,
  active: null,
  warmupChecked: [],
  body: exportV1.body,
  rest: null,
};

/** What version 2 kept, with a workout in progress. */
const v2State = {
  settings: exportV2.settings,
  workouts: exportV2.workouts,
  active: activeWorkout,
  warmupChecked: [0],
  body: exportV2.body,
  rest: null,
};

type AnyWorkout = { routineId?: string } & Record<string, unknown>;

/** A workout as version 3 links it: Court-Ready's routines gain the plan fields, nothing else changes. */
const linked = <W extends AnyWorkout>(w: W) =>
  w.routineId ? { ...w, planId: 'court-ready', planName: 'Court-Ready', sessionId: w.routineId } : w;

describe('migrate', () => {
  it('adds an empty custom catalog to version 4 backups and phone storage without changing prior data', () => {
    for (const old of [exportV4, { ...exportV4, active: activeWorkout, cooldownChecked: [0] }]) {
      const current = migrate(old, 4);
      expect(current).toEqual({ ...old, settings: { ...old.settings, ...NEW_SETTINGS }, customExercises: [], dayLogs: old.body, ...('active' in old ? { planDraft: null } : {}) });
      expect(current.workouts).toBe(old.workouts);
      expect(current.plans).toBe(old.plans);
      expect(migrate(current, 4)).toEqual(current);
    }
    expect(migrate(exportV5, 4).customExercises).toBe(exportV5.customExercises);
  });

  it('brings version 1 data up to date and leaves the rest alone', () => {
    expect(migrate(v1State, 1)).toEqual({
      ...v1State,
      settings: { ...exportV1.settings, lastExportAt: null, ...NEW_SETTINGS },
      customExercises: [],
      dayLogs: exportV1.body,
      workouts: exportV1.workouts.map(linked),
      plans: examplePlans(),
      activePlanId: 'court-ready',
      planState: { 'court-ready': { start: '2026-10-12' } },
      activeSport: null,
      cooldownChecked: [],
      planDraft: null,
    });
  });

  it('brings version 2 data up to date and leaves the rest alone', () => {
    expect(migrate(v2State, 2)).toEqual({
      ...v2State,
      settings: { ...exportV2.settings, ...NEW_SETTINGS },
      workouts: exportV2.workouts.map(linked),
      active: linked(activeWorkout),
      customExercises: [],
      dayLogs: exportV2.body,
      plans: examplePlans(),
      activePlanId: 'court-ready',
      planState: { 'court-ready': { start: '2026-10-12' } },
      activeSport: null,
      cooldownChecked: [],
      planDraft: null,
    });
  });

  it('is safe to run again on data that is already current', () => {
    for (const [state, version] of [
      [v1State, 1],
      [v2State, 2],
    ] as const) {
      const once = migrate(state, version);
      expect(migrate(once, DATA_VERSION)).toEqual(once);
      expect(migrate(once, 1)).toEqual(once);
      expect(migrate(once, 2)).toEqual(once);
    }
  });

  it('keeps fields it does not know about', () => {
    const out = migrate({ ...v1State, somethingNew: [1, 2], settings: { ...exportV1.settings, extra: 'x' } }, 1);
    expect(out.somethingNew).toEqual([1, 2]);
    expect((out.settings as Record<string, unknown>).extra).toBe('x');
  });

  it('leaves data from a newer app untouched', () => {
    const newer = { settings: { future: true }, workouts: [] };
    expect(isNewerData(DATA_VERSION + 1)).toBe(true);
    expect(isNewerData(DATA_VERSION)).toBe(false);
    expect(migrate(newer, DATA_VERSION + 1)).toEqual(newer);
  });

  it('treats a missing or broken version number as the first version', () => {
    expect(migrate(v1State, 0)).toEqual(migrate(v1State, 1));
    expect(migrate(v1State, Number.NaN)).toEqual(migrate(v1State, 1));
  });

  it('does not throw on unreadable data', () => {
    const empty = { settings: { lastExportAt: null, ...NEW_SETTINGS }, plans: examplePlans(), activePlanId: 'court-ready', planState: {}, customExercises: [], dayLogs: [] };
    expect(migrate(null, 1)).toEqual(empty);
    expect(migrate('nonsense', 1)).toEqual(empty);
    expect(migrate([1, 2], 2)).toEqual({ plans: examplePlans(), activePlanId: 'court-ready', planState: {}, customExercises: [], dayLogs: [] });
  });
});

describe('the step to version 9', () => {
  it('only takes the rest timer off the whole screen', () => {
    for (const old of [exportV8, { ...exportV8, active: activeWorkout, rest: null, warmupChecked: [] }]) {
      const out = migrate(old, 8);
      expect(out).toEqual({ ...old, settings: { ...exportV8.settings, restFullScreen: false } });
      for (const key of ['workouts', 'plans', 'dayLogs'] as const) expect(out[key]).toBe(exportV8[key]);
      expect(migrate(out, 8)).toEqual(out);
    }
  });

  it('leaves version 9 data as it is, a choice for the whole screen included', () => {
    const chosen = { ...exportV9, settings: { ...exportV9.settings, restFullScreen: true } };
    expect(migrate(chosen, 9)).toEqual(chosen);
  });

  it('leaves settings that it cannot read alone', () => {
    for (const settings of [undefined, null, 'x', [1]]) expect(migrate({ settings }, 8)).toEqual({ settings });
  });
});

describe('the step to version 8', () => {
  it.each([
    ['1', exportV1, 1],
    ['2', exportV2, 2],
    ['3', exportV3, 3],
    ['4', exportV4, 4],
    ['5', { ...exportV5, body: [{ date: '2026-11-18', weight: 72.5 }, { date: '2026-11-19', waist: 84 }] }, 5],
    ['6', exportV6, 6],
    ['7', exportV7, 7],
  ])('turns every weigh-in and waist value of version %s into a day log with the same date and number', (_name, file, version) => {
    const phone = { ...file, active: null, warmupChecked: [], rest: null };
    for (const old of [file, phone]) {
      const out = migrate(old, version);
      expect(file.body.length).toBeGreaterThan(0);
      expect(out.dayLogs).toEqual(file.body);
      // The old field stays as it was for one release.
      expect(out.body).toBe(file.body);
      expect((out.settings as { mealPresets: unknown }).mealPresets).toEqual([]);
      expect(migrate(out, version)).toEqual(out);
      expect(migrate(out, DATA_VERSION)).toEqual(out);
    }
  });

  it('changes nothing else in version 7 data', () => {
    const out = migrate(exportV7, 7);
    expect(out).toEqual({ ...exportV7, dayLogs: exportV7.body, settings: { ...exportV7.settings, mealPresets: [], restFullScreen: false } });
    for (const key of ['workouts', 'plans', 'planState', 'customExercises'] as const) expect(out[key]).toBe(exportV7[key]);
  });

  it('keeps day logs and meals that are already there', () => {
    expect(migrate(exportV8, 7)).toEqual({ ...exportV8, settings: { ...exportV8.settings, restFullScreen: false } });
    expect(migrate(exportV8, 1)).toMatchObject({ dayLogs: exportV8.dayLogs, settings: { mealPresets: exportV8.settings.mealPresets } });
  });

  it('leaves what it cannot read alone', () => {
    for (const body of [undefined, null, 'x', { a: 1 }]) {
      expect(migrate({ body, settings: 'x' }, 7)).toEqual({ body, settings: 'x', dayLogs: [] });
    }
  });
});

describe('the step to version 7', () => {
  it('adds the rest settings to a backup and to phone storage, and changes nothing else', () => {
    for (const old of [exportV6, { ...exportV6, active: activeWorkout, planDraft: null }]) {
      const out = migrate(old, 6);
      expect(out).toEqual({ ...old, settings: { ...exportV6.settings, ...NEW_SETTINGS }, dayLogs: exportV6.body });
      for (const key of ['workouts', 'plans', 'body', 'planState', 'customExercises'] as const) expect(out[key]).toBe(old[key]);
      expect(migrate(out, 6)).toEqual(out);
    }
  });

  it('keeps rest settings that are already there', () => {
    const { restSound, restByExercise } = exportV7.settings;
    expect(migrate(exportV7, 6).settings).toMatchObject({ restSound, restByExercise });
    expect(migrate(exportV8, 6)).toEqual({ ...exportV8, settings: { ...exportV8.settings, restFullScreen: false } });
  });

  it('leaves settings it cannot read alone', () => {
    for (const settings of [undefined, null, 'x', [1]]) expect(migrate({ settings, workouts: [] }, 6).settings).toEqual(settings);
  });
});

describe('the step to version 6', () => {
  it('adds an empty draft to v5 phone storage, never to a backup', () => {
    const saved = { ...exportV5, active: null };
    const upgraded = migrate(saved, 5);
    expect(upgraded).toEqual({ ...saved, settings: { ...exportV5.settings, ...NEW_SETTINGS }, dayLogs: exportV5.body, planDraft: null });
    expect(migrate(upgraded, 5)).toEqual(upgraded);
    expect(migrate(exportV5, 5)).toEqual({ ...exportV5, settings: { ...exportV5.settings, ...NEW_SETTINGS }, dayLogs: exportV5.body });
    expect(migrate(exportV5, 5)).not.toHaveProperty('planDraft');
  });

  it('keeps a draft already in phone storage', () => {
    const planDraft = newPlan('draft');
    const saved = { ...exportV5, active: null, planDraft };
    expect(migrate(saved, 5).planDraft).toBe(planDraft);
  });
});

describe('the step to version 3', () => {
  it('links only workouts with a routineId, and only with the three fields', () => {
    const out = migrate(v2State, 2);
    const workouts = out.workouts as AnyWorkout[];
    expect(workouts).toHaveLength(exportV2.workouts.length);
    exportV2.workouts.forEach((before, i) => {
      const after = workouts[i];
      if ('routineId' in before) {
        expect(after).toEqual({ ...before, planId: 'court-ready', planName: 'Court-Ready', sessionId: before.routineId });
        expect(Object.keys(after).filter((k) => !(k in before)).sort()).toEqual(['planId', 'planName', 'sessionId']);
      } else {
        expect(after).toEqual(before);
        expect(after).not.toHaveProperty('planId');
      }
    });
    expect(out.active).toEqual({ ...activeWorkout, planId: 'court-ready', planName: 'Court-Ready', sessionId: 'lower' });
    // The old fields stay for one more release.
    expect((out.settings as { programStart: string }).programStart).toBe('2026-10-12');
    expect(workouts.map((w) => w.routineId)).toEqual(exportV2.workouts.map((w) => ('routineId' in w ? w.routineId : undefined)));
  });

  it('does not add a workout in progress to a backup file', () => {
    const file = { settings: exportV2.settings, workouts: exportV2.workouts, body: exportV2.body };
    expect(migrate(file, 2)).not.toHaveProperty('active');
    expect(migrate({ ...file, active: null }, 2).active).toBeNull();
  });

  it('keeps plan data that is already there', () => {
    const plans = [{ id: 'mine', name: 'Mine', workouts: [], sports: [], week: [] }];
    const planState = { mine: { start: '2026-11-02' } };
    const out = migrate({ ...v2State, plans, activePlanId: 'mine', planState }, 2);
    expect(out.plans).toBe(plans);
    expect(out.activePlanId).toBe('mine');
    expect(out.planState).toBe(planState);
  });

  it('replaces plan data of the wrong basic type', () => {
    const out = migrate({ ...v2State, plans: { a: 1 }, activePlanId: 7, planState: [] }, 2);
    expect(out.plans).toEqual(examplePlans());
    expect(out.activePlanId).toBe('court-ready');
    expect(out.planState).toEqual({ 'court-ready': { start: '2026-10-12' } });
  });

  it('leaves a workout that already has a plan alone', () => {
    const w = { ...exportV2.workouts[0], planId: 'muscle-mass', planName: 'Muscle Mass Building', sessionId: 'mm-push' };
    expect((migrate({ workouts: [w] }, 2).workouts as unknown[])[0]).toBe(w);
  });

  it('keeps fields of workouts it does not know about', () => {
    const w = { ...exportV2.workouts[0], mood: 'great', exercises: [{ ...exportV2.workouts[0].exercises[0], tempo: '3-1-1' }] };
    expect((migrate({ workouts: [w] }, 2).workouts as unknown[])[0]).toEqual({
      ...w,
      planId: 'court-ready',
      planName: 'Court-Ready',
      sessionId: 'upperb',
    });
  });

  it('does not throw on unreadable parts, and leaves them alone', () => {
    const odd = [null, 3, 'text', [1], { name: 'No routine' }, { routineId: 5 }];
    const out = migrate({ workouts: odd, active: 'running', settings: [1], body: 'x' }, 2);
    expect(out.workouts).toEqual(odd);
    expect(out.active).toBe('running');
    expect(out.settings).toEqual([1]);
    expect(out.body).toBe('x');
    expect(out.planState).toEqual({});
    expect(migrate({ workouts: 'nope', settings: { programStart: 20261012 } }, 2)).toMatchObject({
      workouts: 'nope',
      planState: {},
    });
    expect(() => migrate(undefined, 2)).not.toThrow();
    expect(() => migrate(42, 1)).not.toThrow();
  });

  it('saves copies of the examples, never the templates themselves', () => {
    const a = migrate(v2State, 2).plans as typeof COURT_READY_PLAN[];
    const b = migrate(v2State, 2).plans as typeof COURT_READY_PLAN[];
    expect(a[0]).toEqual(COURT_READY_PLAN);
    expect(a[0]).not.toBe(COURT_READY_PLAN);
    expect(a[0].workouts[0]).not.toBe(b[0].workouts[0]);
    a[0].workouts[0].items[0].sets = 99;
    expect(COURT_READY_PLAN.workouts[0].items[0].sets).not.toBe(99);
    expect(b[0].workouts[0].items[0].sets).not.toBe(99);
  });
});

describe('backup files', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useStore.getState().resetAll();
  });

  it('imports a version 1 backup', () => {
    expect(useStore.getState().importData(JSON.stringify(exportV1))).toEqual({ ok: true, workouts: 2 });
    const state = useStore.getState();
    expect(state.workouts).toEqual(exportV1.workouts.map(linked));
    expect(state.dayLogs).toEqual(exportV1.body);
    // The phone holds what the file holds, so it counts as backed up when the file was made.
    expect(state.settings).toEqual({ ...exportV1.settings, lastExportAt: Date.parse(exportV1.exportedAt), ...NEW_SETTINGS });
    expect(state.plans).toEqual(examplePlans());
    expect(state.activePlanId).toBe('court-ready');
    expect(state.planState).toEqual({ 'court-ready': { start: '2026-10-12' } });
  });

  it('exports at the current version, and that file imports back the same', () => {
    useStore.getState().importData(JSON.stringify(exportV1));
    const before = useStore.getState();
    const file = before.exportData();
    expect(JSON.parse(file)).toMatchObject({ app: 'court-ready', version: DATA_VERSION });

    useStore.getState().resetAll();
    expect(useStore.getState().workouts).toEqual([]);
    expect(useStore.getState().importData(file)).toEqual({ ok: true, workouts: 2 });
    const after = useStore.getState();
    expect(after.workouts).toEqual(before.workouts);
    expect(after.dayLogs).toEqual(before.dayLogs);
    expect({ ...after.settings, lastExportAt: null }).toEqual({ ...before.settings, lastExportAt: null });
    expect(after.plans).toEqual(before.plans);
    expect(after.activePlanId).toBe(before.activePlanId);
    expect(after.planState).toEqual(before.planState);
  });

  it('imports a v5 backup with the workouts, sets, weigh-ins, plans and custom exercises intact', () => {
    const file = { ...exportV5, body: [{ date: '2026-11-18', weight: 72.5 }] };
    expect(useStore.getState().importData(JSON.stringify(file))).toEqual({ ok: true, workouts: file.workouts.length });
    const { workouts, dayLogs, plans, customExercises, planDraft } = useStore.getState();
    expect({ workouts, dayLogs, plans, customExercises }).toEqual({
      workouts: file.workouts, dayLogs: file.body, plans: file.plans, customExercises: file.customExercises,
    });
    expect(planDraft).toBeNull();
  });

  it('round-trips a v6 backup with only saved plans', () => {
    const state = useStore.getState;
    expect(state().importData(JSON.stringify(exportV6))).toEqual({ ok: true, workouts: exportV6.workouts.length });
    state().beginPlanDraft();
    const json = state().exportData();
    const saved = JSON.parse(json);
    expect({ ...saved, exportedAt: exportV6.exportedAt }).toEqual({
      ...exportV6, version: DATA_VERSION, settings: { ...exportV6.settings, ...NEW_SETTINGS }, dayLogs: exportV6.body,
    });
    state().resetAll();
    expect(state().importData(json)).toEqual({ ok: true, workouts: exportV6.workouts.length });
    expect({ ...JSON.parse(state().exportData()), exportedAt: saved.exportedAt }).toEqual({
      ...saved, settings: { ...saved.settings, lastExportAt: Date.parse(saved.exportedAt) },
    });
  });

  it('refuses a backup from a newer app and keeps what is on the phone', () => {
    useStore.getState().importData(JSON.stringify(exportV1));
    const res = useStore.getState().importData(JSON.stringify({ ...exportV1, version: DATA_VERSION + 1, workouts: [] }));
    expect(res.ok).toBe(false);
    expect(useStore.getState().workouts).toHaveLength(2);
  });

  it('refuses text that is not a backup', () => {
    expect(useStore.getState().importData('not json').ok).toBe(false);
    expect(useStore.getState().importData(JSON.stringify({ app: 'something-else', workouts: [], body: [] })).ok).toBe(false);
  });
});

describe('data saved on the phone by version 1', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    await AsyncStorage.setItem('court-ready', JSON.stringify({ state: v1State, version: 1 }));
    await useStore.persist.rehydrate();
  });

  it('is upgraded when the app loads', async () => {
    const state = useStore.getState();
    expect(state.workouts).toEqual(exportV1.workouts.map(linked));
    expect(state.dayLogs).toEqual(exportV1.body);
    expect(state.settings).toEqual({ ...exportV1.settings, lastExportAt: null, ...NEW_SETTINGS });

    const saved = JSON.parse((await AsyncStorage.getItem('court-ready')) ?? '{}');
    expect(saved.version).toBe(DATA_VERSION);
    expect(saved.state.workouts).toEqual(exportV1.workouts.map(linked));
    expect(saved.state.plans).toEqual(examplePlans());
    expect(saved.state.activePlanId).toBe('court-ready');
    expect(saved.state.planState).toEqual({ 'court-ready': { start: '2026-10-12' } });
  });

  it('is kept as a copy that can be put back', async () => {
    const copy = await readSafetyCopy();
    expect(copy?.version).toBe(1);
    expect(copy?.state).toEqual(v1State);

    useStore.getState().deleteWorkout(exportV1.workouts[0].id);
    expect(useStore.getState().workouts).toHaveLength(1);
    expect(await useStore.getState().restoreSafetyCopy()).toEqual({ ok: true, workouts: 2 });
    expect(useStore.getState().workouts).toEqual(exportV1.workouts.map(linked));
  });
});

describe('with nothing saved yet', () => {
  it('starts empty and has no copy to put back', async () => {
    await AsyncStorage.clear();
    useStore.getState().resetAll();
    await AsyncStorage.clear();
    expect(await readSafetyCopy()).toBeNull();
    expect((await useStore.getState().restoreSafetyCopy()).ok).toBe(false);
  });
});
