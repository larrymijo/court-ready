// What to swap an exercise for, and what is easier on a sore joint. Fixed rules, worked out on the
// phone from the Library, the plan and the history (docs/polish-plan.md, phase 10), and every
// suggestion says why it is there. The movements and joint loads are in src/data/movements.ts.
import { EXERCISES } from '@/data/exercises';
import { JOINTS, JOINT_NAME, MOVEMENTS, PATTERNS, type Joint } from '@/data/movements';
import { DAY_LONG } from '@/data/schedule';
import { isoFromTimestamp } from '@/lib/dates';
import { findExercise } from '@/lib/exerciseCatalog';
import { listWithAnd } from '@/lib/format';
import { planWeekView } from '@/lib/planView';
import { isWorkingSet } from '@/lib/stats';
import { bestSet, bestSetText, type SetValue } from '@/lib/statsLifts';
import type { Equipment, ExerciseDef, Plan, PlanState, Workout, WorkoutSet } from '@/lib/types';
import { PAIN_CAREFUL } from '@/lib/workoutFlow';

export interface LastSession {
  /** YYYY-MM-DD */
  day: string;
  best: SetValue;
  pain: number | null;
}

/** What the suggestions know about the owner's training. It changes only with a finished workout or an own exercise. */
export interface TrainingHistory {
  /** What to choose from: the Library and the owner's own exercises. */
  catalog: readonly ExerciseDef[];
  /** The latest session of every exercise, by id. Empty before the first workout. */
  last: ReadonlyMap<string, LastSession>;
  /** The equipment used so far. */
  equipment: ReadonlySet<Equipment>;
}

/** The history, and the workout a swap is for. */
export interface SuggestContext extends TrainingHistory {
  /** Already in the workout. */
  inWorkout: ReadonlySet<string>;
  /** Planned later this week: the weekday's name, by exercise id. */
  due: ReadonlyMap<string, string>;
}

export interface Suggestion {
  ex: ExerciseDef;
  /** How it is like the exercise it replaces: "Same kind of press, on a machine". */
  reason: string;
  /** The owner's history with it: "Last time 35 kg × 14 · due Saturday". Empty before the first workout. */
  note: string;
}

/** Suggestions that are easier on every joint named; none when the Library has nothing for them. */
export interface EasierGroup {
  joints: Joint[];
  suggestions: Suggestion[];
}

type Find = (id: string) => ExerciseDef | undefined;

/** The latest session of every exercise with a working set, from the finished workouts in any order. */
export function lastSessions(workouts: readonly Workout[], find: Find): Map<string, LastSession> {
  const latest = new Map<string, { workout: Workout; sets: WorkoutSet[]; pain: number | null }>();
  for (const w of workouts) {
    if (!w.finishedAt) continue;
    for (const e of w.exercises) {
      const sets = e.sets.filter(isWorkingSet);
      if (sets.length === 0) continue;
      const known = latest.get(e.exerciseId);
      if (known?.workout === w) {
        // Twice in one workout: added again, or swapped back to.
        known.sets.push(...sets);
        if (e.pain != null) known.pain = Math.max(known.pain ?? 0, e.pain);
      } else if (!known || w.startedAt > known.workout.startedAt) {
        latest.set(e.exerciseId, { workout: w, sets, pain: e.pain ?? null });
      }
    }
  }
  const out = new Map<string, LastSession>();
  for (const [id, { workout, sets, pain }] of latest) {
    const def = find(id);
    if (def) out.set(id, { day: isoFromTimestamp(workout.startedAt), best: bestSet(def, sets), pain });
  }
  return out;
}

export function trainingHistory(workouts: readonly Workout[], custom: readonly ExerciseDef[]): TrainingHistory {
  const find = (id: string) => findExercise(id, custom);
  const last = lastSessions(workouts, find);
  return {
    catalog: [...EXERCISES, ...custom.filter((ex) => !ex.archived)],
    last,
    equipment: new Set([...last.keys()].flatMap((id) => find(id)?.equipment ?? [])),
  };
}

/**
 * The exercises of the plan's gym sessions that are still to come this week, with their weekday. The
 * workout in progress counts as done, whichever day it was planned for. Optional sessions don't count.
 */
export function dueThisWeek(
  plan: Plan | undefined,
  state: PlanState | undefined,
  workouts: readonly Workout[],
  active: Workout | null,
  today: string,
): Map<string, string> {
  const out = new Map<string, string>();
  if (!plan) return out;
  const done = active ? [...workouts, { ...active, finishedAt: active.startedAt }] : workouts;
  for (const day of planWeekView(plan, state, done, today).days) {
    if (day.date <= today) continue;
    for (const s of day.sessions) {
      if (s.kind !== 'gym' || s.optional || s.done) continue;
      const workout = plan.workouts.find((w) => w.id === s.id);
      for (const item of workout?.items ?? []) {
        if (!out.has(item.exerciseId)) out.set(item.exerciseId, DAY_LONG[day.weekday]);
      }
    }
  }
  return out;
}

const WITH: Record<Equipment, string> = {
  dumbbell: 'with dumbbells',
  barbell: 'with a barbell',
  kettlebell: 'with a kettlebell',
  ab_wheel: 'with an ab wheel',
  cable: 'with cables',
  machine: 'on a machine',
  bodyweight: 'bodyweight only',
  band: 'with a band',
};

/** "with dumbbells", "on a machine", "bodyweight only". */
export const withEquipment = (ex: Pick<ExerciseDef, 'equipment'>): string => WITH[ex.equipment];

const trains = (ex: ExerciseDef, muscle: ExerciseDef['primary']) => ex.primary === muscle || !!ex.secondary?.includes(muscle);
const loadOn = (ex: ExerciseDef, joint: Joint): number => MOVEMENTS[ex.id]?.load[joint] ?? 0;
const isLegArea = (area: string) => area === 'thighs' || area === 'hips';

type Relation = 'movement' | 'muscle';

/** How `c` is like `ex`: the same movement, or another one for the same muscle. Null when it is neither. */
function relation(ex: ExerciseDef, c: ExerciseDef): Relation | null {
  // Care drills are no hard sets, so they only stand in for each other.
  if (ex.kind === 'care' || c.kind === 'care') return ex.kind === c.kind && ex.primary === c.primary ? 'muscle' : null;
  const a = MOVEMENTS[ex.id];
  const b = MOVEMENTS[c.id];
  if (a && b && a.pattern === b.pattern && (trains(c, ex.primary) || trains(ex, c.primary))) return 'movement';
  // The movement of the owner's own exercises isn't known, so there only the muscle counts.
  if (ex.primary === c.primary && (!a || !b || PATTERNS[a.pattern].area === PATTERNS[b.pattern].area)) return 'muscle';
  return null;
}

function reasonFor(ex: ExerciseDef, c: ExerciseDef): string {
  const equipment = withEquipment(c);
  if (c.kind === 'care' && ex.kind === 'care') return `Also shoulder care, ${equipment}`;
  const a = MOVEMENTS[ex.id];
  const b = MOVEMENTS[c.id];
  if (a && b && a.pattern === b.pattern) return `Same kind of ${PATTERNS[b.pattern].noun}, ${equipment}`;
  const muscle = trains(c, ex.primary) ? ex.primary : c.primary;
  return muscle === 'mobility' ? `Also for mobility, ${equipment}` : `Also trains the ${muscle}, ${equipment}`;
}

function noteFor(c: ExerciseDef, ctx: SuggestContext): string {
  const last = ctx.last.get(c.id);
  const due = ctx.due.get(c.id);
  const parts = [
    last ? `Last time ${bestSetText(c, last.best)}` : ctx.last.size > 0 ? 'New to you' : '',
    due ? `due ${due}` : '',
  ].filter(Boolean);
  const text = parts.join(' · ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * How good a match is. The fixed list of the exercise comes first, then the same movement, the same
 * muscle, what the owner has done before and the equipment they use. What is due later this week and
 * what is harder on a joint go down.
 */
function score(ex: ExerciseDef, c: ExerciseDef, ctx: SuggestContext): number {
  const listed = ex.swaps.indexOf(c.id);
  let n = listed >= 0 ? 60 - Math.min(listed, 5) * 10 : 0;
  if (relation(ex, c) === 'movement') n += 40;
  if (c.primary === ex.primary) n += 20;
  if (c.isolation === ex.isolation) n += 10;
  n += (c.secondary ?? []).filter((m) => ex.secondary?.includes(m)).length * 5;
  if (ctx.last.has(c.id)) n += 20;
  if (ctx.equipment.has(c.equipment)) n += 5;
  if (ctx.due.has(c.id)) n -= 30;
  for (const joint of JOINTS) n -= Math.max(0, loadOn(c, joint) - loadOn(ex, joint)) * 15;
  return n;
}

function candidates(ex: ExerciseDef, ctx: SuggestContext, fits: (c: ExerciseDef) => boolean): ExerciseDef[] {
  return ctx.catalog.filter((c) =>
    c.id !== ex.id && !c.archived && (c.kind === 'standard' || c.kind === 'care') && !ctx.inWorkout.has(c.id)
    // A lift that is hard on a joint never stands in for one that isn't.
    && !JOINTS.some((joint) => loadOn(c, joint) === 3 && loadOn(ex, joint) < 3)
    && fits(c));
}

function sorted(list: ExerciseDef[], points: (c: ExerciseDef) => number): ExerciseDef[] {
  const n = new Map(list.map((c) => [c.id, points(c)]));
  return [...list].sort((a, b) => n.get(b.id)! - n.get(a.id)! || a.name.localeCompare(b.name));
}

const toSuggestion = (ex: ExerciseDef, ctx: SuggestContext) => (c: ExerciseDef): Suggestion => ({
  ex: c,
  reason: reasonFor(ex, c),
  note: noteFor(c, ctx),
});

/** How many swaps the workout shows. One of them uses other equipment where there is any. */
export const TOP_SWAPS = 3;

/** Exercises that can take the place of `ex`, the best match first. */
export function swapsFor(ex: ExerciseDef, ctx: SuggestContext): Suggestion[] {
  const list = sorted(
    candidates(ex, ctx, (c) => ex.swaps.includes(c.id) || relation(ex, c) !== null),
    (c) => score(ex, c, ctx),
  );
  // The usual reason to swap is that the equipment is taken.
  if (list.slice(0, TOP_SWAPS).every((c) => c.equipment === ex.equipment)) {
    const other = list.findIndex((c) => c.equipment !== ex.equipment);
    if (other >= TOP_SWAPS) list.splice(TOP_SWAPS - 1, 0, ...list.splice(other, 1));
  }
  return list.map(toSuggestion(ex, ctx));
}

/** The joints an exercise loads, the most loaded first. Three at most. Empty for the owner's own exercises. */
export function loadedJoints(ex: ExerciseDef): Joint[] {
  return JOINTS.filter((joint) => loadOn(ex, joint) > 0)
    .sort((a, b) => loadOn(ex, b) - loadOn(ex, a) || JOINTS.indexOf(a) - JOINTS.indexOf(b))
    .slice(0, 3);
}

/** Lifts that load `joint` less than `ex` does, and no other joint more than a little. */
function easierOn(ex: ExerciseDef, joint: Joint, ctx: SuggestContext): ExerciseDef[] {
  const a = MOVEMENTS[ex.id];
  const list = candidates(ex, ctx, (c) => {
    const b = MOVEMENTS[c.id];
    if (!a || !b || loadOn(c, joint) >= loadOn(ex, joint)) return false;
    if (JOINTS.some((j) => loadOn(c, j) > Math.max(loadOn(ex, j), 1))) return false;
    if (ex.swaps.includes(c.id) || relation(ex, c) !== null) return true;
    // Little spares the knee or the lower back and still trains the same leg muscle: its helper will do.
    return (joint === 'knee' || joint === 'lowerBack') && !!ex.secondary?.includes(c.primary)
      && isLegArea(PATTERNS[a.pattern].area) && isLegArea(PATTERNS[b.pattern].area);
  });
  return sorted(list, (c) => score(ex, c, ctx) - loadOn(c, joint) * 10);
}

/** How many easier options there are in all. */
const MAX_EASIER = 3;

/**
 * What is easier on the joints `ex` loads, the most loaded joint first. Joints with the same best option
 * share a group. A group without suggestions says that nothing is easier there. No groups at all for an
 * exercise that loads none of the four joints, and for the owner's own ones: the app can't tell.
 */
export function easierSwaps(ex: ExerciseDef, ctx: SuggestContext): EasierGroup[] {
  const groups: { joints: Joint[]; list: ExerciseDef[] }[] = [];
  for (const joint of loadedJoints(ex)) {
    const list = easierOn(ex, joint, ctx);
    const same = groups.find((g) => g.list[0]?.id === list[0]?.id);
    if (same) {
      same.joints.push(joint);
      same.list = same.list.filter((c) => list.includes(c));
    } else groups.push({ joints: [joint], list });
  }
  const best = new Set(groups.map((g) => g.list[0]?.id));
  let room = MAX_EASIER - groups.filter((g) => g.list.length > 0).length;
  return groups.map(({ joints, list }) => {
    const more = list.filter((c) => !best.has(c.id)).slice(0, room);
    room -= more.length;
    return { joints, suggestions: [...list.slice(0, 1), ...more].map(toSuggestion(ex, ctx)) };
  });
}

/** "shoulder and elbow". */
export const jointNames = (joints: readonly Joint[], word: 'and' | 'or' = 'and'): string =>
  listWithAnd(joints.map((j) => JOINT_NAME[j]), word);

/** For a list without headings: the best matches, and after pain the easier ones before them, each naming its joint. */
export function swapList(ex: ExerciseDef, ctx: SuggestContext, pain: number | null): Suggestion[] {
  const all = swapsFor(ex, ctx);
  if ((pain ?? 0) < PAIN_CAREFUL) return all;
  const easier = easierSwaps(ex, ctx).flatMap(({ joints, suggestions }) =>
    suggestions.map((s) => ({ ...s, reason: `Easier on the ${jointNames(joints)}, ${withEquipment(s.ex).replace(' only', '')}` })));
  const shown = new Set(easier.map((s) => s.ex.id));
  return [...easier, ...all.filter((s) => !shown.has(s.ex.id))];
}
