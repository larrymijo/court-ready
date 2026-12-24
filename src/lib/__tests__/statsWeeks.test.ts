import { describe, expect, it } from '@jest/globals';

import { COURT_READY_PLAN as PLAN } from '@/data/plan-templates/court-ready';
import { basketball, bonus, gym, lower, sport, upperA, upperB, volleyball } from '@/lib/__fixtures__/training';
import { firstSessionDay, periodBefore, periodOptions, type PeriodId } from '@/lib/statsPeriod';
import { planComparison, sessionTotals, trainingWeeks, weekLabels } from '@/lib/statsWeeks';
import type { Workout } from '@/lib/types';

// Court-Ready plans Mon Upper A, Tue volleyball, Wed Lower, Fri basketball, Sat Upper B; Thu and Sun are optional.
const SUN = '2026-12-13';
const state = { start: '2026-10-12' };

/** A full week of the plan, from its Monday. */
function fullWeek(mon: string, tue: string, wed: string, fri: string, sat: string): Workout[] {
  return [
    gym(mon, [], upperA),
    sport(tue, 'volleyball', volleyball),
    gym(wed, [], lower),
    sport(fri, 'basketball', basketball),
    gym(sat, [], upperB),
  ];
}
const W6 = fullWeek('2026-11-16', '2026-11-17', '2026-11-18', '2026-11-20', '2026-11-21');
const W7 = fullWeek('2026-11-23', '2026-11-24', '2026-11-25', '2026-11-27', '2026-11-28');
const W8 = fullWeek('2026-11-30', '2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05');
const W9 = fullWeek('2026-12-07', '2026-12-08', '2026-12-09', '2026-12-11', '2026-12-12');

function weeksOf(id: PeriodId, today: string, workouts: Workout[], start = state, plan = PLAN) {
  const period = periodOptions({ today, workouts, plan, state: start }).find((p) => p.id === id)!;
  const weeks = trainingWeeks({ period, workouts, plan, state: start });
  return { period, weeks, totals: sessionTotals(weeks), comparison: planComparison(weeks, period, firstSessionDay(workouts)) };
}
/** One letter per day: G gym, S sport, B both, - missed, . nothing. */
const marks = (w: ReturnType<typeof trainingWeeks>[number]) =>
  w.days.map((d) => (d.gym && d.sport ? 'B' : d.gym ? 'G' : d.sport ? 'S' : d.missed ? '-' : '.')).join('');

describe('trainingWeeks', () => {
  it('counts planned sessions, and what came on top', () => {
    const extra = [gym('2026-11-19', [], bonus), sport('2026-11-22', 'running'), gym('2026-12-10', [], bonus), sport(SUN, 'running')];
    const missed = W8.filter((w) => w.sessionId !== 'lower');
    const { weeks, totals } = weeksOf('4w', SUN, [...W6, ...W7, ...missed, ...W9, ...extra]);
    expect(weeks.map((w) => w.monday)).toEqual(['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07']);
    expect(weeks.map(marks)).toEqual(['GSGGSGS', 'GSG.SG.', 'GS-.SG.', 'GSGGSGS']);
    expect(weeks.map((w) => [w.done.gym + w.done.sport, w.planned.gym + w.planned.sport])).toEqual([[5, 5], [5, 5], [4, 5], [5, 5]]);
    expect(totals).toEqual({
      planned: { gym: 12, sport: 8 },
      done: { gym: 11, sport: 8 },
      trained: { gym: 13, sport: 10 },
      extra: { gym: 2, sport: 2 },
    });
    expect(weeks.map((w) => [w.planWeek, w.phase, w.lighter])).toEqual([
      [6, 'build', false],
      [7, 'deload', true],
      [8, 'push', false],
      [9, 'push', false],
    ]);
  });

  it('counts a session done on another day of its week, and marks no day as missed', () => {
    const { weeks, totals } = weeksOf('4w', SUN, [...W6, ...W7, ...W8, ...W9.filter((w) => w.sessionId !== 'uppera'), gym('2026-12-10', [], upperA)]);
    expect(marks(weeks[3])).toBe('.SGGSG.');
    expect(totals.done).toEqual(totals.planned);
    expect(totals.extra).toEqual({ gym: 0, sport: 0 });
  });

  it('shows a day with gym and sport as both', () => {
    const { weeks } = weeksOf('4w', SUN, [...W6, ...W9, sport('2026-12-12', 'running')]);
    expect(marks(weeks[3])).toBe('GSG.SB.');
  });

  it("doesn't count today's and later sessions as missed, but shows them as open", () => {
    // Wednesday 9 Dec, before training: the period starts on Wednesday 11 Nov.
    const history = [...W6, ...W7, ...W8, ...W9.slice(0, 2), gym('2026-08-03')];
    const { period, weeks, totals } = weeksOf('4w', '2026-12-09', history);
    expect(period.from).toBe('2026-11-11');
    expect(weeks).toHaveLength(5);
    const now = weeks[4];
    expect(marks(now)).toBe('GS.....');
    expect(now.planned).toEqual({ gym: 1, sport: 1 });
    expect(now.days.map((d) => (d.open.gym ? 'g' : d.open.sport ? 's' : '.')).join('')).toBe('..g.sg.');
    // Of the first week only Wednesday to Sunday count: Lower, basketball and Upper B, none of them done.
    expect(marks(weeks[0])).toBe('..-.--.');
    expect(weeks[0].planned).toEqual({ gym: 2, sport: 1 });
    expect(weeks[0].days.map((d) => d.inside)).toEqual([false, false, true, true, true, true, true]);
    expect(totals.done).toEqual({ gym: 10, sport: 7 });
  });

  it('counts a session done early as planned and done', () => {
    // Saturday's Upper B on Thursday; it is Friday, so the period starts on Saturday 14 Nov.
    const before = gym('2026-11-14', [], upperB);
    const { totals } = weeksOf('4w', '2026-12-11', [before, ...W6, ...W7, ...W8, ...W9.slice(0, 4), gym('2026-12-10', [], upperB)]);
    expect(totals.done).toEqual(totals.planned);
    expect(totals.extra).toEqual({ gym: 0, sport: 0 });
  });

  it('counts the whole week in "This week"', () => {
    const { weeks, totals } = weeksOf('week', '2026-12-09', [...W8, ...W9.slice(0, 2)]);
    expect(weeks).toHaveLength(1);
    expect(totals.planned).toEqual({ gym: 3, sport: 2 });
    expect(totals.done).toEqual({ gym: 1, sport: 1 });
    expect(weeks[0].workouts.map((w) => w.workout.id)).toEqual(['uppera', 'lower', 'upperb']);
  });

  it('asks nothing of weeks before the plan started or in which another plan was followed', () => {
    const loose = W6.map((w) => ({ ...w, planId: undefined, sessionId: undefined }));
    const other = [gym('2026-11-23', [], { planId: 'definition', sessionId: 'push' })];
    const { weeks, totals } = weeksOf('4w', SUN, [...loose, ...other, ...W8, ...W9], { start: '2026-11-23' });
    expect(weeks.map((w) => w.covered)).toEqual([false, false, true, true]);
    expect(weeks[0].planned).toEqual({ gym: 0, sport: 0 });
    expect(marks(weeks[1])).toBe('G......');
    expect(totals.extra).toEqual({ gym: 4, sport: 2 });
  });

  it('still knows the weeks of the plan after its start was moved', () => {
    const before = [...W7, ...W8].map((w) => ({ ...w, week: w.startedAt < W8[0].startedAt ? 7 : 8, phase: w.startedAt < W8[0].startedAt ? ('deload' as const) : ('push' as const) }));
    const { weeks, comparison } = weeksOf('4w', SUN, [...W6, ...before, ...W9], { start: '2026-12-07' });
    expect(weeks.map((w) => w.covered)).toEqual([true, true, true, true]);
    expect(weeks.map((w) => [w.planWeek, w.phase]).slice(1)).toEqual([[7, 'deload'], [8, 'push'], [1, 'learn']]);
    expect(weeks[1].workouts[0].phase).toBe('deload');
    expect(comparison).toMatchObject({ weeks: 4, whole: true });
  });

  it('counts nothing as missed from before the first session', () => {
    // The plan started on 12 Oct, but the app was first used on Wednesday 25 Nov.
    const { weeks, totals } = weeksOf('12w', SUN, [...W7.slice(2), ...W8, ...W9]);
    const first = weeks.findIndex((w) => w.covered);
    expect(weeks[first].monday).toBe('2026-11-23');
    expect(marks(weeks[first])).toBe('..G.SG.');
    expect(weeks[first].planned).toEqual({ gym: 2, sport: 1 });
    expect(weeks[first - 1].planned).toEqual({ gym: 0, sport: 0 });
    expect(totals.done).toEqual(totals.planned);
  });

  it('counts the last day of an earlier period as over', () => {
    const { period } = weeksOf('4w', '2026-12-16', [gym('2026-08-03'), ...W6]);
    const before = periodBefore(period)!;
    // Ends on Tuesday 17 Nov; Monday's and Tuesday's sessions were not done.
    expect(before).toMatchObject({ to: '2026-11-17', before: null, open: false });
    const weeks = trainingWeeks({ period: before, workouts: [], plan: PLAN, state, today: '2026-12-16' });
    expect(marks(weeks[weeks.length - 1])).toBe('--.....');
    expect(weeks[weeks.length - 1].planned).toEqual({ gym: 1, sport: 1 });
  });

  it('works without a plan and without sessions', () => {
    const period = periodOptions({ today: SUN, workouts: [] })[1];
    const weeks = trainingWeeks({ period, workouts: [] });
    expect(weeks.map(marks)).toEqual(['.......', '.......', '.......', '.......']);
    expect(planComparison(weeks, period, null)).toBeNull();
  });
});

describe('weekLabels', () => {
  const all = [...W6, ...W7, ...W8, ...W9, sport(SUN, 'running')];
  const labels = (id: PeriodId) => {
    const { weeks, period } = weeksOf(id, SUN, all);
    return weekLabels(weeks, period);
  };
  it('gives the Monday of few weeks, the week of the plan, or the month where it begins', () => {
    expect(labels('4w')).toEqual(['16 Nov', '23 Nov', '30 Nov', '7 Dec']);
    expect(labels('plan')).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
    expect(labels('12w')).toEqual(['Sep', '', 'Oct', '', '', '', 'Nov', '', '', '', '', 'Dec']);
  });
});

describe('planComparison', () => {
  const four = [...W6, ...W7, ...W8, ...W9];
  /** The same sessions, as if they had been another plan's. */
  const other = (list: Workout[]) => list.map((w) => ({ ...w, planId: 'definition' }));

  it('covers the whole period when the plan was in use all the time', () => {
    const { comparison } = weeksOf('4w', SUN, [gym('2026-08-03'), ...four, sport(SUN, 'running')]);
    expect(comparison).toMatchObject({ weeks: 4, whole: true });
    expect(comparison!.has('2026-11-16')).toBe(true);
    expect(comparison!.has('2026-11-15')).toBe(false);
  });

  it('leaves out the time before the first session', () => {
    const { comparison } = weeksOf('12w', SUN, [...four, sport(SUN, 'running')], { start: '2026-11-16' });
    expect(comparison).toMatchObject({ weeks: 4, whole: true });
  });

  it('compares the covered part when the plan started a little later than the period', () => {
    const { comparison } = weeksOf('4w', SUN, [gym('2026-08-03'), ...other(W6), ...W7, ...W8, ...W9], { start: '2026-11-23' });
    expect(comparison).toMatchObject({ weeks: 3, whole: false });
    expect(comparison!.has('2026-11-21')).toBe(false);
    expect(comparison!.has('2026-11-23')).toBe(true);
  });

  it('gives none when the plan was in use for too little of the period', () => {
    expect(weeksOf('4w', SUN, [gym('2026-08-03'), ...other([...W6, ...W7]), ...W8, ...W9], { start: '2026-11-30' }).comparison).toBeNull();
    expect(weeksOf('12w', SUN, [gym('2026-08-03'), ...four], { start: '2026-10-05' }).comparison).toMatchObject({ weeks: 10, whole: false });
    expect(weeksOf('all', SUN, [gym('2026-08-03'), ...four]).comparison).toBeNull();
  });

  it('gives none for a plan with only optional sessions', () => {
    const optional = { ...PLAN, week: PLAN.week.map((d) => ({ ...d, sessions: d.sessions.map((s) => ({ ...s, optional: true })) })) };
    expect(weeksOf('4w', SUN, four, state, optional).comparison).toBeNull();
  });
});
