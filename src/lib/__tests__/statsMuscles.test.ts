import { describe, expect, it } from '@jest/globals';

import { COURT_READY_PLAN as PLAN } from '@/data/plan-templates/court-ready';
import { bonus, exercise, gym, lower, sport, upperA, upperB, type Sets } from '@/lib/__fixtures__/training';
import { findExercise } from '@/lib/exerciseCatalog';
import { prescribeItem } from '@/lib/plans';
import { firstSessionDay, periodOptions, type PeriodId } from '@/lib/statsPeriod';
import { muscleStats, shareStep, TRAINED_MUSCLES } from '@/lib/statsMuscles';
import { muscleSets, plannedMuscleSets } from '@/lib/stats';
import { planComparison, trainingWeeks } from '@/lib/statsWeeks';
import type { PhaseId, Workout } from '@/lib/types';

const SUN = '2026-12-13';
const state = { start: '2026-10-12' };
const find = (id: string) => findExercise(id);
const sets = (n: number): Sets => Array.from({ length: n }, () => [20, 10]);

/** A plan workout with exactly the sets the plan asks for in that phase. */
function asPlanned(day: string, session: typeof upperA, phase: PhaseId): Workout {
  const workout = PLAN.workouts.find((w) => w.id === session.sessionId)!;
  const exercises = workout.items.map((item) => exercise(item.exerciseId, sets(prescribeItem(item, find(item.exerciseId)!, workout, { phase }).sets)));
  return gym(day, exercises, { ...session, phase });
}
const week = (mon: string, wed: string, sat: string, phase: PhaseId) => [
  asPlanned(mon, upperA, phase),
  asPlanned(wed, lower, phase),
  asPlanned(sat, upperB, phase),
];
const FOUR = [
  ...week('2026-11-16', '2026-11-18', '2026-11-21', 'build'),
  ...week('2026-11-23', '2026-11-25', '2026-11-28', 'deload'),
  ...week('2026-11-30', '2026-12-02', '2026-12-05', 'push'),
  ...week('2026-12-07', '2026-12-09', '2026-12-12', 'push'),
];

function stats(id: PeriodId, today: string, workouts: Workout[], start = state) {
  const period = periodOptions({ today, workouts, plan: PLAN, state: start }).find((p) => p.id === id)!;
  const weeks = trainingWeeks({ period, workouts, plan: PLAN, state: start });
  const comparison = planComparison(weeks, period, firstSessionDay(workouts));
  const list = muscleStats({ period, workouts, weeks, comparison, plan: PLAN, find });
  return { list, of: (m: string) => list.find((x) => x.muscle === m)! };
}

describe('muscleStats', () => {
  it('matches the plan when every session is done as planned', () => {
    const { list } = stats('4w', SUN, FOUR);
    const phases: PhaseId[] = ['build', 'deload', 'push', 'push'];
    for (const m of list) {
      const asked = phases.reduce((n, phase) => n + (plannedMuscleSets(PLAN, phase, find)[m.muscle] ?? 0), 0);
      expect(m.sets).toBe(asked);
      expect(m.perWeek).toBe(asked / 4);
      expect(m.planPerWeek).toBe(asked / 4);
      expect(m.flag).toBeNull();
    }
    expect(list.find((m) => m.muscle === 'chest')!.sets).toBeGreaterThan(40);
  });

  it('ranks by sets, and the shares follow the ranking', () => {
    const { list } = stats('4w', SUN, FOUR);
    expect(list).toHaveLength(TRAINED_MUSCLES.length);
    expect(list.map((m) => m.sets)).toEqual(list.map((m) => m.sets).sort((a, b) => b - a));
    expect(list[0].share).toBe(1);
    for (const m of list) expect(m.share).toBe(m.sets / list[0].sets);
  });

  it('flags what is under 85% or over 115% of the plan', () => {
    // One of four leg days missed, and an extra session for the arms.
    const missed = FOUR.filter((w) => !(w.sessionId === 'lower' && w.startedAt > new Date(2026, 11, 1).getTime() && w.startedAt < new Date(2026, 11, 3).getTime()));
    const extra = gym('2026-12-10', [exercise('pushdown', sets(9))], bonus);
    const { of } = stats('4w', SUN, [...missed, extra]);
    expect(of('quads')).toMatchObject({ flag: 'below' });
    expect(of('quads').perWeek / of('quads').planPerWeek!).toBeCloseTo(0.7, 1);
    expect(of('triceps')).toMatchObject({ flag: 'above' });
    expect(of('back').flag).toBeNull();
  });

  it('does not call a session that is still to come a gap', () => {
    // Wednesday morning, before Lower: the four leg days before it count.
    const before = week('2026-11-09', '2026-11-11', '2026-11-14', 'build');
    const history = [...before, ...FOUR.slice(0, 10)];
    const { of } = stats('4w', '2026-12-09', history);
    expect(of('quads').flag).toBeNull();
    expect(of('quads').sets).toBe(of('quads').planPerWeek! * 4);
  });

  it("shows this week's sets against the whole week, without flags", () => {
    const { of } = stats('week', '2026-12-08', FOUR.filter((w) => w.startedAt < new Date(2026, 11, 8).getTime()));
    const upper = muscleSets([asPlanned('2026-12-07', upperA, 'push')], find);
    const asked = plannedMuscleSets(PLAN, 'push', find);
    expect(of('chest')).toMatchObject({ perWeek: upper.chest, planPerWeek: asked.chest, flag: null });
    expect(of('quads')).toMatchObject({ perWeek: 0, planPerWeek: asked.quads, flag: null });
  });

  it('gives the sets per week alone when the plan was not in use', () => {
    const others = FOUR.map((w) => ({ ...w, planId: 'definition' }));
    const { of } = stats('4w', SUN, [gym('2026-08-03'), ...others], { start: '2026-12-07' });
    expect(of('chest').planPerWeek).toBeNull();
    expect(of('chest').flag).toBeNull();
    expect(of('chest').perWeek).toBe(of('chest').sets / 4);
  });

  it('compares only the weeks of the plan when it started a week into the period', () => {
    const lots = gym('2026-11-17', [exercise('incline', sets(30))]);
    const plan = [
      ...week('2026-11-23', '2026-11-25', '2026-11-28', 'learn'),
      ...week('2026-11-30', '2026-12-02', '2026-12-05', 'learn'),
      ...week('2026-12-07', '2026-12-09', '2026-12-12', 'build'),
    ];
    const { of } = stats('4w', SUN, [gym('2026-08-03'), lots, ...plan], { start: '2026-11-23' });
    expect(of('chest').sets).toBeGreaterThan(50);
    expect(of('chest').flag).toBeNull();
    expect(of('chest').perWeek).toBeCloseTo(of('chest').planPerWeek!);
  });

  it('gives the last four weeks, oldest first', () => {
    const { of } = stats('all', SUN, FOUR);
    expect(of('quads').recent).toEqual((['build', 'deload', 'push', 'push'] as const).map((p) => plannedMuscleSets(PLAN, p, find).quads));
    expect(stats('4w', SUN, FOUR.slice(0, 3)).of('quads').recent).toEqual([plannedMuscleSets(PLAN, 'build', find).quads, 0, 0, 0]);
  });

  it('knows no sets from sport, and nothing without sessions', () => {
    for (const m of stats('4w', SUN, [sport('2026-12-08', 'volleyball')]).list) expect([m.sets, m.share]).toEqual([0, 0]);
    expect(stats('4w', SUN, []).list.every((m) => m.sets === 0 && m.planPerWeek === null)).toBe(true);
  });
});

describe('shareStep', () => {
  it('gives six steps from none to the most', () => {
    expect([0, 0.01, 0.24, 0.25, 0.44, 0.45, 0.64, 0.65, 0.84, 0.85, 1].map(shareStep)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  });
});
