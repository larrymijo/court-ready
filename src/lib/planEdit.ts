import { sportDef } from '@/data/sports';
import { defaultRest, isLoggableExercise } from '@/lib/exerciseCatalog';
import { uid } from '@/lib/id';
import { daySessions, findSportSession, findWorkout, resolveSession, sessionKey, sessionRefId, workoutHardSets } from '@/lib/plans';
import { plannedMuscleSets } from '@/lib/stats';
import type { ExerciseDef, GymWorkout, MuscleGroup, Plan, PlanDay, PlanTargets, RoutineItem, SessionRef, SportId, SportSession } from '@/lib/types';

type FindExercise = (id: string) => ExerciseDef | undefined;

const DAYS_PER_WEEK = 7;
export const PLAN_NAME_MAX_LENGTH = 40;
const LOWER_BODY = new Set<MuscleGroup>(['quads', 'hamstrings', 'glutes', 'adductors', 'calves']);

export const newPlanId = () => `plan_${uid()}`;
export const newWorkoutId = () => `gym_${uid()}`;
export const newSportSessionId = () => `sport_${uid()}`;

export function newPlan(id: string, name = 'My training week'): Plan {
  return {
    id, name, workouts: [], sports: [],
    week: Array.from({ length: DAYS_PER_WEEK }, () => ({ sessions: [] })),
    progression: 'progress',
  };
}

export function copyPlan(source: Plan, id: string, name?: string): Plan {
  const copy = JSON.parse(JSON.stringify(source)) as Plan;
  delete copy.example;
  const suffix = ' copy';
  const prefix = source.name.slice(0, PLAN_NAME_MAX_LENGTH - suffix.length).replace(/[\uD800-\uDBFF]$/, '').trimEnd();
  return { ...copy, id, name: name ?? prefix + suffix };
}

export function renamePlan(plan: Plan, name: string): Plan {
  return { ...plan, name: name.trim() };
}

function validIndex(index: number, length: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < length;
}

function dayAt(plan: Plan, day: number): PlanDay | undefined {
  return validIndex(day, DAYS_PER_WEEK) ? plan.week[day] : undefined;
}

function editDay(plan: Plan, day: number, edit: (current: PlanDay) => PlanDay): Plan {
  const current = dayAt(plan, day);
  if (!current) return plan;
  const updated = edit(current);
  if (updated === current) return plan;
  const week = [...plan.week];
  week[day] = updated;
  return { ...plan, week };
}

function moved<T>(items: T[], from: number, to: number): T[] {
  if (!validIndex(from, items.length) || !validIndex(to, items.length)) return items;
  const reordered = [...items];
  reordered.splice(from, 1);
  reordered.splice(to, 0, items[from]);
  return reordered;
}

export function addSessionToDay(plan: Plan, day: number, ref: SessionRef, optional?: boolean): Plan {
  if (!resolveSession(plan, ref)) return plan;
  return editDay(plan, day, (current) => {
    const id = sessionRefId(ref);
    if (current.sessions.some((entry) => entry.ref.kind === ref.kind && sessionRefId(entry.ref) === id)) return current;
    const entry = optional === undefined ? { ref: { ...ref } } : { ref: { ...ref }, optional };
    return { ...current, sessions: [...current.sessions, entry] };
  });
}

export function moveSession(plan: Plan, day: number, from: number, to: number): Plan {
  return editDay(plan, day, (current) => {
    const sessions = moved(current.sessions, from, to);
    return sessions === current.sessions ? current : { ...current, sessions };
  });
}

export function setSessionOptional(plan: Plan, day: number, index: number, optional: boolean): Plan {
  return editDay(plan, day, (current) => {
    if (!validIndex(index, current.sessions.length)) return current;
    const sessions = [...current.sessions];
    sessions[index] = { ...sessions[index], optional };
    return { ...current, sessions };
  });
}

export function removeSessionFromDay(plan: Plan, day: number, index: number): Plan {
  return editDay(plan, day, (current) => validIndex(index, current.sessions.length)
    ? { ...current, sessions: current.sessions.filter((_, i) => i !== index) }
    : current);
}

export function copyDay(plan: Plan, fromDay: number, toDay: number): Plan {
  const from = dayAt(plan, fromDay);
  if (!from?.sessions.length || fromDay === toDay) return plan;
  return editDay(plan, toDay, (target) => {
    const seen = new Set(target.sessions.map(({ ref }) => sessionKey(ref.kind, sessionRefId(ref))));
    const sessions = [...target.sessions];
    for (const entry of from.sessions) {
      const key = sessionKey(entry.ref.kind, sessionRefId(entry.ref));
      if (seen.has(key)) continue;
      seen.add(key);
      sessions.push({ ...entry, ref: { ...entry.ref } });
    }
    return sessions.length === target.sessions.length ? target : { ...target, sessions };
  });
}

export function setDayNote(plan: Plan, day: number, note: string): Plan {
  return editDay(plan, day, (current) => {
    const updated = { ...current };
    const trimmed = note.trim();
    if (trimmed) updated.note = trimmed;
    else delete updated.note;
    return updated;
  });
}

function editWorkout(plan: Plan, id: string, edit: (workout: GymWorkout) => GymWorkout): Plan {
  const workout = findWorkout(plan, id);
  if (!workout) return plan;
  const updated = edit(workout);
  if (updated === workout) return plan;
  return { ...plan, workouts: plan.workouts.map((w) => w === workout ? updated : w) };
}

export function createGymWorkout(plan: Plan, id: string, name = 'New workout'): Plan {
  if (findWorkout(plan, id)) return plan;
  const workout: GymWorkout = { id, name, focus: '', minutes: 45, warmup: 'upper', cooldown: 'cool-upper', items: [], groups: {} };
  return { ...plan, workouts: [...plan.workouts, workout] };
}

type GymPatch = Partial<Pick<GymWorkout, 'name' | 'title' | 'focus' | 'minutes' | 'warmup' | 'cooldown' | 'optional' | 'groups'>>;

export function updateGymWorkout(plan: Plan, workoutId: string, patch: GymPatch): Plan {
  return editWorkout(plan, workoutId, (workout) => {
    const updated = { ...workout, ...patch, groups: patch.groups ? { ...patch.groups } : workout.groups };
    if (patch.title === undefined && (updated.name !== workout.name || updated.focus !== workout.focus)) delete updated.title;
    return updated;
  });
}

function withoutReferences(plan: Plan, kind: SessionRef['kind'], id: string): PlanDay[] {
  return plan.week.map((day) => {
    const sessions = day.sessions.filter(({ ref }) => ref.kind !== kind || sessionRefId(ref) !== id);
    return sessions.length === day.sessions.length ? day : { ...day, sessions };
  });
}

export function removeGymWorkout(plan: Plan, workoutId: string): Plan {
  if (!findWorkout(plan, workoutId)) return plan;
  return { ...plan, workouts: plan.workouts.filter((w) => w.id !== workoutId), week: withoutReferences(plan, 'gym', workoutId) };
}

function hardSets(workout: GymWorkout, find: FindExercise, lowerOnly = false): number {
  return workoutHardSets(workout, (id) => {
    const exercise = find(id);
    if (!exercise || exercise.archived || (lowerOnly && !LOWER_BODY.has(exercise.primary))) return undefined;
    return exercise;
  }, { phase: 'build' });
}

export function suggestChecklists(workout: GymWorkout, find: FindExercise): { warmup: string; cooldown: string } {
  const lower = hardSets(workout, find, true);
  return lower > 0 && lower * 2 >= hardSets(workout, find)
    ? { warmup: 'lower', cooldown: 'cool-lower' }
    : { warmup: 'upper', cooldown: 'cool-upper' };
}

export function addExercisesToWorkout(
  plan: Plan, workoutId: string, exerciseIds: readonly string[], find: FindExercise,
): { plan: Plan; added: number } {
  const workout = findWorkout(plan, workoutId);
  if (!workout) return { plan, added: 0 };
  const existing = new Set(workout.items.map((item) => item.exerciseId));
  const keys = new Set(workout.items.map((item) => item.key));
  let next = workout.items.length + 1;
  const items: RoutineItem[] = [];
  for (const id of new Set(exerciseIds)) {
    const ex = find(id);
    if (existing.has(id) || !isLoggableExercise(ex)) continue;
    while (keys.has(String(next))) next++;
    items.push({
      key: String(next++), exerciseId: id, sets: 3, repsMin: ex.isolation ? 10 : 8,
      repsMax: ex.isolation ? 15 : 12, rir: '2', restSec: defaultRest(ex), cue: ex.dose ?? '',
      ...(ex.perSide && { perSide: true }),
    });
  }
  const updated = items.length ? editWorkout(plan, workoutId, (w) => ({ ...w, items: [...w.items, ...items] })) : plan;
  return { plan: updated, added: items.length };
}

type ItemPatch = Partial<Pick<RoutineItem, 'sets' | 'repsMin' | 'repsMax' | 'repsLabel' | 'restSec' | 'rir' | 'cue' | 'perSide'>>;

function clamp(value: number | undefined, current: number, min: number, max: number): number {
  return value === undefined || Number.isNaN(value) ? current : Math.min(max, Math.max(min, Math.round(value)));
}

export function updateWorkoutItem(plan: Plan, workoutId: string, key: string, patch: ItemPatch): Plan {
  return editWorkout(plan, workoutId, (workout) => {
    if (!workout.items.some((item) => item.key === key)) return workout;
    const items = workout.items.map((item) => {
      if (item.key !== key) return item;
      const repsMin = clamp(patch.repsMin, item.repsMin, 1, 100);
      const repsMax = patch.repsMax !== undefined && Number.isFinite(patch.repsMax) ? Math.round(patch.repsMax) : item.repsMax;
      const updated = {
        ...item, ...patch, repsMin,
        sets: clamp(patch.sets, item.sets, 1, 10),
        repsMax: Math.max(repsMin, repsMax),
        restSec: clamp(patch.restSec, item.restSec, 0, 600),
      };
      if ((patch.repsMin !== undefined || patch.repsMax !== undefined) && patch.repsLabel === undefined) delete updated.repsLabel;
      return updated;
    });
    return { ...workout, items };
  });
}

function withGroupedItems(workout: GymWorkout, items: RoutineItem[]): GymWorkout {
  const kept = new Set<string>();
  const grouped = [...items];
  for (let start = 0; start < items.length;) {
    const { group } = items[start];
    let end = start + 1;
    if (group) {
      while (end < items.length && items[end].group === group) end++;
      // Keep the first run with partners. Later runs of this group become separate exercises.
      if (end - start >= 2 && !kept.has(group)) kept.add(group);
      else {
        for (let i = start; i < end; i++) {
          const item = { ...items[i] };
          delete item.group;
          grouped[i] = item;
        }
      }
    }
    start = end;
  }
  const groups = Object.fromEntries(Object.entries(workout.groups).filter(([group]) => kept.has(group)));
  return { ...workout, groups, items: grouped };
}

export function removeWorkoutItem(plan: Plan, workoutId: string, key: string): Plan {
  return editWorkout(plan, workoutId, (workout) => {
    const items = workout.items.filter((item) => item.key !== key);
    return items.length === workout.items.length ? workout : withGroupedItems(workout, items);
  });
}

export function removeExerciseFromPlan(plan: Plan, exerciseId: string): Plan {
  let updated = plan;
  for (const workout of plan.workouts) {
    for (const item of workout.items) {
      if (item.exerciseId === exerciseId) updated = removeWorkoutItem(updated, workout.id, item.key);
    }
  }
  return updated;
}

export function moveWorkoutItem(plan: Plan, workoutId: string, from: number, to: number): Plan {
  return editWorkout(plan, workoutId, (workout) => {
    const items = moved(workout.items, from, to);
    return items === workout.items ? workout : withGroupedItems(workout, items);
  });
}

function supersetEdge(items: RoutineItem[], index: number, direction: -1 | 1): number {
  const group = items[index].group;
  while (group && items[index + direction]?.group === group) index += direction;
  return index;
}

export function shiftWorkoutItem(plan: Plan, workoutId: string, key: string, direction: -1 | 1): Plan {
  return editWorkout(plan, workoutId, (workout) => {
    const { items } = workout;
    const index = items.findIndex((item) => item.key === key);
    const neighbour = index + direction;
    if (index < 0 || !validIndex(neighbour, items.length)) return workout;
    const group = items[index].group;
    if (group && items[neighbour].group === group) return { ...workout, items: moved(items, index, neighbour) };

    const left = Math.min(index, neighbour);
    const right = left + 1;
    const start = supersetEdge(items, left, -1);
    const end = supersetEdge(items, right, 1) + 1;
    return { ...workout, items: [
      ...items.slice(0, start), ...items.slice(right, end), ...items.slice(start, right), ...items.slice(end),
    ] };
  });
}

export function setSuperset(plan: Plan, workoutId: string, keys: readonly string[], on: boolean): Plan {
  return editWorkout(plan, workoutId, (workout) => {
    const chosen = new Set(keys);
    const selected = workout.items.filter((item) => chosen.has(item.key));
    if (selected.length !== chosen.size || selected.length < (on ? 2 : 1)) return workout;
    let group = selected[0].group;
    const groups = { ...workout.groups };
    if (on && !group) {
      const used = new Set([...Object.keys(groups), ...workout.items.map((item) => item.group)]);
      group = `superset-${selected[0].key}`;
      while (used.has(group)) group += '-';
      groups[group] = '';
    }
    const items = workout.items.map((item) => {
      if (!chosen.has(item.key)) return item;
      if (on) return { ...item, group };
      const updated = { ...item };
      delete updated.group;
      return updated;
    });
    return withGroupedItems({ ...workout, groups }, items);
  });
}

export function createSportSession(plan: Plan, id: string, sport: SportId): Plan {
  const def = sportDef(sport);
  if (!def || findSportSession(plan, id)) return plan;
  return { ...plan, sports: [...plan.sports, { id, sport, name: def.name, minutes: sport === 'running' ? 30 : 60 }] };
}

type SportPatch = Partial<Pick<SportSession, 'sport' | 'name'>> & {
  minutes?: number | null;
  warmup?: string | null;
  cooldown?: string | null;
};

export function updateSportSession(plan: Plan, id: string, patch: SportPatch): Plan {
  const session = findSportSession(plan, id);
  if (!session) return plan;
  const sport = patch.sport ?? session.sport;
  const def = sportDef(sport);
  if (!def && patch.sport !== undefined) return plan;
  const changedSport = sport !== session.sport;
  const updated: SportSession = { ...session, sport };
  if (patch.name !== undefined) updated.name = patch.name.trim() || def?.name || session.name;
  else if (changedSport && def && session.name === sportDef(session.sport)?.name) updated.name = def.name;
  for (const key of ['warmup', 'cooldown'] as const) {
    if (key in patch || changedSport) {
      const value = patch[key]?.trim();
      if (value) updated[key] = value;
      else delete updated[key];
    }
  }
  if ('minutes' in patch) {
    if (patch.minutes == null) delete updated.minutes;
    else updated.minutes = patch.minutes;
  }
  return { ...plan, sports: plan.sports.map((s) => s === session ? updated : s) };
}

export function removeSportSession(plan: Plan, id: string): Plan {
  if (!findSportSession(plan, id)) return plan;
  return { ...plan, sports: plan.sports.filter((s) => s.id !== id), week: withoutReferences(plan, 'sport', id) };
}

export function pruneUnscheduledSports(plan: Plan): Plan {
  const scheduled = new Set<string>();
  for (const day of plan.week) {
    for (const { ref } of day.sessions) {
      if (ref.kind === 'sport') scheduled.add(ref.sessionId);
    }
  }
  const sports = plan.sports.filter(({ id }) => scheduled.has(id));
  return sports.length === plan.sports.length ? plan : { ...plan, sports };
}

export function setProgression(plan: Plan, progression: Plan['progression']): Plan {
  return { ...plan, progression };
}

function validLighterWeek(every: number): boolean {
  return Number.isInteger(every) && every >= 4 && every <= 8;
}

export function setLighterWeek(plan: Plan, every: number | null): Plan {
  if (plan.cycle || (every !== null && !validLighterWeek(every))) return plan;
  const updated = { ...plan };
  if (every === null) delete updated.lighterWeekEvery;
  else updated.lighterWeekEvery = every;
  return updated;
}

function positive(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value) && value > 0;
}

export function setTargets(plan: Plan, targets: PlanTargets): Plan {
  const cleaned: PlanTargets = {};
  for (const key of ['kcal', 'kcalRestDay', 'proteinG', 'steps', 'stepsSportDay'] as const) {
    const value = targets[key];
    if (positive(value)) cleaned[key] = value;
  }
  const range = targets.weightPctPerWeek;
  if (range && Number.isFinite(range[0]) && Number.isFinite(range[1])) {
    cleaned.weightPctPerWeek = [Math.min(...range), Math.max(...range)];
  }
  const updated = { ...plan };
  if (Object.keys(cleaned).length) updated.targets = cleaned;
  else delete updated.targets;
  return updated;
}

export type PlanWarning = { kind: 'legsBeforeSport'; day: number; sessionId: string };

export function planFeedback(plan: Plan, find: FindExercise) {
  const days = Array.from({ length: DAYS_PER_WEEK }, (_, day) => daySessions(plan, day));
  const sessions = { gym: 0, sport: 0, optional: 0 };
  const warnings: PlanWarning[] = [];
  const minutesPerDay = days.map((entries, day) => {
    let minutes = 0;
    let trainsLegs = false;
    for (const entry of entries) {
      minutes += (entry.kind === 'gym' ? entry.workout.minutes : entry.session.minutes) ?? 0;
      if (entry.optional) {
        sessions.optional++;
        continue;
      }
      sessions[entry.kind]++;
      if (entry.kind === 'gym' && !trainsLegs) trainsLegs = hardSets(entry.workout, find, true) >= 6;
    }
    if (trainsLegs) {
      for (const next of days[(day + 1) % DAYS_PER_WEEK]) {
        if (next.kind === 'sport' && !next.optional) warnings.push({ kind: 'legsBeforeSport', day, sessionId: next.session.id });
      }
    }
    return minutes;
  });
  return { sessions, minutesPerDay, muscleSets: plannedMuscleSets(plan, 'build', find), warnings };
}

export type PlanProblem =
  | 'emptyName' | 'nameTooLong' | 'invalidWeekLength' | 'invalidSessionReference'
  | 'duplicateWorkoutId' | 'duplicateSportSessionId' | 'duplicateItemKey'
  | 'invalidLighterWeek' | 'invalidSets' | 'invalidReps';

function hasDuplicates<T>(values: T[]): boolean {
  return new Set(values).size !== values.length;
}

export function validatePlan(plan: Plan): PlanProblem[] {
  const problems: PlanProblem[] = [];
  if (!plan.name.trim()) problems.push('emptyName');
  if (plan.name.length > PLAN_NAME_MAX_LENGTH) problems.push('nameTooLong');
  if (plan.week.length !== DAYS_PER_WEEK) problems.push('invalidWeekLength');
  if (plan.week.some((day) => day.sessions.some(({ ref }) => !resolveSession(plan, ref)))) problems.push('invalidSessionReference');
  if (hasDuplicates(plan.workouts.map((w) => w.id))) problems.push('duplicateWorkoutId');
  if (hasDuplicates(plan.sports.map((s) => s.id))) problems.push('duplicateSportSessionId');
  if (plan.workouts.some((w) => hasDuplicates(w.items.map((item) => item.key)))) problems.push('duplicateItemKey');
  if (plan.lighterWeekEvery !== undefined && !validLighterWeek(plan.lighterWeekEvery)) problems.push('invalidLighterWeek');
  const items = plan.workouts.flatMap((w) => w.items);
  if (items.some((item) => item.sets < 1)) problems.push('invalidSets');
  if (items.some((item) => item.repsMin > item.repsMax)) problems.push('invalidReps');
  return problems;
}
