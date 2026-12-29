import { daysBetween, isoFromTimestamp } from '@/lib/dates';
import { formatKg, plural } from '@/lib/format';
import { isWorkingSet } from '@/lib/stats';
import type { ExerciseDef, PhaseId, SetTarget, Workout } from '@/lib/types';

export interface PerformedSet {
  weight: number | null;
  reps: number | null;
  rir: number | null;
}

export interface LastPerformance {
  workoutId: string;
  date: number;
  sets: PerformedSet[];
}

/** Working sets from the most recent finished workout that included this exercise. */
export function lastPerformance(
  exerciseId: string,
  workouts: Workout[],
  excludeWorkoutId?: string,
): LastPerformance | null {
  const sorted = [...workouts].filter((w) => w.finishedAt).sort((a, b) => b.startedAt - a.startedAt);
  for (const w of sorted) {
    if (w.id === excludeWorkoutId) continue;
    const sets = w.exercises
      .filter((e) => e.exerciseId === exerciseId)
      .flatMap((e) => e.sets.filter(isWorkingSet))
      .map((s) => ({ weight: s.weight, reps: s.reps, rir: s.rir }));
    if (sets.length > 0) return { workoutId: w.id, date: w.startedAt, sets };
  }
  return null;
}

/** One earlier session of an exercise, with what is needed to judge it. */
export interface PastSession extends LastPerformance {
  pain: number | null;
  phase?: PhaseId;
  /** What that session asked for. Missing for an exercise that was added without a goal. */
  asked?: Pick<SetTarget, 'sets' | 'repsMin' | 'repsMax' | 'rir'>;
  /** When the exercise was last done at all, also in another rep range. */
  lastDone: number;
}

type RepRange = Pick<SetTarget, 'repsMin' | 'repsMax'>;
const sameRange = (a: RepRange | undefined, b: RepRange) => a?.repsMin === b.repsMin && a.repsMax === b.repsMax;

const DAY_MS = 86_400_000;
/** Sessions of a rep range this much older than the latest session of the exercise say little about now. */
const RANGE_STALE_DAYS = 42;

/**
 * The most recent finished sessions of an exercise, newest first. With a rep range only the sessions
 * that asked for the same one: 11 reps are good work at 10–15 and too few at 12–20, so an exercise that
 * two workouts train differently has a weight for each. Without such a session, or only old ones, all
 * sessions count.
 */
export function recentSessions(exerciseId: string, workouts: readonly Workout[], range?: RepRange, limit = 4): PastSession[] {
  const all: PastSession[] = [];
  const same: PastSession[] = [];
  const sorted = workouts.filter((w) => w.finishedAt).sort((a, b) => b.startedAt - a.startedAt);
  let lastDone = 0;
  for (const w of sorted) {
    const entries = w.exercises.filter((e) => e.exerciseId === exerciseId);
    const sets = entries
      .flatMap((e) => e.sets.filter(isWorkingSet))
      .map((s) => ({ weight: s.weight, reps: s.reps, rir: s.rir }));
    if (sets.length === 0) continue;
    lastDone ||= w.startedAt;
    const pains = entries.map((e) => e.pain).filter((p) => p != null);
    const asked = entries.find((e) => e.target)?.target;
    const session: PastSession = {
      workoutId: w.id,
      date: w.startedAt,
      sets,
      pain: pains.length ? Math.max(...pains) : null,
      phase: w.phase,
      ...(asked ? { asked } : {}),
      lastDone,
    };
    if (all.length < limit) all.push(session);
    if (range && sameRange(asked, range) && lastDone - w.startedAt <= RANGE_STALE_DAYS * DAY_MS) same.push(session);
    if (all.length >= limit && (!range || same.length >= limit || lastDone - w.startedAt > RANGE_STALE_DAYS * DAY_MS)) break;
  }
  return same.length ? same.slice(0, limit) : all;
}

/** What one set aims for. Null means the app can't know it yet. */
export interface SetGoal {
  weight: number | null;
  reps: number | null;
}

/**
 * start: never done. increase: more weight. decrease: less weight. return: lighter after a break.
 * harder: bodyweight reps at the top. hold: no more weight because of pain. repeat: the same weight.
 */
export type TargetKind = 'start' | 'increase' | 'decrease' | 'return' | 'harder' | 'hold' | 'repeat';

export interface ExerciseTargets {
  kind: TargetKind;
  /** The weight for the working sets, when it is known. */
  weight: number | null;
  /** One goal per planned set. */
  sets: SetGoal[];
  /** Why, in one line. */
  reason: string;
}

/**
 * Without the exercise for this long, it starts lighter. A lift that is trained once a week and missed
 * once is 14 days ago, and a day later still no break: two weeks away from it are 21.
 */
const BREAK_DAYS = 21;

export function roundToStep(value: number, step: number): number {
  if (step <= 0) return value;
  return Number((Math.round(value / step) * step).toFixed(2));
}

function stepUp(ex: ExerciseDef, weight: number): number {
  // A custom lift uses the weight step the owner entered, including fractional plates.
  return ex.id.startsWith('custom_')
    ? Number((weight + ex.increment).toFixed(2))
    : roundToStep(weight + ex.increment, ex.increment >= 1 ? 0.5 : 0.25);
}

/** One step down, or the same weight when there is no lighter one. */
function stepDown(ex: ExerciseDef, weight: number): number {
  const next = Number((weight - ex.increment).toFixed(2));
  return ex.increment > 0 && next > 0 ? next : weight;
}

/** About 10% lighter on the exercise's weight step. Small weights stay when one step is far more than 10%. */
function lighter(ex: ExerciseDef, weight: number): number {
  if (ex.increment <= 0) return weight;
  const rounded = roundToStep(weight * 0.9, ex.increment);
  if (rounded > 0 && rounded < weight) return rounded;
  const down = stepDown(ex, weight);
  return down >= weight * 0.75 ? down : weight;
}

/** The most reps in reserve an effort text allows: "1–2" gives 2, "1 · last set 0" gives 1, "Easy" null. */
export function maxRir(rir: string | undefined): number | null {
  const numbers = rir?.split('·')[0].match(/\d+/g);
  return numbers ? Math.max(...numbers.map(Number)) : null;
}

/** The reps in reserve to aim for, lowest and highest: "1–2", or 0 on the last set of "1 · last set 0". Null without a number. */
export function rirAim(rir: string | undefined, lastSet: boolean): [number, number] | null {
  const [all, last] = (rir ?? '').split('·');
  const numbers = ((lastSet && last?.match(/\d+/g)) || all.match(/\d+/g))?.map(Number);
  return numbers ? [Math.min(...numbers), Math.max(...numbers)] : null;
}

const topWeight = (s: LastPerformance) => Math.max(...s.sets.map((x) => x.weight ?? 0));

/**
 * The fewest reps that are still fine at a weight. "3 × 10" has no range to grow in: 9 and 8 at a new
 * weight are on the way to 10, not a reason to go back down.
 */
const fewest = ({ repsMin, repsMax }: RepRange) => (repsMin === repsMax ? Math.ceil(repsMin * 0.8) : repsMin);

/** A weight as the app writes it for this exercise: "22 kg", "+5 kg", "BW". */
export function loadText(ex: ExerciseDef, weight: number | null): string {
  const w = weight ?? 0;
  if (ex.equipment === 'bodyweight') return w > 0 ? `+${formatKg(w)} kg` : 'BW';
  return `${formatKg(w)} kg`;
}

/** Sets as one line: "22 kg × 10 · 10 · 9"; only reps for moves logged without weight. */
export function setsText(ex: ExerciseDef, sets: readonly SetGoal[]): string {
  const reps = (list: readonly SetGoal[]) => list.map((s) => s.reps ?? '–').join(' · ');
  if (ex.tracking === 'reps') return `${reps(sets)} reps`;
  // Sets at different weights are grouped: "24 kg × 8 · 22 kg × 9 · 8".
  const groups: SetGoal[][] = [];
  for (const s of sets) {
    const g = groups[groups.length - 1];
    if (g && (g[0].weight ?? 0) === (s.weight ?? 0)) g.push(s);
    else groups.push([s]);
  }
  return groups.map((g) => `${loadText(ex, g[0].weight)} × ${reps(g)}`).join(' · ');
}

/**
 * A goal for every set, from the last sessions (docs/polish-plan.md, phase 7).
 * `recent` comes from recentSessions, newest first.
 */
export function exerciseTargets(
  ex: ExerciseDef,
  target: SetTarget,
  recent: readonly PastSession[],
  opts: { now: number; phase?: PhaseId; progression?: 'progress' | 'maintain' },
): ExerciseTargets {
  const { repsMin, repsMax } = target;
  const weighted = ex.tracking === 'weight_reps';
  const goals = (weight: number | null, reps: (i: number) => number): SetGoal[] =>
    Array.from({ length: target.sets }, (_, i) => ({ weight, reps: reps(i) }));

  // A lighter week is easy on purpose, with half the sets: it says nothing about what comes next.
  const last = recent.find((s) => s.phase !== 'deload') ?? recent[0];
  if (!last || last.sets.length === 0) {
    return {
      kind: 'start',
      weight: null,
      sets: goals(null, () => repsMin),
      reason: weighted
        ? `First time: pick a weight you can lift for ${plural(repsMin, 'rep')} at RIR ${target.rir.split(' ')[0]}.`
        : 'First time: count your clean reps and log them.',
    };
  }

  // A set last time didn't have aims for what its last set did.
  const lastReps = (i: number) => last.sets[Math.min(i, last.sets.length - 1)].reps ?? 0;
  const top = weighted ? topWeight(last) : 0;
  const keep = top > 0 ? top : null;

  if (opts.phase === 'deload') {
    return {
      kind: 'repeat',
      weight: keep,
      sets: goals(keep, (i) => Math.min(lastReps(i), repsMax)),
      reason: weighted ? 'Lighter week: same weight as last time, stop at RIR 3–4.' : 'Lighter week: easy reps, stop at RIR 3–4.',
    };
  }
  if (opts.progression === 'maintain') {
    return { kind: 'repeat', weight: keep, sets: goals(keep, lastReps), reason: 'Match last time.' };
  }

  const pain = recent[0].pain ?? 0;
  if (pain >= 4) {
    const weight = keep === null ? null : stepDown(ex, keep);
    return {
      kind: weight !== keep ? 'decrease' : 'hold',
      weight,
      sets: goals(weight, () => repsMin),
      reason: `Pain ${pain}/10 last time: go lighter, use a shorter range, or swap.`,
    };
  }

  // Calendar days: at what time of the day it was done makes no difference.
  const days = daysBetween(isoFromTimestamp(last.lastDone), isoFromTimestamp(opts.now));
  if (weighted && keep !== null && days >= BREAK_DAYS) {
    const weight = lighter(ex, keep);
    return {
      kind: 'return',
      weight,
      sets: goals(weight, (i) => Math.max(repsMin, Math.min(lastReps(i), repsMax))),
      reason: weight < keep
        ? `${Math.floor(days / 7)} weeks since last time: start a little lighter.`
        : `${Math.floor(days / 7)} weeks since last time: same weight, take it easy.`,
    };
  }

  // One good set of three is no reason to go up.
  const complete = last.sets.length >= (last.asked?.sets ?? 1);
  if (!weighted) {
    if (!target.repsLabel && complete && last.sets.every((s) => (s.reps ?? 0) >= repsMax)) {
      return {
        kind: 'harder',
        weight: null,
        sets: goals(null, () => repsMax),
        reason: pain >= 3 ? 'Pain 3/10 last time: don’t make it harder yet.' : `${repsMax} on every set last time: make it harder.`,
      };
    }
    const cap = target.repsLabel ? Infinity : repsMax;
    return {
      kind: 'repeat',
      weight: null,
      sets: goals(null, (i) => Math.min(lastReps(i) + 1, cap)),
      reason: 'One more rep than last time.',
    };
  }

  const allTop = complete && last.sets.every((s) => (s.weight ?? 0) === top && (s.reps ?? 0) >= repsMax);
  // Clearly too easy: at least 3 reps left on every set, and with the effort that was asked for
  // every set would have reached the top of the range.
  const asked = maxRir(last.asked?.rir ?? target.rir);
  const tooEasy =
    complete &&
    asked !== null &&
    last.phase !== 'deload' &&
    last.sets.every(
      (s) => (s.weight ?? 0) === top && s.rir !== null && s.rir >= 3 && s.rir > asked && (s.reps ?? 0) + s.rir - asked >= repsMax,
    );
  if ((allTop || tooEasy) && ex.increment > 0) {
    if (pain >= 3) {
      return { kind: 'hold', weight: keep, sets: goals(keep, () => repsMax), reason: `Pain ${pain}/10 last time: don’t add weight yet.` };
    }
    const weight = stepUp(ex, top);
    const load = ex.equipment === 'bodyweight' ? `+${formatKg(weight)} kg on a belt` : `${formatKg(weight)} kg`;
    return {
      kind: 'increase',
      weight,
      sets: goals(weight, () => repsMin),
      reason: allTop
        ? `${repsMax}+ on every set last time: go up to ${load}.`
        : `Last time was easy, 3 or more left on every set: go up to ${load}.`,
    };
  }

  const hard = recent.filter((s) => s.phase !== 'deload').slice(0, 2);
  // By what that session asked for, which may have been another range.
  const under = (s: PastSession) => s.sets.filter((x) => (x.reps ?? 0) < fewest(s.asked ?? target)).length * 2 > s.sets.length;
  if (keep !== null && hard.length === 2 && hard.every(under) && topWeight(hard[1]) <= topWeight(hard[0])) {
    const weight = stepDown(ex, keep);
    if (weight < keep) {
      return {
        kind: 'decrease',
        weight,
        sets: goals(weight, () => repsMin),
        reason: `Under ${repsMin} reps two sessions running: go down to ${loadText(ex, weight)}.`,
      };
    }
  }

  return {
    kind: 'repeat',
    weight: keep,
    // A set that was lighter than the top set last time aims for the same reps at the top weight.
    sets: goals(keep, (i) => {
      const set = last.sets[Math.min(i, last.sets.length - 1)];
      return Math.min((set.reps ?? 0) + ((set.weight ?? 0) === top ? 1 : 0), repsMax);
    }),
    reason: 'One more rep on each set, up to the top of the range.',
  };
}

/** How one set's goal compares with the same set last time: "One more rep than last time". Empty when there is none. */
export function goalNote(goal: SetGoal | undefined, last: PerformedSet | undefined): string {
  if (!goal || !last || goal.reps == null || last.reps == null) return '';
  const dw = (goal.weight ?? 0) - (last.weight ?? 0);
  if (dw !== 0) return `${formatKg(Math.abs(dw))} kg ${dw > 0 ? 'more' : 'less'} than last time`;
  const dr = goal.reps - last.reps;
  if (dr === 0) return 'Same as last time';
  if (dr === 1) return 'One more rep than last time';
  return `${plural(Math.abs(dr), 'rep')} ${dr > 0 ? 'more' : 'fewer'} than last time`;
}
