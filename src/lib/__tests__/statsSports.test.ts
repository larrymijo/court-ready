import { describe, expect, it } from '@jest/globals';

import { gym, sport } from '@/lib/__fixtures__/training';
import { allSports, paceChange, paceClock, runs, sportSessions, sportTotals, sportWeeks } from '@/lib/statsSports';
import { paceText } from '@/lib/sportSession';

const range = { from: '2026-11-16', to: '2026-12-13' };
const workouts = [
  sport('2026-12-13', 'running', { minutes: 32, distanceKm: 5.6, effort: 7 }),
  sport('2026-12-08', 'volleyball', { minutes: 90, effort: 6, match: true }),
  sport('2026-11-20', 'basketball', { minutes: 60, match: false }),
  sport('2026-11-17', 'volleyball', { minutes: 85, effort: 8, match: false }),
  sport('2026-11-16', 'running', { minutes: 27, distanceKm: 4.4, effort: 6 }),
  sport('2026-11-15', 'volleyball', { minutes: 90 }),
  gym('2026-12-07'),
];
const sessions = sportSessions(workouts, range);

describe('sport in a period', () => {
  it('takes the finished sport sessions of the period, oldest first', () => {
    expect(sessions.map((w) => w.sport)).toEqual(['running', 'volleyball', 'basketball', 'volleyball', 'running']);
    expect(sportSessions([{ ...workouts[0], finishedAt: undefined }], range)).toEqual([]);
  });

  it('adds up sessions, time, matches and distance, and averages the effort that was rated', () => {
    expect(allSports(sessions)).toMatchObject({ sessions: 5, minutes: 294, matches: 1, effort: 6.75 });
    expect(allSports(sessions).km).toBeCloseTo(10);
    expect(allSports([])).toMatchObject({ sessions: 0, minutes: 0, effort: null });
  });

  it('lists each sport, the most played first and equal ones in the usual order', () => {
    expect(sportTotals(sessions).map((s) => [s.name, s.sessions, s.minutes, s.effort])).toEqual([
      ['Volleyball', 2, 175, 7],
      ['Running', 2, 59, 6.5],
      ['Basketball', 1, 60, null],
    ]);
  });

  it('keeps a sport this version does not know under its own name', () => {
    const padel = sport('2026-12-01', 'volleyball', { name: 'Padel', sport: 'padel' as never });
    expect(sportTotals([padel])[0]).toMatchObject({ sport: 'padel', name: 'Padel', sessions: 1 });
  });

  it('splits them by week, empty weeks too', () => {
    const weeks = sportWeeks(sessions, ['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07']);
    expect(weeks.map((w) => [w.counts, w.minutes, w.effort])).toEqual([
      [{ running: 1, volleyball: 1, basketball: 1 }, 172, 7],
      [{}, 0, null],
      [{}, 0, null],
      [{ volleyball: 1, running: 1 }, 122, 6.5],
    ]);
  });
});

describe('runs', () => {
  it('shows the same pace as History', () => {
    const list = runs(sessions);
    expect(list.map((r) => [r.day, r.km, paceClock(r.paceSec)])).toEqual([['2026-11-16', 4.4, '6:08'], ['2026-12-13', 5.6, '5:43']]);
    for (const [r, w] of [[list[0], sessions[0]], [list[1], sessions[4]]] as const) {
      expect(`${paceClock(r.paceSec)} /km`).toBe(paceText(w.distanceKm, w.minutes));
    }
  });

  it('leaves out runs without a distance or a time', () => {
    expect(runs([sport('2026-12-01', 'running'), sport('2026-12-02', 'running', { distanceKm: 5, minutes: 0 })])).toEqual([]);
  });

  it('says how the pace changed', () => {
    const run = (paceSec: number) => ({ id: 'r', day: '2026-12-01', km: 5, paceSec });
    expect(paceChange(run(381), run(338))).toBe('43 s faster');
    expect(paceChange(run(338), run(350))).toBe('12 s slower');
    expect(paceChange(run(338), run(338))).toBe('the same');
    expect(paceClock(300)).toBe('5:00');
  });
});
