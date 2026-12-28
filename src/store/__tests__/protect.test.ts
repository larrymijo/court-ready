import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { ask, currentDialog } from '@/lib/dialog';
import { confirm, notify } from '@/lib/platform';
import type { Workout } from '@/lib/types';
import { DATA_VERSION } from '@/store/migrations';
import { reopenEmpty, reopenFromCopy, reopenFromFile, tryAgain } from '@/store/recovery';
import { readWorkouts, repairWorkout } from '@/store/repair';
import { dropOldSafetyCopy, keepSafetyCopy, keepUnreadable, readSafetyCopy, SAFETY_COPY_DAYS } from '@/store/safetyCopy';
import { savedElsewhere } from '@/store/storage';
import { getStorageStatus, setStorageStatus } from '@/store/storageStatus';
import { useStore } from '@/store/useStore';

import exportV7 from './fixtures/export-v7.json';
import exportV8 from './fixtures/export-v8.json';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const KEY = 'court-ready';
const state = useStore.getState;
const saved = async () => JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null') as { version: number; state: { workouts: Workout[] } } | null;
const settle = () => new Promise((done) => setTimeout(done, 0));
const setItem = AsyncStorage.setItem as jest.MockedFunction<typeof AsyncStorage.setItem>;
const realSetItem = setItem.getMockImplementation()!;

/** A storage with room for this many characters, like a browser's. */
function limitStorage(room: number) {
  setItem.mockImplementation(async (key, value) => {
    const keys = await AsyncStorage.getAllKeys();
    const others = await Promise.all(keys.filter((k) => k !== key).map((k) => AsyncStorage.getItem(k)));
    if (others.reduce((n, v) => n + (v?.length ?? 0), value.length) > room) throw new Error('The quota has been exceeded.');
    await realSetItem(key, value);
  });
}

beforeEach(async () => {
  setItem.mockImplementation(realSetItem);
  setStorageStatus({ saveFailed: false, loadFailed: false });
  await AsyncStorage.clear();
  await useStore.persist.rehydrate();
  state().resetAll();
  await settle();
});

describe('a save that does not fit', () => {
  it('is reported, and taken back once saving works again', async () => {
    expect(state().importData(JSON.stringify(exportV8)).ok).toBe(true);
    await settle();
    limitStorage(100);
    state().logDay('2026-12-28', { kcal: 500 });
    await settle();
    expect(getStorageStatus().saveFailed).toBe(true);
    // What was logged is still in the app, so a backup made now holds it.
    expect(JSON.parse(state().exportData()).dayLogs).toContainEqual({ date: '2026-12-28', kcal: 500 });
    // What the storage has is older, not another window's, so it isn't read over this.
    expect(await savedElsewhere()).toBe(false);

    setItem.mockImplementation(realSetItem);
    state().logDay('2026-12-28', { kcal: 600 });
    await settle();
    expect(getStorageStatus().saveFailed).toBe(false);
    expect(await saved()).not.toBeNull();
  });

  it('makes room with the copy from before an app update', async () => {
    state().importData(JSON.stringify(exportV8));
    await settle();
    await keepSafetyCopy({ old: 'x'.repeat(5000) }, 7, 'update');
    limitStorage((await AsyncStorage.getItem(KEY))!.length + 5000);
    state().logDay('2026-12-28', { kcal: 500 });
    await settle();
    expect(getStorageStatus().saveFailed).toBe(false);
    expect(await readSafetyCopy()).toBeNull();
  });

  it('never gives up the copy from before an import for it', async () => {
    state().importData(JSON.stringify(exportV8));
    await settle();
    await keepSafetyCopy({ workouts: ['the real ones'], pad: 'x'.repeat(5000) }, DATA_VERSION, 'import');
    limitStorage((await AsyncStorage.getItem(KEY))!.length + 5000);
    state().logDay('2026-12-28', { kcal: 500 });
    await settle();
    expect(getStorageStatus().saveFailed).toBe(true);
    expect((await readSafetyCopy())?.reason).toBe('import');
  });

  it('does not keep the app from opening after an update that has no room to save', async () => {
    const { app, version, exportedAt, ...data } = exportV7;
    void app;
    void exportedAt;
    const text = JSON.stringify({ state: { ...data, active: null }, version });
    await AsyncStorage.clear();
    await AsyncStorage.setItem(KEY, text);
    limitStorage(text.length + 10);
    await useStore.persist.rehydrate();
    expect(useStore.persist.hasHydrated()).toBe(true);
    expect(state().workouts).toHaveLength(exportV7.workouts.length);
  });
});

describe('data that can’t be opened', () => {
  const broken = '{"state":{"workouts":[{"id":"w1"';

  beforeEach(async () => {
    await AsyncStorage.setItem(KEY, broken);
    await useStore.persist.rehydrate();
  });

  it('is reported, and nothing is saved over it', async () => {
    expect(useStore.persist.hasHydrated()).toBe(false);
    expect(getStorageStatus().loadFailed).toBe(true);
    state().logDay('2026-12-28', { kcal: 500 });
    await settle();
    expect(await AsyncStorage.getItem(KEY)).toBe(broken);
    expect(await tryAgain()).toBe(false);
  });

  it('can be replaced by a backup file, and is put aside first', async () => {
    expect(await reopenFromFile(JSON.stringify(exportV8))).toEqual({ ok: true, workouts: exportV8.workouts.length });
    expect(useStore.persist.hasHydrated()).toBe(true);
    expect(getStorageStatus().loadFailed).toBe(false);
    expect(state().workouts).toHaveLength(exportV8.workouts.length);
    expect(JSON.parse((await AsyncStorage.getItem('court-ready:unreadable'))!)).toMatchObject({ text: broken });
  });

  it('stays on the page with the ways out when the file is no backup', async () => {
    expect((await reopenFromFile('holiday photos')).ok).toBe(false);
    expect(getStorageStatus().loadFailed).toBe(true);
    expect(await AsyncStorage.getItem(KEY)).toBe(broken);
  });

  it('can go back to the last copy, which stays', async () => {
    const { workouts, dayLogs, settings, plans, planState, activePlanId, customExercises } = exportV8;
    await keepSafetyCopy({ workouts, dayLogs, settings, plans, planState, activePlanId, customExercises }, 8, 'update');
    expect(await reopenFromCopy()).toEqual({ ok: true, workouts: workouts.length });
    expect(state().workouts).toHaveLength(workouts.length);
    expect((await readSafetyCopy())?.reason).toBe('update');
  });

  it('can be left behind for an empty app', async () => {
    expect((await reopenEmpty()).ok).toBe(true);
    expect(state().workouts).toEqual([]);
    expect((await saved())?.version).toBe(DATA_VERSION);
  });
});

describe('the saved data itself as a file', () => {
  it('imports like a backup', async () => {
    state().importData(JSON.stringify(exportV8));
    await settle();
    const raw = (await AsyncStorage.getItem(KEY))!;
    state().resetAll();
    expect(state().importData(raw)).toEqual({ ok: true, workouts: exportV8.workouts.length });
    expect(state().dayLogs).toEqual(exportV8.dayLogs);
  });
});

describe('the copy from before an import or a deletion', () => {
  it('says what a file holds without changing anything', () => {
    state().logDay('2026-12-28', { kcal: 500 });
    expect(state().importData(JSON.stringify(exportV8), { check: true })).toEqual({ ok: true, workouts: exportV8.workouts.length });
    expect(state().workouts).toEqual([]);
    expect(state().dayLogs).toHaveLength(1);
    expect(state().importData('no', { check: true }).ok).toBe(false);
  });

  it('brings everything back after importing the wrong file, and that can be taken back too', async () => {
    state().importData(JSON.stringify(exportV8));
    const mine = state().workouts;
    expect(await state().keepCopy('import')).toBe(true);
    state().importData(JSON.stringify({ ...exportV8, workouts: [], dayLogs: [], body: [] }));
    expect(state().workouts).toEqual([]);

    expect(await state().restoreSafetyCopy()).toEqual({ ok: true, workouts: mine.length });
    expect(state().workouts).toEqual(mine);
    expect(await readSafetyCopy()).toMatchObject({ reason: 'restore', state: { workouts: [] } });
    await state().restoreSafetyCopy();
    expect(state().workouts).toEqual([]);
  });

  it('is removed when it is no longer offered', async () => {
    await keepSafetyCopy({ workouts: [] }, 8, 'delete');
    const made = Date.parse((await readSafetyCopy())!.savedAt);
    const day = 24 * 60 * 60 * 1000;
    await dropOldSafetyCopy(made + (SAFETY_COPY_DAYS - 1) * day);
    expect(await readSafetyCopy()).not.toBeNull();
    await keepUnreadable('{"state"');
    await dropOldSafetyCopy(made + (SAFETY_COPY_DAYS + 1) * day);
    expect(await readSafetyCopy()).toBeNull();
    expect(await AsyncStorage.getItem('court-ready:unreadable')).toBeNull();
  });
});

describe('damaged records', () => {
  const sound = exportV8.workouts as unknown as Workout[];

  it('leaves sound ones alone, the list itself included', () => {
    expect(readWorkouts(sound)).toBe(sound);
    expect(repairWorkout(sound[0])).toBe(sound[0]);
  });

  it('fills in what is missing and keeps what is there', () => {
    const set = { id: 's', type: 'normal', weight: 20, reps: 8, rir: null, done: true };
    const damaged = {
      id: 'w', name: 'Upper A', startedAt: 5, mood: 'great',
      exercises: [
        { id: 'a', exerciseId: 'incline', restSec: 90, pain: null, note: '' },
        { exerciseId: 'curl', sets: [{ ...set, weight: 'heavy', rir: undefined }, null, set], tempo: '3-1-1' },
        'gone',
        { id: 'c' },
      ],
      prs: [null, { exerciseId: 'curl', kind: 'reps', value: 8, weight: 20, reps: 8 }],
    };
    expect(repairWorkout(damaged)).toEqual({
      id: 'w', name: 'Upper A', startedAt: 5, mood: 'great',
      exercises: [
        { id: 'a', exerciseId: 'incline', restSec: 90, sets: [], pain: null, note: '' },
        {
          id: expect.any(String), exerciseId: 'curl', restSec: 90, pain: null, note: '', tempo: '3-1-1',
          sets: [{ ...set, weight: null }, set],
        },
      ],
      prs: [{ exerciseId: 'curl', kind: 'reps', value: 8, weight: 20, reps: 8 }],
    });
  });

  it('drops only what is no workout, or has no time', () => {
    expect(readWorkouts([null, 3, 'x', { id: 'no time', exercises: [] }, sound[0]])).toEqual([sound[0]]);
    expect(readWorkouts('nope')).toEqual([]);
    expect(repairWorkout({ finishedAt: 7 })).toMatchObject({ startedAt: 7, name: 'Workout', exercises: [] });
  });

  it('are repaired when the app opens', async () => {
    await AsyncStorage.setItem(KEY, JSON.stringify({
      version: DATA_VERSION,
      state: { ...exportV8, workouts: [{ ...sound[0], exercises: [{ id: 'a', exerciseId: 'incline' }] }], active: { id: 'x' }, warmupChecked: 'no' },
    }));
    await useStore.persist.rehydrate();
    expect(state().workouts[0].exercises[0].sets).toEqual([]);
    expect(state().active).toBeNull();
    expect(state().warmupChecked).toEqual([]);
  });
});

describe('two windows', () => {
  it('knows when another one saved something', async () => {
    state().logDay('2026-12-28', { kcal: 500 });
    await settle();
    expect(await savedElsewhere()).toBe(false);
    const other = (await saved())!;
    await AsyncStorage.setItem(KEY, JSON.stringify({ ...other, state: { ...other.state, dayLogs: [{ date: '2026-12-28', kcal: 900 }] } }));
    expect(await savedElsewhere()).toBe(true);
    await useStore.persist.rehydrate();
    expect(state().dayLogs).toEqual([{ date: '2026-12-28', kcal: 900 }]);
    expect(await savedElsewhere()).toBe(false);
  });
});

describe('questions', () => {
  it('name what their buttons do, and make the way back the main one before a deletion', async () => {
    const answer = confirm('Delete this day?', 'All of it.', 'Delete day', true, 'Keep it');
    expect(currentDialog()?.options.map((o) => [o.label, o.kind])).toEqual([['Delete day', 'danger'], ['Keep it', 'main']]);
    currentDialog()!.answer(true);
    expect(await answer).toBe(true);
    expect(currentDialog()).toBeUndefined();
  });

  it('go away when they no longer matter', async () => {
    const stop = new AbortController();
    const first = ask('Still training?', undefined, [{ label: 'Finish', value: true }], false, stop.signal);
    const second = ask('Another question', undefined, [{ label: 'OK', value: true }], false);
    stop.abort();
    expect(await first).toBe(false);
    expect(currentDialog()?.title).toBe('Another question');
    currentDialog()!.answer(true);
    expect(await second).toBe(true);
    expect(currentDialog()).toBeUndefined();
  });

  it('wait for each other, and answer no when they are closed', async () => {
    const first = confirm('One?', '', 'Yes');
    notify('Two');
    expect(currentDialog()?.title).toBe('One?');
    currentDialog()!.answer(currentDialog()!.dismiss);
    expect(await first).toBe(false);
    expect(currentDialog()?.title).toBe('Two');
    currentDialog()!.answer(true);
    expect(currentDialog()).toBeUndefined();
  });
});
