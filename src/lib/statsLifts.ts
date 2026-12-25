// How every lift develops: one point per session, records, and who got stronger in a period.
import { isoFromTimestamp } from '@/lib/dates';
import { formatChange, formatClock, formatDate, formatDateLong, formatKg, formatSet, plural } from '@/lib/format';
import { isNonHardKind } from '@/lib/plans';
import { inRange, isLongAgo, sessionDay, type DayRange } from '@/lib/statsPeriod';
import { e1rm, isWorkingSet, setVolume } from '@/lib/stats';
import type { ExerciseDef, Workout, WorkoutSet } from '@/lib/types';

/**
 * How a lift is compared. 'max': the estimated 1-rep max, in kg. 'best': its best set, for everything
 * without one: body-weight moves, moves counted in reps, and carries.
 */
export type LiftMeasure = 'max' | 'best';

/** Weight and reps of one set, without weight as 0. */
export interface SetValue {
  weight: number;
  reps: number;
}

export interface LiftSession {
  workoutId: string;
  /** The workout's name. */
  workout: string;
  /** When the workout started (ms since 1970), and that day. */
  date: number;
  day: string;
  sets: WorkoutSet[];
  /** The value sessions are compared by. For 'max' it is kg; for 'best' only its order means something. */
  score: number;
  /** The set behind the score. */
  best: SetValue;
  topWeight: number;
  topReps: number;
  volume: number;
  /** The highest pain rating, or null. */
  pain: number | null;
  /** A lighter week or game mode: easy on purpose, so it is left out when sessions are compared. */
  light: boolean;
  /** Better than every session before it. The first session is none: there was nothing to beat. */
  record: boolean;
}

export interface LiftHistory {
  id: string;
  def: ExerciseDef;
  measure: LiftMeasure;
  /** Oldest first. */
  sessions: LiftSession[];
}

/**
 * Stands in for the body in moves like pull-ups, where a belt weight says little on its own. It is
 * only used to compare sets with each other and never shown, so an average weight does.
 */
const BODY_KG = 75;

function measureOf(def: ExerciseDef, sets: readonly WorkoutSet[]): LiftMeasure {
  if (def.tracking !== 'weight_reps' || def.equipment === 'bodyweight' || def.estimate1RM === false) return 'best';
  return sets.some((s) => (s.weight ?? 0) > 0) ? 'max' : 'best';
}

/** A set as a number to compare it with other sets of the same lift. */
function setScore(def: ExerciseDef, measure: LiftMeasure, { weight, reps }: SetValue): number {
  if (measure === 'max') return e1rm(weight, reps);
  if (def.tracking === 'reps' || (def.equipment !== 'bodyweight' && def.estimate1RM !== false)) return reps;
  // A carry: the heavier one counts, then the longer one.
  if (def.equipment !== 'bodyweight') return weight + Math.min(reps, 99) / 1000;
  return (BODY_KG + weight) * (1 + reps / 30);
}

function bestOf(def: ExerciseDef, measure: LiftMeasure, sets: readonly WorkoutSet[]): { score: number; best: SetValue } {
  let score = -1;
  let best: SetValue = { weight: 0, reps: 0 };
  for (const set of sets) {
    const value = { weight: set.weight ?? 0, reps: set.reps ?? 0 };
    const n = setScore(def, measure, value);
    if (n > score) {
      score = n;
      best = value;
    }
  }
  return { score, best };
}

/** The best of the working sets of one session. */
export function bestSet(def: ExerciseDef, sets: readonly WorkoutSet[]): SetValue {
  return bestOf(def, measureOf(def, sets), sets).best;
}

type RawSession = Omit<LiftSession, 'score' | 'best' | 'record'>;

function toHistory(def: ExerciseDef, raw: readonly RawSession[]): LiftHistory {
  const measure = measureOf(def, raw.flatMap((s) => s.sets));
  let record = 0;
  const sessions = raw.map((s, i): LiftSession => {
    const { score, best } = bestOf(def, measure, s.sets);
    const isRecord = i > 0 && score > record + 1e-9;
    record = Math.max(record, score);
    return { ...s, score, best, record: isRecord };
  });
  return { id: def.id, def, measure, sessions };
}

/**
 * Every lift with its sessions, from the finished workouts in any order. Care drills, warm-up drills
 * and stretches are left out, and so is an exercise the app doesn't know any more.
 */
export function liftHistories(workouts: readonly Workout[], find: (id: string) => ExerciseDef | undefined): LiftHistory[] {
  const raw = new Map<string, { def: ExerciseDef; sessions: RawSession[] }>();
  for (const w of workouts.filter((x) => x.finishedAt).sort((a, b) => a.startedAt - b.startedAt)) {
    const byId = new Map<string, { sets: WorkoutSet[]; pain: number | null }>();
    for (const e of w.exercises) {
      const sets = e.sets.filter(isWorkingSet);
      if (sets.length === 0) continue;
      const entry = byId.get(e.exerciseId);
      if (entry) {
        entry.sets.push(...sets);
        if (e.pain != null) entry.pain = Math.max(entry.pain ?? 0, e.pain);
      } else byId.set(e.exerciseId, { sets, pain: e.pain ?? null });
    }
    for (const [id, { sets, pain }] of byId) {
      const known = raw.get(id);
      const def = known?.def ?? find(id);
      if (!def || isNonHardKind(def.kind)) continue;
      const session: RawSession = {
        workoutId: w.id,
        workout: w.name,
        date: w.startedAt,
        day: sessionDay(w),
        sets,
        topWeight: Math.max(...sets.map((s) => s.weight ?? 0)),
        topReps: Math.max(...sets.map((s) => s.reps ?? 0)),
        volume: sets.reduce((sum, s) => sum + setVolume(s), 0),
        pain,
        light: w.phase === 'deload' || !!w.gameMode,
      };
      if (known) known.sessions.push(session);
      else raw.set(id, { def, sessions: [session] });
    }
  }
  return [...raw.values()].map(({ def, sessions }) => toHistory(def, sessions));
}

/** One exercise's history, also for an exercise the app only knows from old workouts. */
export function liftHistory(def: ExerciseDef, workouts: readonly Workout[]): LiftHistory {
  const known = { ...def, kind: 'standard' as const };
  const only = workouts.map((w) => ({ ...w, exercises: w.exercises.filter((e) => e.exerciseId === def.id) }));
  const found = liftHistories(only, (id) => (id === def.id ? known : undefined))[0];
  return { id: def.id, def, measure: found?.measure ?? 'best', sessions: found?.sessions ?? [] };
}

export interface LiftTrend extends Pick<LiftHistory, 'id' | 'def' | 'measure'> {
  /** Every session in the period, lighter ones too, oldest first. */
  sessions: LiftSession[];
  /** The two sessions that are compared: the first and the latest that weren't light. */
  first: LiftSession;
  last: LiftSession;
  /** From the first to the last. For 'max' in kg. */
  change: number;
  pct: number;
}

/** What became of a lift in a period; null with fewer than two sessions to compare. */
export function liftTrend(lift: LiftHistory, range: DayRange): LiftTrend | null {
  const sessions = lift.sessions.filter((s) => inRange(s.day, range));
  const comparable = sessions.filter((s) => !s.light);
  if (comparable.length < 2) return null;
  const first = comparable[0];
  const last = comparable[comparable.length - 1];
  const change = last.score - first.score;
  const pct = first.score > 0 ? (change / first.score) * 100 : 0;
  return { id: lift.id, def: lift.def, measure: lift.measure, sessions, first, last, change, pct };
}

/** Whole percents, half a percent rounded away from zero: what the screen shows is what counts. */
export const wholePct = (pct: number): number => Math.sign(pct) * Math.round(Math.abs(pct)) || 0;

/** "+16%", "0%", "−5%". */
export function pctText(pct: number): string {
  const n = wholePct(pct);
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}%`;
}

export interface LiftRanking {
  /** Lifts with an estimated max that went up, the biggest gain first. */
  up: LiftTrend[];
  /** The ones that didn't, the smallest loss first. */
  flat: LiftTrend[];
  /** Lifts without an estimated max: the ones that improved first. */
  best: LiftTrend[];
  /** Lifts trained in the period, but not often enough to compare. */
  tooFew: number;
}

export function rankLifts(lifts: readonly LiftHistory[], range: DayRange): LiftRanking {
  const out: LiftRanking = { up: [], flat: [], best: [], tooFew: 0 };
  for (const lift of lifts) {
    const trend = liftTrend(lift, range);
    if (!trend) {
      if (lift.sessions.some((s) => inRange(s.day, range))) out.tooFew++;
    } else if (trend.measure === 'best') out.best.push(trend);
    else if (wholePct(trend.pct) > 0) out.up.push(trend);
    else out.flat.push(trend);
  }
  const byGain = (a: LiftTrend, b: LiftTrend) => b.pct - a.pct || (a.def.name < b.def.name ? -1 : 1);
  out.up.sort(byGain);
  out.flat.sort(byGain);
  out.best.sort(byGain);
  return out;
}

/** A best set as the lists show it: "9 reps", "+2.5 kg × 6", "24 kg × 2". */
export function bestSetText(def: ExerciseDef, best: SetValue): string {
  return best.weight > 0 && def.tracking === 'weight_reps' ? formatSet(def, best.weight, best.reps) : plural(best.reps, 'rep');
}

/** What changed between two best sets: "+3 reps", "+2.5 kg", "same". The weight first. */
export function bestSetChange(first: SetValue, last: SetValue): string {
  if (last.weight !== first.weight) return formatChange(last.weight - first.weight);
  const reps = last.reps - first.reps;
  if (reps === 0) return 'same';
  return `${reps < 0 ? '−' : '+'}${plural(Math.abs(reps), 'rep')}`;
}

/** An estimated max with one decimal at most: "30.4 kg". */
export const maxText = (kg: number): string => `${formatKg(Math.round(kg * 10) / 10)} kg`;

/** "Mon 7 Dec", with the year once it is long ago. */
export const fullDay = (date: number, today: string): string =>
  isLongAgo(isoFromTimestamp(date), today) ? formatDateLong(date) : formatDate(date);

/** The line under a session's sets: its day, effort and rest, or where they are missing its workout. */
export function sessionLine(s: Pick<LiftSession, 'date' | 'sets' | 'workout'>, today: string): string {
  const rir = s.sets.flatMap((x) => x.rir ?? []);
  const rest = s.sets.flatMap((x) => x.restSec ?? []);
  const lo = Math.min(...rir);
  const hi = Math.max(...rir);
  const parts = [
    fullDay(s.date, today),
    rir.length ? `RIR ${lo === hi ? lo : `${lo}–${hi}`}` : '',
    rest.length ? `rest ${formatClock(rest.reduce((a, b) => a + b, 0) / rest.length)}` : '',
  ].filter(Boolean);
  return parts.length > 1 ? parts.join(' · ') : [...parts, s.workout].filter(Boolean).join(' · ');
}

/** How often, for a tile: "once a week", "twice a week", "1.5 a week". */
export function oftenText(times: number, weeks: number): string {
  const n = Math.round((times / Math.max(1, weeks)) * 10) / 10;
  if (n === 1) return 'once a week';
  return n === 2 ? 'twice a week' : `${n} a week`;
}

export interface RecordEntry {
  id: string;
  def: ExerciseDef;
  best: SetValue;
}

export interface RecordGroup {
  workoutId: string;
  /** The workout's name. */
  workout: string;
  date: number;
  records: RecordEntry[];
}

/** The records of a period, one group per workout, newest first. */
export function recordGroups(lifts: readonly LiftHistory[], range: DayRange): RecordGroup[] {
  const groups = new Map<string, RecordGroup>();
  for (const { id, def, sessions } of lifts) {
    for (const s of sessions) {
      if (!s.record || !inRange(s.day, range)) continue;
      const entry = { id, def, best: s.best };
      const group = groups.get(s.workoutId);
      if (group) group.records.push(entry);
      else groups.set(s.workoutId, { workoutId: s.workoutId, workout: s.workout, date: s.date, records: [entry] });
    }
  }
  return [...groups.values()].sort((a, b) => b.date - a.date);
}

export const recordCount = (lifts: readonly LiftHistory[], range: DayRange): number =>
  lifts.reduce((n, l) => n + l.sessions.filter((s) => s.record && inRange(s.day, range)).length, 0);
