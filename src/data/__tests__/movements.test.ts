import { describe, expect, it } from '@jest/globals';

import { EXERCISES, getExercise } from '@/data/exercises';
import { JOINTS, MOVEMENTS, PATTERNS, type Joint } from '@/data/movements';
import { COURT_READY_PLAN } from '@/data/plan-templates/court-ready';
import { easierSwaps, type SuggestContext } from '@/lib/suggest';

const lifts = EXERCISES.filter((e) => e.kind === 'standard' || e.kind === 'care');

describe('movements', () => {
  it('has one for every lift and care drill, and for nothing else', () => {
    expect(Object.keys(MOVEMENTS).sort()).toEqual(lifts.map((e) => e.id).sort());
  });

  it('uses every kind of movement', () => {
    const used = new Set(Object.values(MOVEMENTS).map((m) => m.pattern));
    expect([...used].sort()).toEqual(Object.keys(PATTERNS).sort());
  });

  // The guide's page "Lifts to skip for now": the lift, the joint it names, and what to do instead.
  it.each<[string, Joint, string[]]>([
    ['benchpress', 'shoulder', ['flatpress', 'alt_machinepress']],
    ['chest_dip', 'shoulder', ['pushup', 'lowhighfly']],
    ['triceps_dip', 'shoulder', ['pushup', 'lowhighfly']],
    ['bench_dip', 'shoulder', ['pushup', 'lowhighfly']],
    ['barbell_upright_row', 'shoulder', ['lateral']],
    ['barbell_overhead_press', 'shoulder', ['lateral', 'incline']],
    ['backsquat', 'shoulder', ['legpress', 'hack_squat']],
    ['backsquat', 'elbow', ['legpress', 'hack_squat']],
    ['barbell_curl', 'elbow', ['curl']],
    ['ez_bar_skull_crusher', 'elbow', ['pushdown']],
    ['dumbbell_fly', 'shoulder', ['cablefly', 'alt_pecdeck']],
  ])('%s is harder on the %s than what the guide offers instead', (id, joint, instead) => {
    const load = (x: string) => MOVEMENTS[x].load[joint] ?? 0;
    expect(Object.values(MOVEMENTS[id].load)).toContain(3);
    for (const other of instead) expect(load(other)).toBeLessThan(load(id));
  });

  // The "If it hurts" advice in the exercises' own texts: the exercise, the joint, and what to do instead.
  it.each<[string, Joint, string]>([
    ['incline', 'shoulder', 'alt_inclinemachine'],
    ['flatpress', 'shoulder', 'alt_machinepress'],
    ['flatpress', 'shoulder', 'alt_floorpress'],
    ['benchpress', 'shoulder', 'flatpress'],
    ['benchpress', 'shoulder', 'alt_machinepress'],
    ['lowhighfly', 'shoulder', 'alt_pecdeck'],
    ['shoulderpress', 'shoulder', 'alt_inclinemachine'],
    ['lateral', 'shoulder', 'single_arm_cable_lateral_raise'],
    ['csrow', 'elbow', 'alt_machinerow'],
    ['cablerow', 'elbow', 'alt_machinerow'],
    ['pullup', 'shoulder', 'pulldown'],
    ['latpulldown', 'elbow', 'pulldown'],
    ['curl', 'elbow', 'hammer'],
    ['ohext', 'shoulder', 'pushdown'],
    ['ohext', 'elbow', 'pushdown'],
    ['bss', 'knee', 'alt_reverselunge'],
    ['backsquat', 'shoulder', 'legpress'],
    ['backsquat', 'knee', 'alt_gobletsquat'],
    ['legext', 'knee', 'legpress'],
    ['barbellrdl', 'lowerBack', 'rdl'],
    ['crunch', 'lowerBack', 'alt_deadbug'],
  ])('%s: when the %s hurts, %s is what the app suggests too', (id, joint, instead) => {
    const nothing: SuggestContext = { catalog: EXERCISES, last: new Map(), equipment: new Set(), inWorkout: new Set(), due: new Map() };
    const group = easierSwaps(getExercise(id), nothing).find((g) => g.joints.includes(joint));
    expect(group?.suggestions.map((x) => x.ex.id)).toContain(instead);
  });

  it('keeps Court-Ready off the hard end for the shoulder and the elbows', () => {
    // The plan is written around them.
    for (const { items } of COURT_READY_PLAN.workouts) {
      for (const { exerciseId } of items) {
        const { load } = MOVEMENTS[exerciseId];
        expect(load.shoulder ?? 0).toBeLessThan(3);
        expect(load.elbow ?? 0).toBeLessThan(3);
      }
    }
  });

  it('names joints the app has a word for', () => {
    for (const { load } of Object.values(MOVEMENTS)) {
      for (const joint of Object.keys(load)) expect(JOINTS).toContain(joint);
    }
  });
});
