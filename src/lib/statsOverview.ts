// The totals of a period, what they are compared with, and the lift the Overview shows.
import { listWithAnd } from '@/lib/format';
import { recordKind } from '@/lib/plans';
import { dayText, inRange, sessionDay, type DayRange } from '@/lib/statsPeriod';
import { hardSetCount, isWorkingSet, workoutDurationMs, workoutVolume } from '@/lib/stats';
import { recordCount, type LiftHistory, type LiftTrend } from '@/lib/statsLifts';
import type { MuscleStat } from '@/lib/statsMuscles';
import type { TrainingWeek } from '@/lib/statsWeeks';
import type { Plan, Workout } from '@/lib/types';

/** A gym workout longer than this was left open: nobody pressed Finish. */
const LEFT_OPEN_MIN = 4 * 60;
/** A longer rest than this wasn't one: you were called away. */
const MAX_REST_SEC = 10 * 60;

/**
 * Minutes trained. A gym workout that was left open runs to its last logged set; without logged times
 * (from before data version 7) its length isn't known: null.
 */
export function trainingMinutes(w: Workout): number | null {
  if (recordKind(w) === 'sport') return w.minutes ?? 0;
  const minutes = workoutDurationMs(w) / 60_000;
  if (minutes <= LEFT_OPEN_MIN) return minutes;
  const last = Math.max(...w.exercises.flatMap((e) => e.sets.map((s) => s.doneAt ?? 0)), 0);
  const toLast = (last - w.startedAt) / 60_000;
  return toLast > 0 && toLast <= LEFT_OPEN_MIN ? toLast : null;
}

export interface PeriodTotals {
  sessions: number;
  sets: number;
  volume: number;
  records: number;
  /** Gym and sport. */
  minutes: number;
  /** The average gym workout; null without one. */
  gymMinutes: number | null;
  /** The average rest between sets, in seconds; null when none was timed. */
  restSec: number | null;
}

export function periodTotals(
  workouts: readonly Workout[],
  range: DayRange,
  lifts: readonly LiftHistory[],
): PeriodTotals {
  const done = workouts.filter((w) => w.finishedAt && inRange(sessionDay(w), range));
  const gym = done.filter((w) => recordKind(w) === 'gym');
  const lengths = gym.flatMap((w) => trainingMinutes(w) ?? []);
  const rests = gym.flatMap((w) =>
    w.exercises.flatMap((e) => e.sets.filter((s) => isWorkingSet(s) && s.restSec != null && s.restSec <= MAX_REST_SEC).map((s) => s.restSec!)),
  );
  const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
  return {
    sessions: done.length,
    sets: sum(gym.map(hardSetCount)),
    volume: sum(gym.map(workoutVolume)),
    records: recordCount(lifts, range),
    minutes: Math.round(sum(done.map((w) => trainingMinutes(w) ?? 0))),
    gymMinutes: lengths.length ? sum(lengths) / lengths.length : null,
    restSec: rests.length ? sum(rests) / rests.length : null,
  };
}

/** "+23%", "−8%", "same"; null when there was nothing before. */
export function changePct(now: number, before: number): string | null {
  if (before <= 0) return null;
  const pct = Math.round((now / before - 1) * 100);
  return pct === 0 ? 'same' : `${pct < 0 ? '−' : '+'}${Math.abs(pct)}%`;
}

/** Kilos on a small tile: "640 kg", "8.4 t", "75 t", "1.1k t". */
export function volumeShort(kg: number): string {
  if (kg < 999.5) return `${Math.round(kg)} kg`;
  if (kg < 9950) return `${(kg / 1000).toFixed(1)} t`;
  return kg < 999_500 ? `${Math.round(kg / 1000)} t` : `${(kg / 1_000_000).toFixed(1)}k t`;
}

/** "The week of 23 Nov was a lighter week."; empty when none was. */
export function lighterWeeksText(weeks: readonly TrainingWeek[], today: string): string {
  const now = weeks.find((w) => w.lighter && w.days.some((d) => d.date === today));
  const past = weeks.filter((w) => w.lighter && w !== now);
  const texts: string[] = [];
  if (past.length > 2) texts.push(`${past.length} of the weeks were lighter weeks.`);
  else if (past.length > 0) {
    const days = listWithAnd(past.map((w) => dayText(w.monday, today)));
    texts.push(past.length === 1 ? `The week of ${days} was a lighter week.` : `The weeks of ${days} were lighter weeks.`);
  }
  if (now) texts.push('This is a lighter week.');
  return texts.join(' ');
}

// Muscles go by the names the exercises use for them.
const LEGS: readonly string[] = ['quads', 'hamstrings', 'glutes', 'adductors', 'calves'];
const ONE: readonly string[] = ['chest', 'back', 'core'];

/** "Hamstrings, quads and core are below plan." or "Core is above plan."; empty for none. */
function flagText(names: readonly string[], where: string): string {
  if (names.length === 0) return '';
  const list = listWithAnd(names);
  return `${list.charAt(0).toUpperCase()}${list.slice(1)} ${names.length === 1 && ONE.includes(names[0]) ? 'is' : 'are'} ${where}.`;
}

/** The muscles that are off the plan, by name. `short` calls the legs legs when all of them are. */
export function offPlanText(stats: readonly MuscleStat[], flag: 'below' | 'above', short = false): string {
  const where = flag === 'below' ? 'below plan' : 'above plan';
  const names = stats.filter((m) => m.flag === flag).map((m): string => m.muscle);
  const legs = stats.filter((m) => LEGS.includes(m.muscle) && !!m.planPerWeek);
  if (short && legs.length > 1 && legs.every((m) => m.flag === flag)) {
    return flagText(['legs', ...names.filter((n) => !LEGS.includes(n))], where);
  }
  return flagText(names, where);
}

/**
 * The lift to show on the Overview: the first main exercise of the plan that can be compared in the
 * period, else the first of its exercises, else the lift trained most.
 */
export function keyLift(plan: Plan | undefined, trends: readonly LiftTrend[]): LiftTrend | null {
  const byId = new Map(trends.filter((t) => t.measure === 'max').map((t) => [t.id, t]));
  const items = (plan?.workouts ?? []).flatMap((w) => w.items);
  for (const item of [...items.filter((i) => i.main), ...items]) {
    const trend = byId.get(item.exerciseId);
    if (trend) return trend;
  }
  return [...byId.values()].sort((a, b) => b.sessions.length - a.sessions.length)[0] ?? null;
}
