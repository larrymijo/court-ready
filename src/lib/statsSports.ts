// Sport in a period: how often, how long, how hard, and the runs.
import { sportDef, SPORTS } from '@/data/sports';
import { recordKind } from '@/lib/plans';
import { inRange, sessionDay, type DayRange } from '@/lib/statsPeriod';
import { sportRecordName } from '@/lib/sportView';
import type { Workout } from '@/lib/types';

const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const mean = (values: readonly number[]): number | null =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;

/** The finished sport sessions of a period, oldest first. */
export function sportSessions(workouts: readonly Workout[], range: DayRange): Workout[] {
  return workouts
    .filter((w) => w.finishedAt && recordKind(w) === 'sport' && inRange(sessionDay(w), range))
    .sort((a, b) => a.startedAt - b.startedAt);
}

export interface SportTotal {
  /** The sport's id. */
  sport: string;
  name: string;
  sessions: number;
  minutes: number;
  /** Average of the sessions that were rated, or null. */
  effort: number | null;
  matches: number;
  km: number;
}

function total(sport: string, name: string, sessions: readonly Workout[]): SportTotal {
  return {
    sport,
    name,
    sessions: sessions.length,
    minutes: sessions.reduce((n, w) => n + (isNum(w.minutes) ? w.minutes : 0), 0),
    effort: mean(sessions.flatMap((w) => (isNum(w.effort) ? [w.effort] : []))),
    matches: sessions.filter((w) => w.match === true).length,
    km: sessions.reduce((n, w) => n + (isNum(w.distanceKm) ? w.distanceKm : 0), 0),
  };
}

/** All of them together. */
export const allSports = (sessions: readonly Workout[]): SportTotal => total('all', 'Sport', sessions);

/** Per sport, the most played first; at the same number in the order of the sports list. */
export function sportTotals(sessions: readonly Workout[]): SportTotal[] {
  const bySport = new Map<string, Workout[]>();
  for (const w of sessions) {
    const key = w.sport ?? 'other';
    const list = bySport.get(key);
    if (list) list.push(w);
    else bySport.set(key, [w]);
  }
  const place = (id: string) => {
    const i = SPORTS.findIndex((s) => s.id === id);
    return i < 0 ? SPORTS.length : i;
  };
  return [...bySport]
    .map(([sport, list]) => total(sport, sportDef(sport)?.name ?? sportRecordName(list[0]), list))
    .sort((a, b) => b.sessions - a.sessions || place(a.sport) - place(b.sport));
}

export interface SportWeek {
  monday: string;
  /** Sessions per sport id. */
  counts: Record<string, number>;
  minutes: number;
  effort: number | null;
}

/** The given weeks (their Mondays, oldest first) with what was played in each. */
export function sportWeeks(sessions: readonly Workout[], mondays: readonly string[]): SportWeek[] {
  let at = 0;
  return mondays.map((monday, i) => {
    const next = mondays[i + 1];
    const week: Workout[] = [];
    while (at < sessions.length && (!next || sessionDay(sessions[at]) < next)) week.push(sessions[at++]);
    const counts: Record<string, number> = {};
    for (const w of week) counts[w.sport ?? 'other'] = (counts[w.sport ?? 'other'] ?? 0) + 1;
    const { minutes, effort } = allSports(week);
    return { monday, counts, minutes, effort };
  });
}

export interface Run {
  id: string;
  day: string;
  km: number;
  /** Seconds per km, as the pace is shown everywhere. */
  paceSec: number;
}

/** The runs with a distance and a time, oldest first. */
export function runs(sessions: readonly Workout[]): Run[] {
  return sessions.flatMap((w) =>
    isNum(w.distanceKm) && w.distanceKm > 0 && isNum(w.minutes) && w.minutes > 0
      ? [{ id: w.id, day: sessionDay(w), km: w.distanceKm, paceSec: Math.round((w.minutes / w.distanceKm) * 60) }]
      : [],
  );
}

/** 338 → "5:38". */
export function paceClock(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

/** "43 s faster", "12 s slower", "the same". */
export function paceChange(first: Run, last: Run): string {
  const diff = first.paceSec - last.paceSec;
  return diff === 0 ? 'the same' : `${Math.abs(diff)} s ${diff > 0 ? 'faster' : 'slower'}`;
}
