import { describe, expect, it } from '@jest/globals';

import { examplePlans } from '@/data/plan-templates';
import { addDaysISO, parseISODate } from '@/lib/dates';
import { findExercise } from '@/lib/exerciseCatalog';
import { nextTime } from '@/lib/nextTime';
import { exerciseTargets, recentSessions, setsText } from '@/lib/progression';
import type { Workout } from '@/lib/types';
import { buildPlanWorkout } from '@/store/planData';

const plan = examplePlans()[0];
const START = '2026-10-05';
const state = { start: START };
const HOUR = 3_600_000;
const at = (date: string) => parseISODate(date).getTime() + 17 * HOUR;

/** Court-Ready's Upper A on the Monday of a week, with every set logged. */
function upperA(week: number, history: Workout[]): Workout {
  const date = addDaysISO(START, (week - 1) * 7);
  const w = buildPlanWorkout(plan, state, 'uppera', { history, today: date, now: at(date) })!;
  for (const e of w.exercises) e.sets.forEach((s, i) => Object.assign(s, { weight: s.weight ?? 20, reps: e.target!.repsMin + 1 - (i > 1 ? 1 : 0), done: true }));
  return { ...w, id: `w${week}`, finishedAt: at(date) + HOUR };
}

function through(weeks: number): Workout[] {
  let history: Workout[] = [];
  for (let week = 1; week <= weeks; week++) history = [upperA(week, history), ...history];
  return history;
}

const after = (history: Workout[], workout = history[0]) => nextTime({ workout, workouts: history, plan, state, isActive: true, find: (id) => findExercise(id) });

describe('next time', () => {
  // Weeks 1–2 learn, 3–6 build, 7 lighter, 8–11 push, 12 lighter.
  it.each([1, 2, 3, 6, 7, 8, 11, 12])('after week %i is exactly what the app asks a week later', (week) => {
    const history = through(week);
    const shown = after(history)!;
    const date = addDaysISO(START, week * 7);
    const real = buildPlanWorkout(plan, state, 'uppera', { history, today: date, now: at(date) })!;
    expect(shown.phase).toBe(real.phase);
    for (const item of shown.exercises) {
      const logged = history[0].exercises.find((e) => e.id === item.id)!;
      const e = real.exercises.find((x) => x.itemKey === logged.itemKey)!;
      const ex = findExercise(e.exerciseId)!;
      const targets = exerciseTargets(ex, e.target!, recentSessions(ex.id, history, e.target), { now: real.startedAt, phase: real.phase, progression: plan.progression });
      expect([item.name, item.goal, item.reason]).toEqual([ex.name, setsText(ex, targets.sets), targets.reason]);
    }
    expect(shown.exercises.length).toBeGreaterThan(5);
  });

  it('asks for half the sets before a lighter week', () => {
    const history = through(6);
    const incline = after(history)!.exercises.find((e) => e.name === 'Low-incline dumbbell press')!;
    expect(history[0].exercises[0].sets).toHaveLength(3);
    expect(incline.goal).toMatch(/^\d+ kg × \d+ · \d+$/);
  });

  it('leaves out what the plan doesn’t have, and says nothing without a plan', () => {
    const history = through(3);
    const w = structuredClone(history[0]);
    w.exercises[1].exerciseId = 'alt_machinerow';
    w.exercises.push({ ...structuredClone(w.exercises[0]), id: 'added', itemKey: undefined, exerciseId: 'hammer' });
    expect(after([w, ...history.slice(1)], w)!.exercises.map((e) => e.name)).not.toEqual(expect.arrayContaining(['Machine row']));
    expect(after([w, ...history.slice(1)], w)!.exercises.map((e) => e.name)).not.toEqual(expect.arrayContaining(['Hammer curl']));
    expect(after(history, { ...history[0], planId: undefined, sessionId: undefined })).toBeNull();
  });
});
