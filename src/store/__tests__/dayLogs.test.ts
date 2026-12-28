import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { summarizeData, summaryLines } from '@/lib/dataSummary';
import type { BodyEntry, Workout } from '@/lib/types';
import { DATA_VERSION } from '@/store/migrations';
import { useStore } from '@/store/useStore';

// Made-up backups. Not anyone's real data.
import exportV4 from './fixtures/export-v4.json';
import exportV7 from './fixtures/export-v7.json';
import exportV8 from './fixtures/export-v8.json';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const state = () => useStore.getState();
const stored = async () => JSON.parse((await AsyncStorage.getItem('court-ready')) ?? '{}');

beforeEach(async () => {
  await AsyncStorage.clear();
  state().resetAll();
});

describe('logging a day', () => {
  it('adds to what the day already holds, and null clears a value', () => {
    state().logDay('2026-12-01', { weight: 79.4 });
    state().logDay('2026-12-01', { kcal: 1640, proteinG: 120, sleepMin: 440, rested: 4 });
    expect(state().dayLogs).toEqual([{ date: '2026-12-01', weight: 79.4, kcal: 1640, proteinG: 120, sleepMin: 440, rested: 4 }]);
    state().logDay('2026-12-01', { kcal: null, weight: 79.2 });
    expect(state().dayLogs).toEqual([{ date: '2026-12-01', weight: 79.2, proteinG: 120, sleepMin: 440, rested: 4 }]);
  });

  it('keeps one entry per date, oldest first', () => {
    for (const [date, steps] of [['2026-12-03', 3], ['2026-12-01', 1], ['2026-12-02', 2], ['2026-12-01', 4]] as const) state().logDay(date, { steps });
    expect(state().dayLogs).toEqual([
      { date: '2026-12-01', steps: 4 }, { date: '2026-12-02', steps: 2 }, { date: '2026-12-03', steps: 3 },
    ]);
  });

  it('saves nothing for a day without values, or a date that is none', () => {
    state().logDay('2026-12-01', { weight: 80 });
    state().logDay('2026-12-01', { weight: null });
    state().logDay('2026-12-02', {});
    state().logDay('2026-13-40', { weight: 80 });
    expect(state().dayLogs).toEqual([]);
  });

  it('deletes one day', () => {
    state().logDay('2026-12-01', { weight: 80 });
    state().logDay('2026-12-02', { weight: 81 });
    state().deleteDay('2026-12-01');
    expect(state().dayLogs).toEqual([{ date: '2026-12-02', weight: 81 }]);
  });
});

describe('going back to the version before', () => {
  it('leaves the weigh-ins in `body`, in the shape that version reads', async () => {
    state().importData(JSON.stringify(exportV4));
    state().logDay('2026-12-01', { weight: 78.1, waist: 84, kcal: 2100 });
    state().logDay('2026-12-02', { kcal: 1900 });
    const { version, state: saved } = await stored();
    expect(version).toBe(DATA_VERSION);
    expect(saved.dayLogs).toHaveLength(exportV4.body.length + 2);
    expect(saved.body).toEqual([...exportV4.body, { date: '2026-12-01', weight: 78.1, waist: 84 }]);
    // Settings → Your data reads the same in both.
    const lines = (days: BodyEntry[]) => summaryLines(summarizeData(saved.workouts as Workout[], days));
    expect(lines(saved.body)).toEqual(lines(saved.dayLogs));
  });

  it('takes weigh-ins logged there along when the update comes back', async () => {
    const { dayLogs: _new, ...older } = (await (async () => { state().logDay('2026-12-01', { weight: 78.1, kcal: 2100 }); return stored(); })()).state;
    const back = { ...older, body: [...older.body, { date: '2026-12-02', weight: 78 }] };
    await AsyncStorage.setItem('court-ready', JSON.stringify({ state: back, version: 7 }));
    await useStore.persist.rehydrate();
    expect(state().dayLogs).toEqual([{ date: '2026-12-01', weight: 78.1 }, { date: '2026-12-02', weight: 78 }]);
  });
});

describe('loading what the phone has saved', () => {
  async function load(saved: Record<string, unknown>, version = DATA_VERSION) {
    const { app: _a, version: _v, exportedAt: _e, ...data } = exportV8;
    await AsyncStorage.setItem('court-ready', JSON.stringify({ state: { ...data, active: null, warmupChecked: [], rest: null, ...saved }, version }));
    await useStore.persist.rehydrate();
  }

  it('brings the days and the meals back as they were', async () => {
    await load({});
    expect(state().dayLogs).toEqual(exportV8.dayLogs);
    expect(state().settings.mealPresets).toEqual(exportV8.settings.mealPresets);
    expect(state()).not.toHaveProperty('body');
  });

  it('reads the days, not the old field, when they differ', async () => {
    await load({ body: [{ date: '2026-01-01', weight: 1 }] });
    expect(state().dayLogs).toEqual(exportV8.dayLogs);
  });

  it('drops what it cannot read and keeps the rest', async () => {
    await load({
      dayLogs: [null, 'x', { date: 'nope', weight: 80 }, { date: '2026-12-02', weight: '80', kcal: 2000 }, { date: '2026-12-01', weight: 80, rested: 9 }],
      settings: { ...exportV8.settings, mealPresets: [{ id: 'a', name: ' ' }, { id: 'b', name: 'Kvarg', kcal: 160 }, 7] },
    });
    expect(state().dayLogs).toEqual([{ date: '2026-12-01', weight: 80 }, { date: '2026-12-02', kcal: 2000 }]);
    expect(state().settings.mealPresets).toEqual([{ id: 'b', name: 'Kvarg', kcal: 160 }]);
  });
});

describe('backups', () => {
  it('hold the days and the meals, and import back the same', () => {
    expect(state().importData(JSON.stringify(exportV8))).toEqual({ ok: true, workouts: exportV8.workouts.length });
    const file = state().exportData();
    // Version 9 only takes the rest timer off the whole screen.
    expect({ ...JSON.parse(file), exportedAt: exportV8.exportedAt }).toEqual({
      ...exportV8, version: DATA_VERSION, settings: { ...exportV8.settings, restFullScreen: false },
    });
    state().resetAll();
    expect(state().dayLogs).toEqual([]);
    expect(state().importData(file).ok).toBe(true);
    expect(state().dayLogs).toEqual(exportV8.dayLogs);
    expect(state().settings.mealPresets).toEqual(exportV8.settings.mealPresets);
  });

  it('import with only one of the two fields, and are refused with neither', () => {
    const { dayLogs, body, ...rest } = exportV8;
    expect(state().importData(JSON.stringify({ ...rest, dayLogs })).ok).toBe(true);
    expect(state().dayLogs).toEqual(dayLogs);
    expect(state().importData(JSON.stringify({ ...rest, body })).ok).toBe(true);
    expect(state().dayLogs).toEqual(body);
    expect(state().importData(JSON.stringify(rest)).ok).toBe(false);
  });

  it('from version 7 replace the days on the phone', () => {
    state().logDay('2026-12-01', { weight: 80, kcal: 2000 });
    expect(state().importData(JSON.stringify(exportV7)).ok).toBe(true);
    expect(state().dayLogs).toEqual(exportV7.body);
  });
});
