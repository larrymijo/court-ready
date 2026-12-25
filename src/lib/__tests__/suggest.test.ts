import { describe, expect, it } from '@jest/globals';

import { EXERCISES, getExercise } from '@/data/exercises';
import { JOINTS, MOVEMENTS, PATTERNS, type Joint } from '@/data/movements';
import { COURT_READY_PLAN as PLAN } from '@/data/plan-templates/court-ready';
import { at, basketball, exercise, gym, lower, sport, upperA, upperB, volleyball } from '@/lib/__fixtures__/training';
import { findExercise, makeCustomExercise } from '@/lib/exerciseCatalog';
import {
  dueThisWeek,
  easierSwaps,
  lastSessions,
  loadedJoints,
  swapList,
  swapsFor,
  TOP_SWAPS,
  type SuggestContext,
} from '@/lib/suggest';
import type { ExerciseDef, Workout } from '@/lib/types';

const lifts = EXERCISES.filter((e) => e.kind === 'standard' || e.kind === 'care');
const load = (ex: ExerciseDef, joint: Joint) => MOVEMENTS[ex.id]?.load[joint] ?? 0;
const names = (list: { ex: ExerciseDef }[]) => list.map((s) => s.ex.id);

function context(extra: Partial<SuggestContext> = {}): SuggestContext {
  return { catalog: EXERCISES, last: new Map(), equipment: new Set(), inWorkout: new Set(), due: new Map(), ...extra };
}

const STATE = { start: '2026-10-12' };
const itemsOf = (id: string) => PLAN.workouts.find((w) => w.id === id)!.items.map((i) => i.exerciseId);

/** Monday 7 Dec 2026, Upper A about to start, with a few weeks behind it. */
function monday(): SuggestContext {
  const history = [
    gym('2026-12-05', [exercise('pushup', [[null, 11], [null, 11]]), exercise('flatpress', [[24, 9], [24, 8]]), exercise('lowhighfly', [[12.5, 13]])], upperB),
    gym('2026-11-19', [exercise('alt_machinepress', [[35, 14], [35, 12]])]),
    gym('2026-11-30', [exercise('incline', [[22, 10], [22, 10]])], upperA),
  ];
  const active: Workout = { ...gym('2026-12-07', [], upperA), finishedAt: undefined };
  const last = lastSessions(history, findExercise);
  return context({
    last,
    equipment: new Set([...last.keys()].map((id) => getExercise(id).equipment)),
    inWorkout: new Set(itemsOf('uppera')),
    due: dueThisWeek(PLAN, STATE, history, active, '2026-12-07'),
  });
}

describe('swaps', () => {
  it('ranks them as drawn, each with its reason and the history', () => {
    const swaps = swapsFor(getExercise('incline'), monday()).slice(0, 6).map((s) => [s.ex.name, s.reason, s.note]);
    expect(swaps).toEqual([
      ['Incline machine press', 'Same kind of press, on a machine', 'New to you'],
      ['Push-up (with “plus”)', 'Same kind of press, bodyweight only', 'Last time 11 reps · due Saturday'],
      ['Machine chest press', 'Same kind of press, on a machine', 'Last time 35 kg × 14'],
      ['Dumbbell bench press (overhand grip)', 'Same kind of press, with dumbbells', 'New to you'],
      ['Dumbbell floor press', 'Same kind of press, with dumbbells', 'New to you'],
      ['Flat dumbbell press (neutral grip)', 'Same kind of press, with dumbbells', 'Last time 24 kg × 9 · due Saturday'],
    ]);
  });

  it('says nothing about history before the first workout', () => {
    for (const s of swapsFor(getExercise('incline'), context())) expect(s.note).toBe('');
    const due = swapsFor(getExercise('incline'), context({ due: new Map([['pushup', 'Saturday']]) }));
    expect(due.find((s) => s.ex.id === 'pushup')?.note).toBe('Due Saturday');
  });

  it('leaves out what is already in the workout', () => {
    const ids = names(swapsFor(getExercise('incline'), context({ inWorkout: new Set(['alt_inclinemachine', 'pushup']) })));
    expect(ids).not.toContain('alt_inclinemachine');
    expect(ids).not.toContain('pushup');
  });

  it('prefers what you have done, and puts what is due later this week lower', () => {
    const curl = getExercise('curl');
    const session = { day: '2026-12-01', best: { weight: 20, reps: 12 }, pain: null };
    const place = (ctx: SuggestContext) => names(swapsFor(curl, ctx)).indexOf('alt_ropecurl');
    expect(place(context({ last: new Map([['alt_ropecurl', session]]) }))).toBeLessThan(place(context()));
    const row = getExercise('csrow');
    const before = names(swapsFor(row, context()));
    const due = names(swapsFor(row, context({ due: new Map([['inverted_row', 'Friday']]) })));
    expect(due.indexOf('inverted_row')).toBeGreaterThan(before.indexOf('inverted_row'));
  });

  it.each([
    ['csrow', ['barbell_shrug', 'dumbbell_shrug', 'conventional_deadlift', 'rack_pull']],
    ['lateral', ['dumbbell_front_raise', 'facepull', 'revpec', 'shoulderpress']],
    ['pushdown', ['close_grip_bench_press', 'triceps_dip']],
    ['hip_adduction', ['hip_abduction']],
    // Care drills are no hard sets. The guide's own list names the pull-apart for the reverse pec deck only.
    ['facepull', ['c_pullapart', 'c_er']],
  ])('does not put another part of the body in place of %s', (id, others) => {
    const ids = names(swapsFor(getExercise(id), context()));
    for (const other of others) expect(ids).not.toContain(other);
  });

  it('keeps the guide’s pull-apart for the reverse pec deck', () => {
    const [, second] = swapsFor(getExercise('revpec'), context());
    expect([second.ex.id, second.reason]).toEqual(['c_pullapart', 'Same kind of rear-shoulder pull, with a band']);
  });

  it('offers care drills for each other', () => {
    const swaps = swapsFor(getExercise('c_er'), context());
    expect(swaps.length).toBeGreaterThan(2);
    for (const s of swaps) {
      expect(s.ex.kind).toBe('care');
      expect(s.reason).toMatch(/^Also shoulder care, (with a band|bodyweight only)$/);
    }
  });

  it('has nothing for a lift without a match', () => {
    expect(swapsFor(getExercise('hip_adduction'), context())).toEqual([]);
  });

  describe.each(lifts.map((e) => [e.id, e] as const))('for %s', (_, ex) => {
    const swaps = swapsFor(ex, context());

    it('gives every suggestion a true reason', () => {
      expect(names(swaps)).not.toContain(ex.id);
      expect(new Set(names(swaps)).size).toBe(swaps.length);
      for (const { ex: c, reason } of swaps) {
        expect(c.kind === 'standard' || c.kind === 'care').toBe(true);
        const movement = /^Same kind of (.+), .+$/.exec(reason);
        const muscle = /^Also trains the (\w+), .+$/.exec(reason);
        if (movement) {
          expect(movement[1]).toBe(PATTERNS[MOVEMENTS[ex.id].pattern].noun);
          expect(MOVEMENTS[c.id].pattern).toBe(MOVEMENTS[ex.id].pattern);
        } else if (muscle) {
          expect([c.primary, ...(c.secondary ?? [])]).toContain(muscle[1]);
          expect([ex.primary, ...(ex.secondary ?? [])]).toContain(muscle[1]);
        } else {
          expect(reason).toMatch(/^Also shoulder care, /);
        }
      }
    });

    it('never offers a lift that is hard on a joint this one spares', () => {
      for (const { ex: c } of swaps) {
        for (const joint of JOINTS) {
          if (load(ex, joint) < 3) expect(load(c, joint)).toBeLessThan(3);
        }
      }
    });

    it('starts with the fixed list, as far as that rule allows', () => {
      const listed = ex.swaps.filter((id) => names(swaps).includes(id));
      for (const id of ex.swaps.filter((x) => !listed.includes(x))) {
        expect(JOINTS.some((joint) => load(getExercise(id), joint) === 3 && load(ex, joint) < 3)).toBe(true);
      }
      if (listed.length) expect(listed).toContain(names(swaps)[0]);
    });

    it('has other equipment among the first three where there is any', () => {
      if (swaps.some((s) => s.ex.equipment !== ex.equipment)) {
        expect(swaps.slice(0, TOP_SWAPS).some((s) => s.ex.equipment !== ex.equipment)).toBe(true);
      }
    });

    it('is easier on every joint it names, and hard on none', () => {
      const groups = easierSwaps(ex, context());
      expect(groups.flatMap((g) => g.joints)).toEqual(expect.arrayContaining(loadedJoints(ex)));
      expect(groups.flatMap((g) => g.joints).length).toBe(loadedJoints(ex).length);
      const all = groups.flatMap((g) => names(g.suggestions));
      expect(all.length).toBeLessThanOrEqual(3);
      expect(new Set(all).size).toBe(all.length);
      for (const { joints, suggestions } of groups) {
        for (const { ex: c } of suggestions) {
          for (const joint of joints) expect(load(c, joint)).toBeLessThan(load(ex, joint));
          for (const joint of JOINTS) expect(load(c, joint)).toBeLessThanOrEqual(Math.max(load(ex, joint), 1));
        }
      }
    });
  });
});

describe('after pain', () => {
  const groups = (id: string, ctx = context()) => easierSwaps(getExercise(id), ctx).map((g) => [g.joints, names(g.suggestions)]);

  it('groups them by joint, the most loaded joint first', () => {
    // The exercise's own page names the incline machine for a shoulder that pinches.
    expect(groups('incline', monday())).toEqual([
      [['shoulder'], ['alt_inclinemachine', 'pushup']],
      [['elbow'], ['alt_pecdeck']],
    ]);
  });

  it('puts joints with the same best option under one heading', () => {
    expect(groups('backsquat')).toEqual([[['shoulder', 'lowerBack', 'knee'], ['legpress', 'alt_gobletsquat', 'hack_squat']]]);
    expect(groups('pullup')).toEqual([[['shoulder', 'elbow'], ['pulldown', 'alt_assistedpullup', 'alt_machinerow']]]);
  });

  it('says when nothing is easier', () => {
    expect(groups('facepull')).toEqual([[['shoulder'], []]]);
    expect(groups('cablerow')).toEqual([[['elbow', 'lowerBack'], ['alt_machinerow', 'alt_assistedpullup', 'pulldown']], [['shoulder'], []]]);
  });

  it('trains the glutes instead when the knee hurts in a leg press', () => {
    const [knee, back] = easierSwaps(getExercise('legpress'), context());
    expect(knee.joints).toEqual(['knee']);
    expect(knee.suggestions.map((s) => [s.ex.id, s.reason])).toEqual([
      ['cable_pull_through', 'Also trains the glutes, with cables'],
      ['hip_thrust', 'Also trains the glutes, with a barbell'],
      ['cable_kickback', 'Also trains the glutes, with cables'],
    ]);
    expect([back.joints, back.suggestions]).toEqual([['lowerBack'], []]);
  });

  it('has no groups for an exercise that loads none of the joints', () => {
    expect(easierSwaps(getExercise('calf'), context())).toEqual([]);
  });

  it('puts the easier ones first in a plain list, from pain 3 on', () => {
    const ex = getExercise('incline');
    expect(swapList(ex, monday(), 2)).toEqual(swapsFor(ex, monday()));
    expect(swapList(ex, monday(), null)).toEqual(swapsFor(ex, monday()));
    const list = swapList(ex, monday(), 3);
    expect(list.slice(0, 4).map((s) => [s.ex.id, s.reason])).toEqual([
      ['alt_inclinemachine', 'Easier on the shoulder, on a machine'],
      ['pushup', 'Easier on the shoulder, bodyweight'],
      ['alt_pecdeck', 'Easier on the elbow, on a machine'],
      ['alt_machinepress', 'Same kind of press, on a machine'],
    ]);
    expect(names(list).sort()).toEqual(names(swapsFor(ex, monday())).sort());
  });
});

describe('the owner’s own exercises', () => {
  const own = (name: string, extra: Partial<Parameters<typeof makeCustomExercise>[0]> = {}): ExerciseDef => {
    const made = makeCustomExercise({ name, primary: 'chest', equipment: 'machine', tracking: 'weight_reps', ...extra }, `custom_${name.replace(/\W/g, '')}`, []);
    if (!made.ok) throw new Error(made.error);
    return made.exercise;
  };

  it('are suggested by muscle, never as easier on a joint', () => {
    const press = own('My press');
    const ctx = context({ catalog: [...EXERCISES, press] });
    const found = swapsFor(getExercise('incline'), ctx).find((s) => s.ex.id === press.id);
    expect(found?.reason).toBe('Also trains the chest, on a machine');
    expect(easierSwaps(getExercise('incline'), ctx).flatMap((g) => names(g.suggestions))).not.toContain(press.id);
  });

  it('get swaps by muscle, but the app can’t tell what is easier', () => {
    const press = own('My press');
    const swaps = swapsFor(press, context());
    expect(swaps.length).toBeGreaterThan(3);
    for (const s of swaps) {
      expect(s.reason).toMatch(/^Also trains the chest, /);
      for (const joint of JOINTS) expect(load(s.ex, joint)).toBeLessThan(3);
    }
    expect(easierSwaps(press, context())).toEqual([]);
  });

  it('are left out once removed', () => {
    const gone = { ...own('My press'), archived: true };
    expect(names(swapsFor(getExercise('incline'), context({ catalog: [...EXERCISES, gone] })))).not.toContain(gone.id);
  });

  it('for mobility reads well', () => {
    const a = own('Hip circles', { primary: 'mobility', equipment: 'bodyweight' });
    const b = own('Ankle rocks', { primary: 'mobility', equipment: 'bodyweight' });
    expect(swapsFor(a, context({ catalog: [...EXERCISES, a, b] })).map((s) => s.reason)).toEqual(['Also for mobility, bodyweight only']);
  });
});

describe('the last session', () => {
  it('is the newest one, whatever the order of the workouts', () => {
    const old = gym('2026-11-30', [exercise('incline', [[20, 10]])]);
    const recent = gym('2026-12-07', [exercise('incline', [[22, 8], [24, 6]], { pain: 3 })]);
    for (const list of [[old, recent], [recent, old]]) {
      expect(lastSessions(list, findExercise).get('incline')).toEqual({ day: '2026-12-07', best: { weight: 24, reps: 6 }, pain: 3 });
    }
  });

  it('counts an exercise that stands in a workout twice as one', () => {
    const w = gym('2026-12-07', [exercise('incline', [[22, 8]], { pain: 2 }), exercise('incline', [[24, 8]], { pain: 5 })]);
    expect(lastSessions([w], findExercise).get('incline')).toEqual({ day: '2026-12-07', best: { weight: 24, reps: 8 }, pain: 5 });
  });

  it('leaves out workouts in progress, warm-up sets, sets not done and unknown exercises', () => {
    const warmup = exercise('curl', [[10, 10]]);
    warmup.sets[0].type = 'warmup';
    const open = exercise('pushdown', [[20, 12]]);
    open.sets[0].done = false;
    const workouts = [
      { ...gym('2026-12-08', [exercise('incline', [[30, 10]])]), finishedAt: undefined },
      gym('2026-12-07', [warmup, open, exercise('custom_gone', [[10, 10]])]),
    ];
    expect(lastSessions(workouts, findExercise).size).toBe(0);
  });
});

describe('due later this week', () => {
  const day = '2026-12-07';
  const working = (extra: Partial<Workout>, on = day): Workout => ({ ...gym(on, [], extra), finishedAt: undefined });

  it('names the weekday of the sessions still to come', () => {
    const due = dueThisWeek(PLAN, STATE, [], working(upperA), day);
    expect(due.get('legpress')).toBe('Wednesday');
    expect(due.get('pushup')).toBe('Saturday');
    // Only in the workout that is on now.
    expect(due.has('incline')).toBe(false);
  });

  it('forgets a session done early, also the one in progress', () => {
    const done = [gym('2026-12-07', [], upperA), gym('2026-12-08', [], lower), sport('2026-12-08', 'volleyball', volleyball)];
    const due = dueThisWeek(PLAN, STATE, done, working(upperB, '2026-12-09'), '2026-12-09');
    expect(due.size).toBe(0);
  });

  it('leaves out optional workouts and days that are over', () => {
    const due = dueThisWeek(PLAN, STATE, [sport('2026-12-11', 'basketball', basketball)], working(upperB, '2026-12-12'), '2026-12-12');
    expect(due.size).toBe(0);
    expect(itemsOf('bonus').length).toBeGreaterThan(0);
  });

  it('is empty without a plan', () => {
    expect(dueThisWeek(undefined, undefined, [], null, day).size).toBe(0);
    expect(at(day)).toBeGreaterThan(0);
  });
});
