// The totals of a period, what they are compared with, and the lift the Overview shows.
import { recordKind } from '@/lib/plans';
import { inRange, sessionDay, type DayRange } from '@/lib/statsPeriod';
import { hardSetCount, isWorkingSet, workoutDurationMs, workoutVolume } from '@/lib/stats';
import { recordCount, type LiftHistory, type LiftTrend } from '@/lib/statsLifts';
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

/** Kilos on a small tile: "640 kg", "8.4 t", "75 t". */
export function volumeShort(kg: number): string {
  if (kg < 1000) return `${Math.round(kg)} kg`;
  return kg < 9950 ? `${(kg / 1000).toFixed(1)} t` : `${Math.round(kg / 1000).toLocaleString('en-US')} t`;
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
