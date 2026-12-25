// The muscles that end the week short of the plan, and what to add for them at the end of a workout.
// Hard sets are counted as in Progress, Muscles (docs/polish-plan.md, phases 9 and 10).
import { MOVEMENTS } from '@/data/movements';
import { DAY_LONG } from '@/data/schedule';
import { addDaysISO, mondayOfISO, parseISODate, weekdayIndex } from '@/lib/dates';
import { defaultGoal, defaultRest, exerciseLabel } from '@/lib/exerciseCatalog';
import { formatKg, formatShortDate, plural, unbroken } from '@/lib/format';
import { daySessions, planPosition, prescribeItem, recordKind } from '@/lib/plans';
import { planWeekView } from '@/lib/planView';
import { repsText } from '@/lib/program';
import { isWorkingSet, muscleSets, workoutMuscleSets } from '@/lib/stats';
import { bestSetText } from '@/lib/statsLifts';
import { BELOW_PLAN, TRAINED_MUSCLES, type TrainedMuscle } from '@/lib/statsMuscles';
import { inRange, sessionDay } from '@/lib/statsPeriod';
import { planInUse } from '@/lib/statsWeeks';
import { withEquipment, type Suggestion, type TrainingHistory } from '@/lib/suggest';
import type { ExerciseDef, GymWorkout, MuscleGroup, Plan, PlanState, SetTarget, Workout, WorkoutExercise } from '@/lib/types';
import { isStopped, PAIN_CAREFUL } from '@/lib/workoutFlow';

interface Choice {
  ex: ExerciseDef;
  target: SetTarget;
  restSec: number;
  /** "Left out of Upper A on Monday". */
  reason: string;
}

/** An exercise to add to the workout for a muscle, with its goal and why. */
export interface Addition extends Choice {
  muscle: TrainedMuscle;
  /** Hard sets this week, what is still planned included. */
  have: number;
  /** What the plan asks for this week. */
  planned: number;
  /** "Last time 22.5 kg × 15", or "New to you". */
  note: string;
}

export interface WeekGaps {
  /** Three at most, the shortest muscle first. */
  additions: Addition[];
  /** How many muscles are short: those of the additions, and any that stay short with them. */
  short: number;
  /** Gym sessions of the plan that are still to come this week. */
  gymDaysLeft: number;
}

/** One set more or less is no reason to stay longer. */
const MIN_SHORT = 2;
const MAX_ADDITIONS = 3;
const MAX_SETS = 3;
/** Seconds a set takes, next to its rest. */
const SET_SEC = 45;
const LEGS: readonly TrainedMuscle[] = ['quads', 'hamstrings', 'glutes', 'adductors', 'calves'];

type Sets = Partial<Record<MuscleGroup, number>>;
type PlanItem = GymWorkout['items'][number];

function add(to: Sets, sets: Sets) {
  for (const [m, n] of Object.entries(sets) as [MuscleGroup, number][]) to[m] = (to[m] ?? 0) + n;
}

/** The workout in progress as it will be once its open sets are done. */
function asFinished(active: Workout): Workout {
  const exercises = active.exercises.map((e): WorkoutExercise => ({
    ...e,
    sets: e.sets.map((s) => (s.type === 'normal' && !isWorkingSet(s) ? { ...s, done: true, reps: 1 } : s)),
  }));
  return { ...active, exercises, finishedAt: active.startedAt };
}

/** The sets logged for an item of the plan, also when another exercise took its place or the plan was edited since. */
function setsDone(workout: Workout, item: PlanItem): number {
  return workout.exercises
    .filter((e) => e.itemKey === item.key || e.exerciseId === item.exerciseId)
    .reduce((n, e) => n + e.sets.filter(isWorkingSet).length, 0);
}

/**
 * What to offer at the end of the workout in progress. Only for muscles that would end the week under
 * 85% of the plan and at least two hard sets short, with the sessions still planned counted in. Never in
 * a lighter week or in game mode, no leg work when a planned sport comes today or tomorrow, and nothing
 * for the muscles of an exercise that was stopped for pain this week. The exercises: what was left out this
 * week first, then others of the plan, then ones with history, then the Library. One that hurt (3 or more)
 * last time isn't offered.
 */
export function weekGaps(input: {
  active: Workout;
  workouts: readonly Workout[];
  plan?: Plan;
  state?: PlanState;
  find: (id: string) => ExerciseDef | undefined;
  ctx: TrainingHistory;
}): WeekGaps {
  const { active, workouts, plan, state, find, ctx } = input;
  const none: WeekGaps = { additions: [], short: 0, gymDaysLeft: 0 };
  if (!plan || active.gameMode) return none;

  const today = sessionDay(active);
  const monday = mondayOfISO(today);
  const week = { from: monday, to: addDaysISO(monday, 6) };
  const finished = workouts.filter((w) => w.finishedAt && w.id !== active.id);
  const now = asFinished(active);
  const ofWeek = [...finished.filter((w) => inRange(sessionDay(w), week)), now].sort((a, b) => a.startedAt - b.startedAt);
  if (!planInUse(plan, state, monday, ofWeek)) return none;
  const phase = ofWeek.find((w) => w.planId === plan.id && w.phase)?.phase
    ?? (state && typeof state.start === 'string' ? planPosition(plan, state, today).phase : 'build');
  if (phase === 'deload') return none;

  // A plan taken up in the middle of a week asks nothing of the days before its first session.
  const ownDays = ofWeek.filter((w) => w.planId === plan.id).map(sessionDay);
  const from = finished.some((w) => w.planId === plan.id && sessionDay(w) < monday) ? monday : (ownDays[0] ?? today);

  const planned: Sets = {};
  const have = muscleSets(ofWeek.filter((w) => recordKind(w) === 'gym'), find);
  const leftOut: { workout: GymWorkout; item: PlanItem; done: number; sets: number; reason: string }[] = [];
  const required: GymWorkout[] = [];
  const tomorrow = addDaysISO(today, 1);
  // Tomorrow can be the next Monday.
  let sportSoon = tomorrow > week.to && daySessions(plan, 0).some((s) => s.kind === 'sport' && !s.optional);
  let gymDaysLeft = 0;

  const noteLeftOut = (workout: GymWorkout, record: Workout | null, weekday: number) => {
    for (const item of workout.items) {
      const def = find(item.exerciseId);
      if (!def) continue;
      const sets = prescribeItem(item, def, workout, { phase }).sets;
      const done = record ? setsDone(record, item) : 0;
      if (done >= sets) continue;
      const day = record === now ? 'today' : `on ${DAY_LONG[weekday]}`;
      const reason = !record
        ? `${workout.name} was left out ${day}`
        : done > 0 ? `${done} of ${plural(sets, 'set')} done ${day}` : `Left out of ${workout.name} ${day}`;
      leftOut.push({ workout, item, done, sets, reason });
    }
  };

  const records = [...ofWeek];
  for (const day of planWeekView(plan, state, ofWeek, today).days) {
    for (const s of day.sessions) {
      if (s.optional) continue;
      if (s.kind === 'sport') {
        if (!s.done && (day.date === today || day.date === tomorrow)) sportSoon = true;
        continue;
      }
      const workout = plan.workouts.find((w) => w.id === s.id);
      if (!workout || (!s.done && day.date < from)) continue;
      const sets = workoutMuscleSets(workout, phase, find);
      add(planned, sets);
      if (!required.includes(workout)) required.push(workout);
      if (s.done) {
        const at = records.findIndex((w) => w.planId === plan.id && w.sessionId === workout.id && recordKind(w) === 'gym');
        const [record] = at >= 0 ? records.splice(at, 1) : [];
        // Game mode does fewer sets on purpose.
        if (record && !record.gameMode) noteLeftOut(workout, record, weekdayIndex(parseISODate(sessionDay(record))));
      } else if (day.date >= today) {
        add(have, sets);
        gymDaysLeft++;
      } else {
        noteLeftOut(workout, null, day.weekday);
      }
    }
  }

  const used = new Set(active.exercises.map((e) => e.exerciseId));
  const allowed = (ex: ExerciseDef | undefined, muscle: TrainedMuscle): ex is ExerciseDef =>
    !!ex && !ex.archived && ex.kind === 'standard' && ex.primary === muscle && !used.has(ex.id)
    && (ctx.last.get(ex.id)?.pain ?? 0) < PAIN_CAREFUL;
  const isHard = (ex: ExerciseDef) => Object.values(MOVEMENTS[ex.id]?.load ?? {}).includes(3);

  const fromPlan = (ex: ExerciseDef, workout: GymWorkout, item: PlanItem, reason: string): Choice => {
    const { sets, repsMin, repsMax, repsLabel, rir } = prescribeItem(item, ex, workout, { phase });
    return {
      ex,
      target: { sets, repsMin, repsMax, ...(repsLabel ? { repsLabel } : {}), rir },
      // The short rest between the two halves of a superset is no rest on its own.
      restSec: item.group ? defaultRest(ex) : item.restSec,
      reason,
    };
  };
  const onItsOwn = (ex: ExerciseDef, reason: string): Choice => {
    const { restSec, ...goal } = defaultGoal(ex);
    return { ex, target: { sets: MAX_SETS, ...goal }, restSec, reason };
  };

  const pickFor = (muscle: TrainedMuscle): Choice | null => {
    for (const { workout, item, reason } of [...leftOut].sort((a, b) => b.sets - b.done - (a.sets - a.done))) {
      const ex = find(item.exerciseId);
      if (allowed(ex, muscle)) return fromPlan(ex, workout, item, reason);
    }
    for (const workout of [...required, ...plan.workouts.filter((w) => !required.includes(w))]) {
      for (const item of workout.items) {
        const ex = find(item.exerciseId);
        if (allowed(ex, muscle)) return fromPlan(ex, workout, item, `From your ${workout.name}`);
      }
    }
    const known = [...ctx.last].filter(([id]) => {
      const ex = find(id);
      return allowed(ex, muscle) && !isHard(ex);
    }).sort((a, b) => b[1].day.localeCompare(a[1].day))[0];
    if (known) {
      return onItsOwn(find(known[0])!, `Not in your plan, last done ${formatShortDate(parseISODate(known[1].day).getTime())}`);
    }
    const load = (ex: ExerciseDef) => Object.values(MOVEMENTS[ex.id]?.load ?? {}).reduce((a: number, b) => a + b, 0);
    // Otherwise in the order of the Library, which starts with the most common ones.
    const [fresh] = ctx.catalog.filter((ex) => allowed(ex, muscle) && !isHard(ex)).sort((a, b) =>
      Number(b.isolation) - Number(a.isolation)
      || Number(ctx.equipment.has(b.equipment)) - Number(ctx.equipment.has(a.equipment))
      || load(a) - load(b));
    return fresh ? onItsOwn(fresh, `Trains the ${muscle}, ${withEquipment(fresh)}`) : null;
  };

  const sore = new Set(ofWeek.flatMap((w) => w.exercises).filter(isStopped).flatMap((e) => {
    const ex = find(e.exerciseId);
    return ex ? [ex.primary, ...(ex.secondary ?? [])] : [];
  }));
  const wanted = TRAINED_MUSCLES.filter((m) => planned[m] && !sore.has(m) && !(sportSoon && LEGS.includes(m)));

  const additions: Addition[] = [];
  // What the additions so far would bring, so that one row doesn't leave its helpers on the list.
  const after: Sets = { ...have };
  const open = new Set<TrainedMuscle>(wanted);
  const isShort = (m: TrainedMuscle) =>
    planned[m]! - (after[m] ?? 0) >= MIN_SHORT && (after[m] ?? 0) < BELOW_PLAN * planned[m]!;
  while (additions.length < MAX_ADDITIONS) {
    const [muscle] = [...open].filter(isShort)
      .sort((a, b) => (after[a] ?? 0) / planned[a]! - (after[b] ?? 0) / planned[b]!);
    if (!muscle) break;
    // Once per muscle: an evening of catching up is not the idea.
    open.delete(muscle);
    const pick = pickFor(muscle);
    if (!pick) continue;
    const sets = Math.min(MAX_SETS, pick.target.sets, Math.ceil(planned[muscle]! - (after[muscle] ?? 0)));
    const last = ctx.last.get(pick.ex.id);
    additions.push({
      ...pick,
      muscle,
      have: have[muscle] ?? 0,
      planned: planned[muscle]!,
      target: { ...pick.target, sets },
      note: last ? `Last time ${bestSetText(pick.ex, last.best)}` : 'New to you',
    });
    used.add(pick.ex.id);
    add(after, { [pick.ex.primary]: sets });
    for (const m of pick.ex.secondary ?? []) add(after, { [m]: sets / 2 });
  }
  const covered = new Set<TrainedMuscle>(additions.map((a) => a.muscle));
  const short = additions.length + wanted.filter((m) => !covered.has(m) && isShort(m)).length;
  return { additions, short, gymDaysLeft };
}

const NUMBER = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const SINGULAR: readonly TrainedMuscle[] = ['chest', 'back', 'core'];

/** "Two muscles are below plan this week", "Triceps are below plan this week". */
export function gapsTitle({ additions, short }: Pick<WeekGaps, 'additions' | 'short'>): string {
  if (short > 1 || additions.length !== 1) return `${NUMBER[short] ?? short} muscles are below plan this week`;
  const { muscle } = additions[0];
  return `${exerciseLabel(muscle)} ${SINGULAR.includes(muscle) ? 'is' : 'are'} below plan this week`;
}

/** How long the additions take, in minutes, rests included. */
export function additionMinutes(additions: readonly Pick<Addition, 'target' | 'restSec'>[]): number {
  const seconds = additions.reduce((sum, a) => sum + a.target.sets * (SET_SEC + a.restSec), 0);
  return Math.max(1, Math.round(seconds / 60));
}

/** What stands under the title: whether the week can still make up for it, and how long this takes. */
export function gapsText({ additions, gymDaysLeft }: WeekGaps): string {
  const sets = additions.reduce((sum, a) => sum + a.target.sets, 0);
  const when = gymDaysLeft === 0 ? 'No gym day is left to catch up.' : 'The workouts still to come don’t make up for it.';
  const many = sets === 1 ? 'This set takes' : `These ${(NUMBER[sets] ?? String(sets)).toLowerCase()} sets take`;
  return `${when} ${many} about ${plural(additionMinutes(additions), 'minute')}. Leaving ${sets === 1 ? 'it' : 'them'} out is fine too.`;
}

/** "7 of 9 hard sets". */
export const gapText = (a: Pick<Addition, 'have' | 'planned'>): string => `${formatKg(a.have)} of ${formatKg(a.planned)} hard sets`;

/** "2 × 10–15 · last time 22.5 kg × 15", broken over two lines only at the dot. */
export function goalText(a: Addition): string {
  return `${unbroken(`${a.target.sets} × ${repsText(a.target, a.ex.perSide)}`)} · ${unbroken(a.note.charAt(0).toLowerCase() + a.note.slice(1))}`;
}

/** The same exercises for the picker's Recommended section. */
export function additionSuggestion(a: Addition): Suggestion {
  return { ex: a.ex, reason: `${exerciseLabel(a.muscle)}: ${gapText(a)} this week`, note: a.note };
}
