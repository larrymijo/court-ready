import { describe, expect, it } from '@jest/globals';

import { COURT_READY_PLAN } from '@/data/plan-templates/court-ready';
import { gym, lower, sport } from '@/lib/__fixtures__/training';
import { dayText, firstSessionDay, periodOptions, periodSpan, pickPeriod, type PeriodId } from '@/lib/statsPeriod';

const SUN = '2026-12-13';
const WED = '2026-12-16';
const state = { start: '2026-10-12' };
const options = (today: string, workouts: Parameters<typeof periodOptions>[0]['workouts'], start = state) =>
  periodOptions({ today, workouts, plan: COURT_READY_PLAN, state: start });
const period = (id: PeriodId, today: string, workouts: Parameters<typeof periodOptions>[0]['workouts'], start = state) =>
  options(today, workouts, start).find((p) => p.id === id)!;

describe('periodOptions', () => {
  const since = gym('2026-08-03');

  it('lists the periods in order, with their days in words', () => {
    expect(options(SUN, [since, sport(SUN, 'running')]).map((p) => [p.label, p.range])).toEqual([
      ['This week', 'Mon 7 Dec to today'],
      ['4 weeks', '16 Nov to today'],
      ['12 weeks', '21 Sep to today'],
      ['This plan', 'Court-Ready, since 12 Oct'],
      ['All time', 'since your first session, 3 Aug'],
    ]);
  });

  it('holds 28 days with today', () => {
    // Wednesday, Lower done; Sunday, nothing planned; Wednesday, with its session done on Tuesday.
    const p = period('4w', WED, [since, gym(WED)]);
    expect([p.from, p.to, p.weeks, p.open]).toEqual(['2026-11-19', WED, 4, false]);
    expect(p.before).toEqual({ from: '2026-10-22', to: '2026-11-18' });
    expect(period('4w', SUN, [since])).toMatchObject({ from: '2026-11-16', open: false });
    expect(period('4w', WED, [since, gym('2026-12-15', [], lower)])).toMatchObject({ from: '2026-11-19', open: false });
    expect(periodOptions({ today: WED, workouts: [since] })[1]).toMatchObject({ from: '2026-11-19', open: false });
  });

  it('starts a day earlier while the session planned for today is still to come', () => {
    const p = period('4w', WED, [since]);
    expect([p.from, p.to, p.weeks, p.open]).toEqual(['2026-11-18', WED, 4, true]);
    expect(p.before).toEqual({ from: '2026-10-21', to: '2026-11-17' });
    expect(period('12w', WED, [since]).from).toBe('2026-09-23');
    // Only Wednesday to Tuesday are over: a week and six days since the 3rd.
    expect(period('4w', WED, [gym('2026-12-03')]).weeks).toBeCloseTo(13 / 7);
  });

  it('divides by the time since the first session, and never by less than a week', () => {
    expect(period('4w', SUN, [gym('2026-11-30'), gym(SUN)]).weeks).toBe(2);
    expect(period('4w', SUN, [gym('2026-12-12'), gym(SUN)]).weeks).toBe(1);
    expect(period('12w', SUN, [gym('2026-11-30'), gym(SUN)]).weeks).toBe(2);
    expect(period('plan', SUN, [since, gym(SUN)]).weeks).toBe(9);
    expect(period('all', SUN, [since, gym(SUN)]).weeks).toBe(19);
    expect(period('week', SUN, [since]).weeks).toBe(1);
  });

  it('compares only with weeks that were trained from about their start', () => {
    // The four weeks before start on 19 Oct.
    expect(period('4w', SUN, [gym('2026-10-19'), gym(SUN)]).before).not.toBeNull();
    expect(period('4w', SUN, [gym('2026-10-25'), gym(SUN)]).before).not.toBeNull();
    expect(period('4w', SUN, [gym('2026-10-26'), gym(SUN)]).before).toBeNull();
    for (const id of ['week', 'plan', 'all'] as const) expect(period(id, SUN, [since, gym(SUN)]).before).toBeNull();
  });

  it('leaves the plan out until it has started, and shows 4 weeks instead', () => {
    const list = options(SUN, [since], { start: '2026-12-14' });
    expect(list.map((p) => p.id)).toEqual(['week', '4w', '12w', 'all']);
    expect(pickPeriod(list, 'plan').id).toBe('4w');
    expect(pickPeriod(list, 'all').id).toBe('all');
    expect(periodOptions({ today: SUN, workouts: [] }).map((p) => p.id)).toEqual(['week', '4w', '12w', 'all']);
  });

  it('works without any session', () => {
    const all = period('all', SUN, []);
    expect([all.from, all.to, all.weeks, all.range]).toEqual([SUN, SUN, 1, 'from your first session on']);
    expect(period('4w', SUN, []).before).toBeNull();
  });

  it('says today on a Monday', () => {
    expect(period('week', '2026-12-14', []).range).toBe('today, Monday');
  });
});

describe('days and spans in words', () => {
  it('adds the year to a day long ago', () => {
    expect(dayText('2026-08-03', SUN)).toBe('3 Aug');
    expect(dayText('2025-12-20', SUN)).toBe('20 Dec 2025');
  });

  it('names a period after a number', () => {
    const list = options(SUN, [gym('2026-08-03'), gym(SUN)]);
    expect(list.map((p) => periodSpan(p))).toEqual(['this week', 'in 4 weeks', 'in 12 weeks', 'since 12 Oct', 'since 3 Aug']);
    expect(list.map((p) => periodSpan(p, 'over')).slice(0, 2)).toEqual(['this week', 'over 4 weeks']);
  });

  it('finds the first finished session in any order', () => {
    expect(firstSessionDay([gym(SUN), gym('2026-08-03'), sport(WED, 'running')])).toBe('2026-08-03');
    expect(firstSessionDay([{ ...gym(SUN), finishedAt: undefined }])).toBeNull();
  });
});
