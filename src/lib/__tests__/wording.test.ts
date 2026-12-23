import { describe, expect, it } from '@jest/globals';

import { getExercise } from '@/data/exercises';
import { COURT_READY_PLAN } from '@/data/plan-templates/court-ready';
import { formatSet } from '@/lib/format';
import { planDescription, planListLine, planWeekView, sessionsPerWeekText, weekSessionLine } from '@/lib/planView';
import { exerciseTargets } from '@/lib/progression';
import { routineSummary } from '@/lib/routineSummary';
import type { Plan } from '@/lib/types';

describe('count wording', () => {
  it.each([
    [1, '1 rep'],
    [2, '2 reps'],
  ])('uses the right rep label for %i', (count, label) => {
    const repsOnly = { tracking: 'reps', equipment: 'bodyweight' } as const;
    expect(formatSet(repsOnly, null, count)).toBe(label);
    expect(formatSet(repsOnly, null, count, true)).toBe(`× ${count}`);
    expect(exerciseTargets(getExercise('incline'), { sets: 1, repsMin: count, repsMax: 3, rir: '2' }, [], { now: 0 }).reason)
      .toBe(`First time: pick a weight you can lift for ${label} at RIR 2.`);
  });

  it.each([
    [1, 0, '1 gym session a week'],
    [2, 0, '2 gym sessions a week'],
    [0, 1, '1 sport session a week'],
    [0, 2, '2 sport sessions a week'],
    [1, 1, '1 gym session and 1 sport session a week'],
    [1, 2, '1 gym session and 2 sport sessions a week'],
    [2, 1, '2 gym sessions and 1 sport session a week'],
    [3, 2, '3 gym and 2 sport sessions a week'],
  ])('words %i gym and %i sport sessions per week', (gymPerWeek, sportPerWeek, expected) => {
    expect(sessionsPerWeekText({ gymPerWeek, sportPerWeek })).toBe(expected);
  });

  it.each([
    [1, 'an optional Lower + Core'],
    [2, 'Lower + Core and Upper B as optional workouts'],
  ])('describes %i optional gym workouts alongside a required workout', (count, extra) => {
    const workouts = COURT_READY_PLAN.workouts.slice(0, count + 1);
    const plan: Plan = {
      ...COURT_READY_PLAN,
      workouts,
      sports: [],
      week: workouts.map((workout, i) => ({
        sessions: [{ ref: { kind: 'gym', workoutId: workout.id }, optional: i > 0 }],
      })),
    };
    expect(planDescription(plan)).toBe(`Upper A, once a week, plus ${extra}. Gym only.`);
  });
});

describe('summary lines', () => {
  it.each([
    [1, '1 sport session', '1 day'],
    [2, '2 sport sessions', '2 days'],
  ])('summarizes a sport-only plan with %i sessions', (count, sessions, untilStart) => {
    const sports = COURT_READY_PLAN.sports.slice(0, count);
    const plan: Plan = {
      ...COURT_READY_PLAN,
      workouts: [],
      sports,
      week: sports.map((sport) => ({ sessions: [{ ref: { kind: 'sport', sessionId: sport.id } }] })),
    };
    expect(planDescription(plan)).toBe('Sport sessions. Sport only.');
    expect(planListLine(plan, { status: 'unused' })).toBe(`Sport only · ${sessions} a week`);
    expect(planListLine(plan, { status: 'notStarted', daysUntilStart: count, startISO: '2026-11-16' }))
      .toBe(`Sport only · starts in ${untilStart}`);
    expect(planListLine(plan, { status: 'active', week: count, cycle: 1, phase: 'build', cycleLength: null }))
      .toBe(`Sport only · week ${count}`);
    expect(planListLine(plan, { status: 'paused', week: count, cycle: 1, phase: 'build', cycleLength: null, leftAtWeek: count }))
      .toBe(`Sport only · paused at week ${count}`);
    const optionalOnly = {
      ...plan,
      week: plan.week.map((day) => ({ sessions: day.sessions.map((session) => ({ ...session, optional: true })) })),
    };
    expect(planListLine(optionalOnly, { status: 'unused' })).toBe('Sport only');
  });

  it.each([
    [1, '1 exercise', ''],
    [2, '2 exercises', '   '],
  ])('omits blank focus in a workout with %i exercises', (count, exercises, focus) => {
    const upper = COURT_READY_PLAN.workouts[0];
    const workout = { ...upper, focus, minutes: count, items: upper.items.slice(0, count) };
    const plan = { ...COURT_READY_PLAN, workouts: [workout] };
    const day = planWeekView(plan, undefined, [], '2026-11-09').days[0];
    const session = day.sessions[0];
    expect(routineSummary(workout)).toBe(`${exercises} · about ${count} min`);
    expect(weekSessionLine(day, session)).toBe(`${count} min · today`);
    expect(weekSessionLine(day, { ...session, done: true })).toBe('done');
  });
});
