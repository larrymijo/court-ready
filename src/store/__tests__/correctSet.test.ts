import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { findExercise } from '@/lib/exerciseCatalog';
import { detectPRs } from '@/lib/stats';
import type { Workout } from '@/lib/types';
import { useStore } from '@/store/useStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const DAY = 86_400_000;
const start = new Date(2026, 11, 1, 17).getTime();
const state = useStore.getState;

function workout(day: number, lifts: Record<string, [number, number][]>): Workout {
  return {
    id: `w${day}`, name: 'Upper A', startedAt: start + day * DAY, finishedAt: start + day * DAY + 3_600_000,
    exercises: Object.entries(lifts).map(([exerciseId, sets]) => ({
      id: `${exerciseId}-${day}`, exerciseId, restSec: 90, pain: null, note: '',
      sets: sets.map(([weight, reps], i) => ({ id: `s${i}`, type: 'normal', weight, reps, rir: 1, done: true })),
    })),
  };
}

/** The history newest first, with the records each workout got when it was finished. */
function history(...list: Workout[]): Workout[] {
  const out: Workout[] = [];
  for (const w of list) out.unshift({ ...w, prs: detectPRs(w, out, (id) => findExercise(id)) });
  return out;
}

const prsOf = (id: string, exerciseId = 'incline') =>
  state().workouts.find((w) => w.id === id)!.prs!.filter((pr) => pr.exerciseId === exerciseId).map((pr) => `${pr.kind} ${pr.weight}×${pr.reps}`);

beforeEach(() => {
  useStore.setState({
    workouts: history(
      workout(0, { incline: [[22, 8], [22, 8]], curl: [[10, 10]] }),
      workout(7, { incline: [[220, 8], [22, 8]], curl: [[10, 12]] }),
      workout(14, { incline: [[24, 8], [24, 7]], curl: [[12, 10]] }),
    ),
  });
});

describe('correcting a set of a finished workout', () => {
  it('starts from the problem: a typed 220 kg takes every later record', () => {
    expect(prsOf('w7')).toContain('weight 220×8');
    expect(prsOf('w14')).toEqual([]);
  });

  it('works out the records again, there and in later workouts', () => {
    state().correctSet('w7', 'incline-7', 's0', { weight: 22, reps: 9, rir: 1 });
    expect(state().workouts[1].exercises[0].sets[0]).toMatchObject({ id: 's0', weight: 22, reps: 9, done: true });
    expect(prsOf('w7')).toEqual(['e1rm 22×9', 'volume 22×9']);
    expect(prsOf('w14')).toEqual(['weight 24×8', 'e1rm 24×8']);
  });

  it('leaves earlier workouts and the records of other exercises as they are', () => {
    const before = state().workouts;
    state().correctSet('w7', 'incline-7', 's0', { weight: 22, reps: 9, rir: 1 });
    expect(state().workouts[2]).toBe(before[2]);
    expect(prsOf('w14', 'curl')).toEqual(before[0].prs!.filter((pr) => pr.exerciseId === 'curl').map((pr) => `${pr.kind} ${pr.weight}×${pr.reps}`));
    expect(state().workouts[1].prs!.map((pr) => pr.exerciseId)).toEqual(['incline', 'incline', 'curl', 'curl']);
  });

  it('deletes a set, and an exercise that has none left', () => {
    state().correctSet('w7', 'incline-7', 's0', null);
    expect(state().workouts[1].exercises[0].sets.map((s) => s.id)).toEqual(['s1']);
    state().correctSet('w7', 'incline-7', 's1', null);
    expect(state().workouts[1].exercises.map((e) => e.exerciseId)).toEqual(['curl']);
    expect(prsOf('w7')).toEqual([]);
  });

  it('keeps the last set of a workout, and refuses a set without reps', () => {
    state().correctSet('w7', 'incline-7', 's0', null);
    state().correctSet('w7', 'incline-7', 's1', null);
    const before = state().workouts;
    state().correctSet('w7', 'curl-7', 's0', null);
    state().correctSet('w7', 'curl-7', 's0', { weight: 10, reps: null, rir: null });
    state().correctSet('w7', 'curl-7', 'nope', null);
    state().correctSet('nope', 'curl-7', 's0', null);
    expect(state().workouts).toBe(before);
  });
});

describe('finishing a workout that was left open', () => {
  it('ends it at the time it is given', () => {
    state().startEmpty();
    state().addExercise('curl');
    const { id, startedAt, exercises } = state().active!;
    state().completeSet(exercises[0].id, exercises[0].sets[0].id, { weight: 10, reps: 10 });
    expect(state().finishWorkout({ finishedAt: startedAt + 60_000 })).toBe(id);
    expect(state().workouts.find((w) => w.id === id)?.finishedAt).toBe(startedAt + 60_000);
  });
});
