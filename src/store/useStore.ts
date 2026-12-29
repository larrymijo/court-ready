import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { examplePlan, examplePlans } from '@/data/plan-templates';
import { STORE_KEY } from '@/lib/channel';
import { isISODate, isoFromTimestamp, mondayOfISO, parseISODate, todayISO } from '@/lib/dates';
import { bodyEntries, readDayLogs, readMealPresets, withDay, type DayPatch } from '@/lib/dayLog';
import { defaultRest, findExercise, isLoggableExercise, makeCustomExercise, readCustomExercises, type CustomExerciseInput } from '@/lib/exerciseCatalog';
import { uid } from '@/lib/id';
import { addExercisesToWorkout, copyPlan, newPlan, newPlanId, removeExerciseFromPlan, validatePlan } from '@/lib/planEdit';
import { findWorkout } from '@/lib/plans';
import { exerciseTargets, lastPerformance, recentSessions, type SetGoal } from '@/lib/progression';
import { closeRest, readRestByExercise, rememberRest, type RestState } from '@/lib/rest';
import { buildSportRecord, insertNewestFirst, minutesBetween, type SportPlanLink } from '@/lib/sportSession';
import { detectPRs, redetectPRs } from '@/lib/stats';
import type {
  ActiveSport,
  BodyEntry,
  DayLog,
  ExerciseDef,
  Plan,
  PlanState,
  RoutineId,
  SetTarget,
  Settings,
  SportId,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from '@/lib/types';
import { WARMUP_REST_SEC, type WarmupSet } from '@/lib/warmup';
import { moveExercises } from '@/lib/workoutFlow';
import { DATA_VERSION, isNewerData, migrate } from '@/store/migrations';
import {
  activatePlanData,
  buildPlanWorkout,
  deletePlanData,
  emptyWorkoutPosition,
  isPlanShaped,
  missingExamples,
  normalizePlanData,
  syncProgramStart,
  workoutPosition,
  type PlanData,
} from '@/store/planData';
import { readWorkouts, repairWorkout } from '@/store/repair';
import { keepSafetyCopy, readSafetyCopy, type CopyReason } from '@/store/safetyCopy';
import { isActiveSportShaped, resolveSportStart, sportPlanLink } from '@/store/sportData';
import { appStorage } from '@/store/storage';
import { setStorageStatus } from '@/store/storageStatus';

export interface ExportData {
  app: 'court-ready';
  /** Data version the file was written at (see store/migrations.ts). */
  version: number;
  exportedAt: string;
  settings: Settings;
  workouts: Workout[];
  dayLogs: DayLog[];
  /** The weigh-ins in the shape of versions before 8. Written for one release; not read when there are dayLogs. */
  body: BodyEntry[];
  plans: Plan[];
  customExercises: ExerciseDef[];
  activePlanId: string;
  planState: Record<string, PlanState>;
}

/** "Log a past session": a sport session that wasn't started in the app. */
export interface PastSportEntry {
  sport: SportId;
  /** YYYY-MM-DD and HH:MM, local time: when it started. */
  date: string;
  time: string;
  minutes: number;
  effort?: number;
  match?: boolean;
  pain?: number | null;
  distanceKm?: number;
  note?: string;
  warmupDone?: boolean;
  cooldownDone?: boolean;
  planId?: string;
  sessionId?: string;
}

interface State {
  settings: Settings;
  /** Finished workouts and sport sessions, newest first by startedAt. */
  workouts: Workout[];
  active: Workout | null;
  warmupChecked: number[];
  /** The cool-down ticks of the gym workout in progress. */
  cooldownChecked: number[];
  /** The sport session in progress. Never exported. It can run alongside a gym workout in progress. */
  activeSport: ActiveSport | null;
  /** The daily check-ins, one per date, oldest first. */
  dayLogs: DayLog[];
  rest: RestState | null;
  /** Saved plans, including edited examples. There is always at least one. */
  plans: Plan[];
  /** Unpublished edits survive a reload and stay out of exported backups. */
  planDraft: Plan | null;
  customExercises: ExerciseDef[];
  /** Always the id of one of `plans`. */
  activePlanId: string;
  /** Where each plan stands, by plan id. The active plan always has one. */
  planState: Record<string, PlanState>;

  /** Starts a Court-Ready workout. Kept for the screens until they start plan workouts. */
  startRoutine: (routineId: RoutineId, opts?: { gameMode?: boolean }) => void;
  /** Starts a workout of a saved plan. False when the plan or the workout isn't saved any more. */
  startPlanWorkout: (planId: string, workoutId: string, opts?: { gameMode?: boolean }) => boolean;
  startEmpty: () => void;
  discardWorkout: () => void;
  /**
   * Saves the workout in progress with its ticked sets; null (nothing changes) without one. The
   * warm-up and cool-down marks are written when given. It ends now, or at `finishedAt` when it was left
   * open. History stays newest first.
   */
  finishWorkout: (opts?: { warmupDone?: boolean; cooldownDone?: boolean; finishedAt?: number }) => string | null;
  renameWorkout: (name: string) => void;
  /**
   * Opens a workout that was done before, to enter it afterwards. It takes the place of a workout in
   * progress and has no clock. Without a workout of a plan it is an empty one. False when that isn't there.
   */
  startPast: (opts: { startedAt: number; minutes: number; planId?: string; workoutId?: string }) => boolean;
  /** Changes when the past workout was done. Its plan's week goes along, and its sets as long as nothing was changed or ticked. */
  setPastTime: (startedAt: number, minutes: number) => void;
  /** Ticks every set of an exercise as `planned` says, or unticks them. */
  tickExercise: (workoutExerciseId: string, done: boolean, planned?: readonly SetGoal[]) => void;

  addExercise: (exerciseId: string) => void;
  /** Adds exercises at the end of the workout in progress. One with a goal gets its sets and target, as from a plan. */
  addExercises: (exerciseIds: string[], goals?: Record<string, ExerciseGoal>) => number;
  addPlanExercises: (planId: string, workoutId: string, exerciseIds: string[]) => number;
  addDraftExercises: (workoutId: string, exerciseIds: string[]) => number;
  createCustomExercise: (input: CustomExerciseInput) => { ok: true; id: string } | { ok: false; error: string };
  removeCustomExercise: (id: string) => boolean;
  removeExercise: (workoutExerciseId: string) => void;
  /** Moves an exercise past the one before or after it. A superset moves as a whole. */
  moveExercise: (workoutExerciseId: string, by: -1 | 1) => void;
  /**
   * Puts another exercise in its place. Sets already logged stay with the exercise they were done on,
   * with its pain and note; the sets that are left move to the new one, right after it.
   */
  swapExercise: (workoutExerciseId: string, exerciseId: string) => void;
  setPain: (workoutExerciseId: string, pain: number | null) => void;
  setNote: (workoutExerciseId: string, note: string) => void;

  addSet: (workoutExerciseId: string) => void;
  /** Logs one of the suggested warm-up sets, before the working sets, and closes the rest before it. Returns the set's id. */
  logWarmup: (workoutExerciseId: string, set: WarmupSet) => string;
  /** Leaves out the warm-up sets of an exercise that are still to do, or suggests them again. */
  skipWarmup: (workoutExerciseId: string, skip?: boolean) => void;
  removeSet: (workoutExerciseId: string, setId: string) => void;
  updateSet: (workoutExerciseId: string, setId: string, patch: Partial<WorkoutSet>) => void;
  /** Changes a set's weight, and that of the sets after it that are not done yet (same set type). */
  setWeightFrom: (workoutExerciseId: string, setId: string, weight: number | null) => void;
  toggleSetType: (workoutExerciseId: string, setId: string) => void;
  /**
   * Ticks a set, filling empty fields with the given defaults, and closes the rest before it.
   * Returns the rest seconds to start: the exercise's remembered rest, or the plan's, and a minute after a
   * warm-up set. A set that was logged before and reopened keeps its time and leaves a running rest alone:
   * 0. So does a set of a past workout.
   */
  completeSet: (
    workoutExerciseId: string,
    setId: string,
    fill: { weight: number | null; reps: number | null },
  ) => number;
  uncompleteSet: (workoutExerciseId: string, setId: string) => void;
  toggleWarmup: (index: number) => void;
  /** Ticks or unticks a step of the gym workout's cool-down. */
  toggleCooldownStep: (index: number) => void;
  /** Sets which steps of the gym workout's warm-up or cool-down are ticked. */
  tickChecklist: (list: 'warmup' | 'cooldown', indexes: number[]) => void;

  /**
   * Opens a sport session at its warm-up, in place of any sport session in progress (the gym
   * workout in progress is not touched). With a plan session, its warm-up, cool-down and name;
   * otherwise the sport's own. False (nothing changes) for an unknown sport, a plan that isn't
   * saved, a session without a plan, or a plan session that isn't saved or is another sport.
   */
  startSport: (opts: { sport: SportId; planId?: string; sessionId?: string; name?: string }) => boolean;
  toggleSportStep: (list: 'warmup' | 'cooldown', index: number) => void;
  /** From the warm-up: starts the clock (saved at once, so a reload keeps it). */
  startPlaying: (opts?: { skippedWarmup?: boolean }) => void;
  /** While playing: stops the clock and opens the log sheet with the minutes played (at least 1). */
  finishPlaying: () => void;
  /** From the log sheet back to the clock: it runs on from the saved start, as if Finish had not been tapped. */
  resumePlaying: () => void;
  updateSportDraft: (patch: ActiveSport['draft']) => void;
  /** From the log sheet to the cool-down. */
  goToCooldown: () => void;
  /**
   * From the log sheet or the cool-down: saves the session and closes it. Returns the record's id,
   * or null (nothing changes) when there is none or the log breaks the rules (lib/sportSession.ts).
   * The cool-down counts as done only when saved from the cool-down without skipping it.
   */
  saveSport: (opts?: { skippedCooldown?: boolean }) => string | null;
  discardSport: () => void;
  /** Saves a session entered afterwards, in date order. Its id, or null (nothing changes) when it can't be saved. */
  logPastSport: (entry: PastSportEntry) => string | null;

  startRest: (seconds: number, label: string, set?: { exerciseId?: string; workoutExerciseId: string; setId: string }) => void;
  /** Longer or shorter rest, also after it is over. The new length is remembered for the exercise. */
  adjustRest: (deltaSec: number) => void;
  /** Ends the rest and saves how long it was with the set it followed. */
  clearRest: () => void;

  /** Removes a finished gym workout or sport session from history. */
  deleteWorkout: (id: string) => void;
  /** Adds a set to an exercise of a finished workout. */
  addSetTo: (workoutId: string, workoutExerciseId: string, set: SetCorrection) => void;
  /** Adds an exercise with its first set to a finished workout. */
  addExerciseTo: (workoutId: string, exerciseId: string, set: SetCorrection) => void;
  /**
   * Corrects a set of a finished workout, or deletes it (null). An exercise without sets goes too; the
   * last set of a workout stays, because a workout needs one. Records are worked out again, here and in
   * every later workout with the exercise.
   */
  correctSet: (workoutId: string, workoutExerciseId: string, setId: string, patch: SetCorrection | null) => void;
  /** Changes one day of the daily check-in: null clears a value, what isn't mentioned stays. */
  logDay: (date: string, patch: DayPatch) => void;
  deleteDay: (date: string) => void;
  /** A programStart in the patch is also Court-Ready's start. */
  updateSettings: (patch: Partial<Settings>) => void;
  /** Sets the Monday of a plan's week 1. For Court-Ready, also settings.programStart. */
  setPlanStart: (planId: string, startISO: string) => void;
  beginPlanDraft: (sourceId?: string, copy?: boolean) => boolean;
  setPlanDraft: (plan: Plan) => void;
  discardPlanDraft: () => void;
  savePlanDraft: () => boolean;
  resetExamplePlan: (id: string) => boolean;
  /**
   * Makes a saved plan the active one; false if it isn't saved (or the date is not YYYY-MM-DD). The plan
   * left keeps its week (leftAtWeek). 'continue' returns to the week a plan was left in (a plan never
   * used starts this week); a date starts the plan on the Monday of that date's week, also for the
   * plan that is already active. The workout in progress is never touched.
   */
  activatePlan: (planId: string, start: 'continue' | string) => boolean;
  /**
   * Removes a saved plan and its state; history keeps its plan fields. False (nothing changes) for
   * the last plan, an unknown id, or the active plan without a valid `useInstead` (another saved plan,
   * which becomes active as activatePlan(useInstead, 'continue') does).
   */
  deletePlan: (planId: string, useInstead?: string) => boolean;
  /**
   * Adds a fresh copy of each example whose id isn't saved, after the saved plans. Returns how many.
   * A restored Court-Ready without a start gets `settings.programStart` (if it is a date) back as its
   * start, so it stands in its 12-week cycle again.
   */
  restoreExamples: () => number;
  exportData: () => string;
  /** Replaces the data with a backup file's. With `check` nothing changes: it only says what the file holds. */
  importData: (json: string, opts?: { check?: boolean }) => RestoreResult;
  /** Keeps the data as it is now, for a way back from an import or a deletion. False when there is no room for it. */
  keepCopy: (reason: CopyReason) => Promise<boolean>;
  /** Puts back the data from before the last app update, import or deletion. What it replaces becomes the new copy. */
  restoreSafetyCopy: () => Promise<RestoreResult>;
  resetAll: () => void;
}

/** What can be corrected about a set that was logged. */
export type SetCorrection = Pick<WorkoutSet, 'weight' | 'reps' | 'rir'>;

export type RestoreResult = { ok: true; workouts: number } | { ok: false; error: string };

/** What is saved on the phone. `body` is there for a rolled-back app only, worked out from dayLogs. */
type Saved = { body: BodyEntry[] } & Pick<
  State,
  | 'settings'
  | 'workouts'
  | 'active'
  | 'warmupChecked'
  | 'cooldownChecked'
  | 'activeSport'
  | 'dayLogs'
  | 'rest'
  | 'plans'
  | 'planDraft'
  | 'customExercises'
  | 'activePlanId'
  | 'planState'
>;

/** The part of the store that is saved. Actions and what can be worked out again stay out. */
const toSaved = (s: State): Saved => ({
  settings: s.settings,
  workouts: s.workouts,
  active: s.active,
  warmupChecked: s.warmupChecked,
  cooldownChecked: s.cooldownChecked,
  activeSport: s.activeSport,
  dayLogs: s.dayLogs,
  body: bodyEntries(s.dayLogs),
  rest: s.rest,
  plans: s.plans,
  planDraft: s.planDraft,
  customExercises: s.customExercises,
  activePlanId: s.activePlanId,
  planState: s.planState,
});

const isNumberList = (v: unknown): v is number[] => Array.isArray(v) && v.every((n) => typeof n === 'number');

/** The day logs of saved data; from the old weigh-ins if it has none (data edited by hand). */
const savedDays = (data: { dayLogs?: unknown; body?: unknown }): DayLog[] =>
  readDayLogs(Array.isArray(data.dayLogs) ? data.dayLogs : data.body);

/** Ticks a step on or off in a list of ticked step indexes. */
function toggleIndex(list: readonly number[], index: number): number[] {
  return list.includes(index) ? list.filter((i) => i !== index) : [...list, index];
}

/** Local time of a YYYY-MM-DD date and an HH:MM time (ms since 1970), or null if either isn't one. */
function localTime(dateISO: string, time: string): number | null {
  if (typeof dateISO !== 'string' || !isISODate(dateISO) || typeof time !== 'string') return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!m) return null;
  const hours = Number(m[1]);
  const minutes = Number(m[2]);
  if (hours > 23 || minutes > 59) return null;
  const d = parseISODate(dateISO);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), hours, minutes).getTime();
}

/** The plan fields a sport session in progress is saved with. A plan deleted since keeps its link without a week. */
function activeSportLink(a: ActiveSport, data: PlanData): SportPlanLink | undefined {
  if (a.planId === undefined) return undefined;
  const plan = data.plans.find((p) => p.id === a.planId);
  if (!plan) {
    return { planId: a.planId, planName: a.planName ?? a.planId, ...(a.sessionId !== undefined ? { sessionId: a.sessionId } : {}) };
  }
  const link = sportPlanLink(plan, data.planState[plan.id], isoFromTimestamp(a.openedAt), plan.id === data.activePlanId, a.sessionId);
  // The plan's name when the session started, as gym workouts keep it.
  return { ...link, planName: a.planName ?? link.planName };
}

function defaultSettings(programStart: string = mondayOfISO(todayISO())): Settings {
  return {
    programStart,
    restTimer: true,
    vibrate: true,
    restSound: true,
    restFullScreen: false,
    restByExercise: {},
    mealPresets: [],
    keepAwake: true,
    lastExportAt: null,
  };
}

/**
 * What a new install starts with, and what "reset" returns to. The persist migrate doesn't run
 * when nothing is saved, so these are the plan defaults the upgrade would give, with one start
 * date for both Court-Ready and the old settings field.
 */
function defaultData(): Pick<Saved, 'settings' | 'plans' | 'planDraft' | 'activePlanId' | 'planState' | 'customExercises'> {
  const start = mondayOfISO(todayISO());
  return {
    settings: defaultSettings(start),
    plans: examplePlans(),
    planDraft: null,
    customExercises: [],
    activePlanId: 'court-ready',
    planState: { 'court-ready': { start } },
  };
}

function pickPlanData(s: PlanData): PlanData {
  return { plans: s.plans, activePlanId: s.activePlanId, planState: s.planState };
}

/** Court-Ready as saved, or the example if it isn't saved. */
function courtReadyPlan(plans: Plan[]): Plan {
  return plans.find((p) => p.id === 'court-ready') ?? examplePlan('court-ready')!;
}

function newSet(weight: number | null): WorkoutSet {
  return { id: uid(), type: 'normal', weight, reps: null, rir: null, done: false };
}

function freeExercise(ex: ExerciseDef, workouts: Workout[]): WorkoutExercise {
  const last = lastPerformance(ex.id, workouts);
  const weight = ex.tracking === 'weight_reps' ? (last?.sets[0]?.weight ?? null) : null;
  const count = Math.max(1, Math.min(last?.sets.length ?? 3, 5));
  return {
    id: uid(),
    exerciseId: ex.id,
    restSec: defaultRest(ex),
    sets: Array.from({ length: count }, () => newSet(weight)),
    pain: null,
    note: '',
  };
}

/** What an added exercise aims for. */
export interface ExerciseGoal {
  target: SetTarget;
  restSec: number;
}

/** An added exercise with a goal, its weight worked out from the history like one of the plan's. */
function goalExercise(ex: ExerciseDef, { target, restSec }: ExerciseGoal, active: Workout, plans: Plan[], workouts: Workout[]): WorkoutExercise {
  const { weight } = exerciseTargets(ex, target, recentSessions(ex.id, workouts, target), {
    now: active.startedAt,
    phase: active.phase,
    progression: plans.find((p) => p.id === active.planId)?.progression,
  });
  return { ...freeExercise(ex, workouts), restSec, target, sets: Array.from({ length: target.sets }, () => newSet(weight)) };
}

/** What a workout is compared with: everything finished, or for a past workout what came before it. */
export function historyOf(active: Pick<Workout, 'loggedLater' | 'startedAt'> | null, workouts: Workout[]): Workout[] {
  return active?.loggedLater ? workouts.filter((w) => w.startedAt < active.startedAt) : workouts;
}

/** A workout that was done before, to enter it afterwards: as the plan had it for that day, or empty. */
function pastWorkout(
  { plans, activePlanId, planState, workouts, customExercises }: State,
  { startedAt, minutes, planId, workoutId }: Parameters<State['startPast']>[0],
): Workout | null {
  const today = isoFromTimestamp(startedAt);
  const plan = plans.find((p) => p.id === (planId ?? activePlanId)) ?? courtReadyPlan(plans);
  const workout = workoutId === undefined
    ? { id: uid(), name: 'Workout', startedAt, ...emptyWorkoutPosition(plan, planState[plan.id], today), exercises: [] }
    : buildPlanWorkout(plan, planState[plan.id], workoutId, {
        customExercises,
        history: historyOf({ loggedLater: true, startedAt }, workouts),
        today,
        now: startedAt,
        isActive: plan.id === activePlanId,
      });
  return workout && { ...workout, loggedLater: true, finishedAt: startedAt + minutes * 60_000 };
}

/** Whether two workouts have the same name, exercises and sets, whatever their ids. */
function sameContent(a: Workout, b: Workout): boolean {
  const content = ({ name, exercises }: Workout) => JSON.stringify([name, exercises], (key, value) => (key === 'id' ? undefined : value));
  return content(a) === content(b);
}

function mapExercise(
  active: Workout | null,
  workoutExerciseId: string,
  fn: (e: WorkoutExercise) => WorkoutExercise,
): Workout | null {
  if (!active) return active;
  return {
    ...active,
    exercises: active.exercises.map((e) => (e.id === workoutExerciseId ? fn(e) : e)),
  };
}

function mapSet(
  active: Workout | null,
  workoutExerciseId: string,
  setId: string,
  fn: (s: WorkoutSet) => WorkoutSet,
): Workout | null {
  return mapExercise(active, workoutExerciseId, (e) => ({
    ...e,
    sets: e.sets.map((s) => (s.id === setId ? fn(s) : s)),
  }));
}

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ...defaultData(),
      workouts: [],
      active: null,
      warmupChecked: [],
      cooldownChecked: [],
      activeSport: null,
      dayLogs: [],
      rest: null,

      startRoutine: (routineId, opts) => {
        const { plans, planState, settings, workouts, customExercises } = get();
        // Until the screens move to plans they show the week from settings.programStart, which the
        // store keeps equal to Court-Ready's start; it is the fallback if Court-Ready has no state.
        const state = planState['court-ready'] ?? { start: settings.programStart };
        const active = buildPlanWorkout(courtReadyPlan(plans), state, routineId, {
          customExercises,
          gameMode: opts?.gameMode,
          history: workouts,
          today: todayISO(),
          now: Date.now(),
        });
        if (active) set({ active, warmupChecked: [], cooldownChecked: [], rest: null });
      },

      startPlanWorkout: (planId, workoutId, opts) => {
        const { plans, activePlanId, planState, workouts, customExercises } = get();
        const plan = plans.find((p) => p.id === planId);
        if (!plan) return false;
        // A paused plan is built for the week it was paused at.
        const active = buildPlanWorkout(plan, planState[planId], workoutId, {
          customExercises,
          gameMode: opts?.gameMode,
          history: workouts,
          today: todayISO(),
          now: Date.now(),
          isActive: planId === activePlanId,
        });
        if (!active) return false;
        set({ active, warmupChecked: [], cooldownChecked: [], rest: null });
        return true;
      },

      startEmpty: () => {
        const { plans, activePlanId, planState } = get();
        const plan = plans.find((p) => p.id === activePlanId) ?? courtReadyPlan(plans);
        // The phase only for a plan with a cycle or a lighter week; Court-Ready's is kept as before.
        set({
          active: {
            id: uid(),
            name: 'Workout',
            startedAt: Date.now(),
            ...emptyWorkoutPosition(plan, planState[plan.id], todayISO()),
            exercises: [],
          },
          warmupChecked: [],
          cooldownChecked: [],
          rest: null,
        });
      },

      discardWorkout: () => set({ active: null, rest: null, warmupChecked: [], cooldownChecked: [] }),

      finishWorkout: (opts) => {
        const { active, workouts, customExercises } = get();
        if (!active) return null;
        const exercises = active.exercises
          .map(({ skipWarmup: _skipped, ...e }) => ({ ...e, sets: e.sets.filter((s) => s.done && (s.reps ?? 0) > 0) }))
          .filter((e) => e.sets.length > 0);
        if (exercises.length === 0) return null;
        // A past workout ended when its owner says, not now.
        const end = active.loggedLater ? active.finishedAt : opts?.finishedAt;
        const finished: Workout = { ...active, exercises, finishedAt: Math.max(active.startedAt, end ?? Date.now()) };
        if (typeof opts?.warmupDone === 'boolean') finished.warmupDone = opts.warmupDone;
        if (typeof opts?.cooldownDone === 'boolean') finished.cooldownDone = opts.cooldownDone;
        finished.prs = detectPRs(finished, workouts, (id) => findExercise(id, customExercises));
        // A prepend whenever the workout started after everything saved; a sport session saved or
        // logged while it was in progress can have started later, and history stays in order.
        let history = insertNewestFirst(workouts, finished);
        // What was a record after a past workout may not be one any more.
        if (finished.loggedLater) {
          for (const id of new Set(exercises.map((e) => e.exerciseId))) {
            history = redetectPRs(history, id, finished.startedAt, (x) => findExercise(x, customExercises));
          }
        }
        set({
          workouts: history,
          active: null,
          rest: null,
          warmupChecked: [],
          cooldownChecked: [],
        });
        return finished.id;
      },

      renameWorkout: (name) => {
        const { active } = get();
        if (active) set({ active: { ...active, name } });
      },

      startPast: (opts) => {
        const active = pastWorkout(get(), opts);
        if (!active) return false;
        set({ active, warmupChecked: [], cooldownChecked: [], rest: null });
        return true;
      },

      setPastTime: (startedAt, minutes) => {
        const { active, plans, planState, activePlanId } = get();
        if (!active?.loggedLater) return;
        const { planId, sessionId } = active;
        if (planId && sessionId) {
          const asPlanned = pastWorkout(get(), { startedAt: active.startedAt, minutes, planId, workoutId: sessionId });
          if (asPlanned && sameContent(asPlanned, active) && get().startPast({ startedAt, minutes, planId, workoutId: sessionId })) return;
        }
        const plan = plans.find((p) => p.id === (planId ?? activePlanId));
        const at = plan ? workoutPosition(plan, planState[plan.id], isoFromTimestamp(startedAt), plan.id === activePlanId) : {};
        set({ active: { ...active, ...(active.week !== undefined ? at : {}), startedAt, finishedAt: startedAt + minutes * 60_000 } });
      },

      tickExercise: (workoutExerciseId, done, planned = []) =>
        set({
          active: mapExercise(get().active, workoutExerciseId, (e) => ({
            ...e,
            sets: e.sets.map((s, i) =>
              done ? { ...s, weight: s.weight ?? planned[i]?.weight ?? null, reps: s.reps ?? planned[i]?.reps ?? null, done: true } : { ...s, done: false },
            ),
          })),
        }),

      createCustomExercise: (input) => {
        const { customExercises } = get();
        const result = makeCustomExercise(input, `custom_${uid()}`, customExercises);
        if (!result.ok) return result;
        set({ customExercises: [...customExercises, result.exercise] });
        return { ok: true, id: result.exercise.id };
      },

      removeCustomExercise: (id) => {
        const { customExercises, plans, planDraft } = get();
        const exercise = customExercises.find((ex) => ex.id === id && !ex.archived);
        if (!exercise) return false;
        set({
          customExercises: customExercises.map((ex) => ex === exercise ? { ...ex, archived: true } : ex),
          plans: plans.map((plan) => removeExerciseFromPlan(plan, id)),
          planDraft: planDraft && removeExerciseFromPlan(planDraft, id),
        });
        return true;
      },

      addExercise: (exerciseId) => { get().addExercises([exerciseId]); },

      addExercises: (exerciseIds, goals) => {
        const { active, workouts, customExercises, plans } = get();
        if (!active) return 0;
        const history = historyOf(active, workouts);
        const additions = [...new Set(exerciseIds)].map((id) => findExercise(id, customExercises))
          .filter(isLoggableExercise)
          .map((ex) => (goals?.[ex.id] ? goalExercise(ex, goals[ex.id], active, plans, history) : freeExercise(ex, history)));
        if (additions.length) set({ active: { ...active, exercises: [...active.exercises, ...additions] } });
        return additions.length;
      },

      addPlanExercises: (planId, workoutId, exerciseIds) => {
        const { plans, planDraft, customExercises } = get();
        const plan = plans.find((p) => p.id === planId);
        if (!plan) return 0;
        const find = (id: string) => findExercise(id, customExercises);
        const result = addExercisesToWorkout(plan, workoutId, exerciseIds, find);
        if (!result.added) return 0;

        let updatedDraft = planDraft;
        if (planDraft?.id === planId) {
          const addedIds = findWorkout(result.plan, workoutId)!.items.slice(-result.added).map((item) => item.exerciseId);
          updatedDraft = addExercisesToWorkout(planDraft, workoutId, addedIds, find).plan;
        }
        set({ plans: plans.map((p) => p === plan ? result.plan : p), planDraft: updatedDraft });
        return result.added;
      },

      addDraftExercises: (workoutId, exerciseIds) => {
        const { planDraft, customExercises } = get();
        if (!planDraft) return 0;
        const result = addExercisesToWorkout(planDraft, workoutId, exerciseIds, (id) => findExercise(id, customExercises));
        if (result.added) set({ planDraft: result.plan });
        return result.added;
      },

      removeExercise: (workoutExerciseId) => {
        const { active } = get();
        if (!active) return;
        set({ active: { ...active, exercises: active.exercises.filter((e) => e.id !== workoutExerciseId) } });
      },

      moveExercise: (workoutExerciseId, by) => {
        const { active } = get();
        const at = active?.exercises.findIndex((e) => e.id === workoutExerciseId) ?? -1;
        if (active && at >= 0) set({ active: { ...active, exercises: [...moveExercises(active.exercises, at, by)] } });
      },

      swapExercise: (workoutExerciseId, exerciseId) => {
        const { active, rest, plans, customExercises } = get();
        const workouts = historyOf(active, get().workouts);
        const ex = findExercise(exerciseId, customExercises);
        const from = active?.exercises.find((e) => e.id === workoutExerciseId);
        if (!active || !from || !isLoggableExercise(ex)) return;
        const last = lastPerformance(exerciseId, workouts);
        const weight = from.target
          ? exerciseTargets(ex, from.target, recentSessions(exerciseId, workouts, from.target), {
              now: active.startedAt,
              phase: active.phase,
              progression: plans.find((p) => p.id === active.planId)?.progression,
            }).weight
          : ex.tracking === 'weight_reps' ? (last?.sets[0]?.weight ?? null) : null;
        // Warm-up sets were worked out for the other exercise. They never count, so done ones don't stay either
        // when nothing else was logged on it.
        const open = from.sets.filter((s) => !s.done && s.type === 'normal').map((s) => ({ ...s, weight, reps: null, rir: null }));
        const sets = open.length ? open : [newSet(weight)];
        const done = from.sets.filter((s) => s.done);
        if (!done.some((s) => s.type === 'normal')) {
          set({ active: mapExercise(active, from.id, ({ skipWarmup: _skipped, ...e }) => ({ ...e, exerciseId, pain: null, sets })) });
          return;
        }
        // What was logged stays with the exercise it was done on, as an entry of its own. The rest of
        // the sets keep the old id, so the screen that shows this exercise goes on with the new one.
        const logged: WorkoutExercise = { ...from, id: uid(), sets: done };
        const swapped: WorkoutExercise = {
          ...from,
          exerciseId,
          pain: null,
          note: '',
          sets,
          ...(from.target ? { target: { ...from.target, sets: sets.length } } : {}),
        };
        set({
          active: { ...active, exercises: active.exercises.flatMap((e) => (e.id === from.id ? [logged, swapped] : [e])) },
          rest: rest?.workoutExerciseId === from.id ? { ...rest, workoutExerciseId: logged.id } : rest,
        });
      },

      setPain: (workoutExerciseId, pain) =>
        set({ active: mapExercise(get().active, workoutExerciseId, (e) => ({ ...e, pain })) }),

      setNote: (workoutExerciseId, note) =>
        set({ active: mapExercise(get().active, workoutExerciseId, (e) => ({ ...e, note })) }),

      addSet: (workoutExerciseId) =>
        set({
          active: mapExercise(get().active, workoutExerciseId, (e) => {
            const prev = e.sets[e.sets.length - 1];
            return { ...e, sets: [...e.sets, newSet(prev?.weight ?? null)] };
          }),
        }),

      removeSet: (workoutExerciseId, setId) =>
        set({
          active: mapExercise(get().active, workoutExerciseId, (e) => ({
            ...e,
            sets: e.sets.filter((s) => s.id !== setId),
          })),
        }),

      updateSet: (workoutExerciseId, setId, patch) =>
        set({ active: mapSet(get().active, workoutExerciseId, setId, (s) => ({ ...s, ...patch })) }),

      setWeightFrom: (workoutExerciseId, setId, weight) =>
        set({
          active: mapExercise(get().active, workoutExerciseId, (e) => {
            const from = e.sets.findIndex((s) => s.id === setId);
            if (from < 0) return e;
            return {
              ...e,
              sets: e.sets.map((s, i) =>
                i === from || (i > from && !s.done && s.type === e.sets[from].type) ? { ...s, weight } : s,
              ),
            };
          }),
        }),

      toggleSetType: (workoutExerciseId, setId) =>
        set({
          active: mapSet(get().active, workoutExerciseId, setId, (s) => ({
            ...s,
            type: s.type === 'normal' ? 'warmup' : 'normal',
          })),
        }),

      completeSet: (workoutExerciseId, setId, fill) => {
        const { active, rest, settings } = get();
        const ex = active?.exercises.find((e) => e.id === workoutExerciseId);
        const which = ex?.sets.find((s) => s.id === setId);
        const again = which?.doneAt !== undefined;
        const now = Date.now();
        set({
          active: mapSet(again ? active : closeRest(active, rest, now), workoutExerciseId, setId, (s) => ({
            ...s,
            weight: s.weight ?? fill.weight,
            reps: s.reps ?? fill.reps,
            done: true,
            // Nobody knows when a set of a past workout was done.
            ...(active?.loggedLater ? {} : { doneAt: s.doneAt ?? now }),
          })),
          ...(again ? {} : { rest: null }),
        });
        if (again || !ex || active?.loggedLater) return 0;
        return which?.type === 'warmup' ? WARMUP_REST_SEC : (settings.restByExercise[ex.exerciseId] ?? ex.restSec);
      },

      uncompleteSet: (workoutExerciseId, setId) =>
        set({ active: mapSet(get().active, workoutExerciseId, setId, (s) => ({ ...s, done: false })) }),

      logWarmup: (workoutExerciseId, { weight, reps }) => {
        const { active, rest } = get();
        const now = Date.now();
        const done: WorkoutSet = { ...newSet(weight), type: 'warmup', reps, done: true, ...(active?.loggedLater ? {} : { doneAt: now }) };
        set({
          active: mapExercise(closeRest(active, rest, now), workoutExerciseId, (e) => {
            const at = e.sets.findIndex((s) => s.type === 'normal');
            return { ...e, sets: at < 0 ? [...e.sets, done] : [...e.sets.slice(0, at), done, ...e.sets.slice(at)] };
          }),
          rest: null,
        });
        return done.id;
      },

      skipWarmup: (workoutExerciseId, skip = true) =>
        set({
          active: mapExercise(get().active, workoutExerciseId, (e) => ({
            ...e,
            skipWarmup: skip,
            sets: skip ? e.sets.filter((s) => s.type === 'normal' || s.done) : e.sets,
          })),
        }),

      toggleWarmup: (index) => {
        const cur = get().warmupChecked;
        set({ warmupChecked: cur.includes(index) ? cur.filter((i) => i !== index) : [...cur, index] });
      },

      toggleCooldownStep: (index) => set({ cooldownChecked: toggleIndex(get().cooldownChecked, index) }),

      tickChecklist: (list, indexes) => set(list === 'warmup' ? { warmupChecked: indexes } : { cooldownChecked: indexes }),

      startSport: (opts) => {
        const start = resolveSportStart(get().plans, opts);
        if (!start) return false;
        const activeSport: ActiveSport = {
          id: uid(),
          sport: start.def.id,
          name: start.name,
          ...(start.plan ? { planId: start.plan.id, planName: start.plan.name } : {}),
          ...(start.session ? { sessionId: start.session.id } : {}),
          warmup: start.warmup,
          cooldown: start.cooldown,
          openedAt: Date.now(),
          stage: 'warmup',
          warmupChecked: [],
          cooldownChecked: [],
          draft: {},
        };
        set({ activeSport });
        return true;
      },

      toggleSportStep: (list, index) => {
        const a = get().activeSport;
        if (!a) return;
        const key = list === 'warmup' ? 'warmupChecked' : 'cooldownChecked';
        set({ activeSport: { ...a, [key]: toggleIndex(a[key], index) } });
      },

      startPlaying: (opts) => {
        const a = get().activeSport;
        if (!a || a.stage !== 'warmup') return;
        // The clock is worked out from this time, never counted, so it survives the phone locking
        // and the web app reloading. The store saves it at once.
        set({ activeSport: { ...a, stage: 'playing', playStartedAt: Date.now(), warmupDone: !opts?.skippedWarmup } });
      },

      finishPlaying: () => {
        const a = get().activeSport;
        if (!a || a.stage !== 'playing') return;
        const playEndedAt = Date.now();
        const minutes = Math.max(1, minutesBetween(a.playStartedAt ?? a.openedAt, playEndedAt));
        set({ activeSport: { ...a, stage: 'log', playEndedAt, draft: { ...a.draft, minutes } } });
      },

      resumePlaying: () => {
        const a = get().activeSport;
        if (!a || a.stage !== 'log') return;
        const { playEndedAt: _ended, ...rest } = a;
        void _ended;
        set({ activeSport: { ...rest, stage: 'playing' } });
      },

      updateSportDraft: (patch) => {
        const a = get().activeSport;
        if (a) set({ activeSport: { ...a, draft: { ...a.draft, ...patch } } });
      },

      goToCooldown: () => {
        const a = get().activeSport;
        if (a && a.stage === 'log') set({ activeSport: { ...a, stage: 'cooldown' } });
      },

      saveSport: (opts) => {
        const { activeSport: a, workouts } = get();
        if (!a || (a.stage !== 'log' && a.stage !== 'cooldown')) return null;
        const { minutes, effort, match, pain, distanceKm, note } = a.draft;
        const record = buildSportRecord({
          id: a.id,
          sport: a.sport,
          name: a.name,
          startedAt: a.openedAt,
          finishedAt: Math.max(a.openedAt, Date.now()),
          minutes,
          effort,
          match,
          pain,
          distanceKm,
          note,
          warmupDone: a.warmupDone,
          cooldownDone: a.stage === 'cooldown' && !opts?.skippedCooldown,
          plan: activeSportLink(a, pickPlanData(get())),
        });
        if (!record) return null;
        set({ workouts: insertNewestFirst(workouts, record), activeSport: null });
        return record.id;
      },

      discardSport: () => set({ activeSport: null }),

      logPastSport: (entry) => {
        const { workouts, plans, activePlanId, planState } = get();
        const startedAt = localTime(entry.date, entry.time);
        if (startedAt == null) return null;
        const start = resolveSportStart(plans, { sport: entry.sport, planId: entry.planId, sessionId: entry.sessionId });
        if (!start) return null;
        const record = buildSportRecord({
          id: uid(),
          sport: start.def.id,
          name: start.name,
          startedAt,
          finishedAt: startedAt + entry.minutes * 60_000,
          minutes: entry.minutes,
          effort: entry.effort,
          match: entry.match,
          pain: entry.pain,
          distanceKm: entry.distanceKm,
          note: entry.note,
          warmupDone: entry.warmupDone,
          cooldownDone: entry.cooldownDone,
          loggedLater: true,
          plan: start.plan
            ? sportPlanLink(start.plan, planState[start.plan.id], entry.date, start.plan.id === activePlanId, start.session?.id)
            : undefined,
        });
        if (!record) return null;
        set({ workouts: insertNewestFirst(workouts, record) });
        return record.id;
      },

      startRest: (seconds, label, link) => {
        const startedAt = Date.now();
        set({ rest: { startedAt, endsAt: startedAt + seconds * 1000, duration: seconds, label, ...link } });
      },

      adjustRest: (deltaSec) => {
        const { rest, settings } = get();
        if (!rest) return;
        const now = Date.now();
        const duration = Math.max(1, rest.duration + deltaSec);
        const change = (duration - rest.duration) * 1000;
        // Once the rest is over, longer means that much more from now, and shorter leaves the overtime running.
        const endsAt = rest.endsAt > now ? Math.max(now, rest.endsAt + change) : change > 0 ? now + change : rest.endsAt + change;
        set({
          rest: { ...rest, endsAt, duration },
          ...(rest.exerciseId
            ? { settings: { ...settings, restByExercise: rememberRest(settings.restByExercise, rest.exerciseId, duration) } }
            : {}),
        });
      },

      clearRest: () => set({ active: closeRest(get().active, get().rest, Date.now()), rest: null }),

      deleteWorkout: (id) => set({ workouts: get().workouts.filter((w) => w.id !== id) }),

      addSetTo: (workoutId, workoutExerciseId, set_) => {
        const { workouts, customExercises } = get();
        const workout = workouts.find((w) => w.id === workoutId);
        const to = workout?.exercises.find((e) => e.id === workoutExerciseId);
        if (!workout || !to || !((set_.reps ?? 0) > 0)) return;
        const exercises = workout.exercises.map((e) => (e === to ? { ...e, sets: [...e.sets, { ...newSet(null), ...set_, done: true }] } : e));
        const changed = workouts.map((w) => (w === workout ? { ...w, exercises } : w));
        set({ workouts: redetectPRs(changed, to.exerciseId, workout.startedAt, (id) => findExercise(id, customExercises)) });
      },

      addExerciseTo: (workoutId, exerciseId, set_) => {
        const { workouts, customExercises } = get();
        const workout = workouts.find((w) => w.id === workoutId);
        const ex = findExercise(exerciseId, customExercises);
        if (!workout || !isLoggableExercise(ex) || !((set_.reps ?? 0) > 0)) return;
        const added: WorkoutExercise = {
          id: uid(), exerciseId, restSec: defaultRest(ex), sets: [{ ...newSet(null), ...set_, done: true }], pain: null, note: '',
        };
        const changed = workouts.map((w) => (w === workout ? { ...w, exercises: [...w.exercises, added] } : w));
        set({ workouts: redetectPRs(changed, exerciseId, workout.startedAt, (id) => findExercise(id, customExercises)) });
      },

      correctSet: (workoutId, workoutExerciseId, setId, patch) => {
        const { workouts, customExercises } = get();
        const workout = workouts.find((w) => w.id === workoutId);
        const from = workout?.exercises.find((e) => e.id === workoutExerciseId);
        if (!workout || !from?.sets.some((s) => s.id === setId)) return;
        // What was logged has reps: without them it would count as not done.
        if (patch && !((patch.reps ?? 0) > 0)) return;
        const sets = patch ? from.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) : from.sets.filter((s) => s.id !== setId);
        const exercises = workout.exercises.flatMap((e) => (e !== from ? [e] : sets.length ? [{ ...e, sets }] : []));
        if (exercises.length === 0) return;
        const corrected = workouts.map((w) => (w === workout ? { ...w, exercises } : w));
        set({ workouts: redetectPRs(corrected, from.exerciseId, workout.startedAt, (id) => findExercise(id, customExercises)) });
      },

      logDay: (date, patch) => {
        if (isISODate(date)) set({ dayLogs: withDay(get().dayLogs, date, patch) });
      },

      deleteDay: (date) => set({ dayLogs: get().dayLogs.filter((d) => d.date !== date) }),

      updateSettings: (patch) => {
        const { settings, planState } = get();
        const next: Partial<Saved> = { settings: { ...settings, ...patch } };
        // The old field stays one more release; Court-Ready's start follows it.
        if (typeof patch.programStart === 'string') {
          next.planState = {
            ...planState,
            'court-ready': { ...planState['court-ready'], start: patch.programStart },
          };
        }
        set(next);
      },

      setPlanStart: (planId, startISO) => {
        const { settings, planState } = get();
        const next: Partial<Saved> = {
          planState: { ...planState, [planId]: { ...planState[planId], start: startISO } },
        };
        if (planId === 'court-ready') next.settings = { ...settings, programStart: startISO };
        set(next);
      },

      beginPlanDraft: (sourceId, copy) => {
        const { plans, planDraft } = get();
        if (planDraft) return false;
        if (sourceId === undefined) {
          set({ planDraft: newPlan(newPlanId()) });
          return true;
        }
        const source = plans.find((p) => p.id === sourceId);
        if (!source) return false;
        const draft = copy ? copyPlan(source, newPlanId()) : JSON.parse(JSON.stringify(source)) as Plan;
        set({ planDraft: draft });
        return true;
      },

      setPlanDraft: (plan) => {
        const { planDraft } = get();
        if (planDraft && plan.id === planDraft.id) set({ planDraft: plan });
      },

      discardPlanDraft: () => set({ planDraft: null }),

      savePlanDraft: () => {
        const { plans, planDraft } = get();
        if (!planDraft || validatePlan(planDraft).length) return false;
        const index = plans.findIndex((p) => p.id === planDraft.id);
        const updated = [...plans];
        if (index === -1) updated.push(planDraft);
        else updated[index] = planDraft;
        set({ plans: updated, planDraft: null });
        return true;
      },

      resetExamplePlan: (id) => {
        const { plans, planDraft } = get();
        const saved = plans.find((p) => p.id === id);
        if (!saved?.example) return false;
        const template = examplePlans().find((p) => p.example === saved.example);
        if (!template) return false;
        set({
          plans: plans.map((p) => p === saved ? { ...template, id } : p),
          planDraft: planDraft?.id === id ? null : planDraft,
        });
        return true;
      },

      activatePlan: (planId, start) => {
        const { settings, plans, activePlanId, planState } = get();
        const next = activatePlanData({ plans, activePlanId, planState }, planId, start, todayISO());
        if (!next) return false;
        // The old field follows Court-Ready's start (section 11: expand, then contract).
        set({
          activePlanId: next.activePlanId,
          planState: next.planState,
          settings: syncProgramStart(settings, next.planState),
        });
        return true;
      },

      deletePlan: (planId, useInstead) => {
        const { settings, plans, activePlanId, planState, planDraft } = get();
        const next = deletePlanData({ plans, activePlanId, planState }, planId, useInstead, todayISO());
        if (!next) return false;
        // Continuing Court-Ready in place of the deleted plan gives it a new start; the old field follows.
        set({
          ...next,
          planDraft: planDraft?.id === planId ? null : planDraft,
          settings: syncProgramStart(settings, next.planState),
        });
        return true;
      },

      restoreExamples: () => {
        const { plans, planState, settings } = get();
        const add = missingExamples(plans);
        if (add.length === 0) return 0;
        const next: Partial<Saved> = { plans: [...plans, ...add] };
        // Court-Ready comes back at the start the old field still holds. It is not the active plan
        // (it was missing), and without leftAtWeek it goes on from that start, as "Continue" does.
        const cr = planState['court-ready'];
        const start = settings.programStart;
        if (
          add.some((p) => p.id === 'court-ready') &&
          (!cr || typeof cr.start !== 'string') &&
          typeof start === 'string' &&
          isISODate(start)
        ) {
          next.planState = { ...planState, 'court-ready': { ...(cr ?? {}), start } };
        }
        set(next);
        return add.length;
      },

      exportData: () => {
        // Sport sessions travel inside `workouts`. Sessions in progress (gym or sport) are never exported.
        const { settings, workouts, dayLogs, plans, activePlanId, planState, customExercises } = get();
        const data: ExportData = {
          app: 'court-ready',
          version: DATA_VERSION,
          exportedAt: new Date().toISOString(),
          customExercises,
          settings,
          workouts,
          dayLogs,
          body: bodyEntries(dayLogs),
          plans,
          activePlanId,
          planState,
        };
        return JSON.stringify(data);
      },

      importData: (json, opts) => {
        try {
          const file = JSON.parse(json) as Partial<ExportData> & { state?: unknown };
          // Also the saved data itself, as the recovery page hands it out when it can't be opened.
          const data: Partial<ExportData> = file.app === undefined && file.state !== null && typeof file.state === 'object'
            ? { app: 'court-ready', version: file.version, ...file.state }
            : file;
          if (data.app !== 'court-ready' || !Array.isArray(data.workouts) || !(Array.isArray(data.dayLogs) || Array.isArray(data.body))) {
            return { ok: false, error: 'This doesn’t look like a Hybrid backup.' };
          }
          const version = typeof data.version === 'number' ? data.version : 1;
          if (isNewerData(version)) {
            return {
              ok: false,
              error: 'This backup comes from a newer version of the app. Update the app, then import it again.',
            };
          }
          const current = migrate(
            {
              settings: data.settings,
              workouts: data.workouts,
              body: data.body,
              dayLogs: data.dayLogs,
              plans: data.plans,
              customExercises: data.customExercises,
              activePlanId: data.activePlanId,
              planState: data.planState,
            },
            version,
          ) as unknown as Pick<Saved, 'settings' | 'workouts' | 'dayLogs' | 'body'> & {
            plans?: unknown;
            customExercises?: unknown;
            activePlanId?: unknown;
            planState?: unknown;
          };
          const customExercises = readCustomExercises(current.customExercises);
          if (!Array.isArray(current.customExercises) || current.customExercises.length !== customExercises.length) {
            return { ok: false, error: 'The custom exercise list in this backup could not be read.' };
          }
          // Import replaces the Library, but the current gym session stays on the phone. Retain the
          // definitions it still needs as archived entries if they are absent from this backup.
          const before = get();
          const activeIds = new Set(before.active?.exercises.map((exercise) => exercise.exerciseId));
          for (const ex of before.customExercises) {
            if (activeIds.has(ex.id) && !findExercise(ex.id, customExercises)) customExercises.push({ ...ex, archived: true });
          }
          // The phone now holds exactly what the file holds, so it counts as backed up when the file was made.
          const exportedAt = typeof data.exportedAt === 'string' ? Date.parse(data.exportedAt) : NaN;
          const settings: Settings = {
            ...defaultSettings(),
            ...current.settings,
            restByExercise: readRestByExercise(current.settings?.restByExercise),
            mealPresets: readMealPresets(current.settings?.mealPresets),
            lastExportAt: Number.isFinite(exportedAt) ? exportedAt : null,
          };
          // Broken plan data never refuses a file: it is made usable, and the workouts import.
          const planData = normalizePlanData(current, settings.programStart, todayISO());
          const workouts = [...readWorkouts(current.workouts)];
          if (opts?.check) return { ok: true, workouts: workouts.length };
          set({
            // A file whose old programStart differs from Court-Ready's start gets Court-Ready's.
            settings: syncProgramStart(settings, planData.planState),
            workouts: workouts.sort((a, b) => b.startedAt - a.startedAt),
            customExercises,
            planDraft: null,
            dayLogs: savedDays(current),
            ...planData,
          });
          return { ok: true, workouts: workouts.length };
        } catch {
          return { ok: false, error: 'Couldn’t read that text. Paste the whole export.' };
        }
      },

      keepCopy: (reason) => keepSafetyCopy(toSaved(get()), DATA_VERSION, reason),

      restoreSafetyCopy: async () => {
        const copy = await readSafetyCopy();
        if (!copy) return { ok: false, error: 'There is no earlier copy on this phone.' };
        const saved = migrate(copy.state, copy.version) as unknown as Partial<Saved>;
        if (!Array.isArray(saved.workouts) || !(Array.isArray(saved.dayLogs) || Array.isArray(saved.body))) {
          return { ok: false, error: 'The earlier copy can’t be read.' };
        }
        const settings: Settings = {
          ...defaultSettings(),
          ...saved.settings,
          restByExercise: readRestByExercise(saved.settings?.restByExercise),
          mealPresets: readMealPresets(saved.settings?.mealPresets),
        };
        // The plans as the upgrade made them from that copy: no plan change made since survives.
        const planData = normalizePlanData(saved, settings.programStart, todayISO());
        const workouts = readWorkouts(saved.workouts);
        // The two change places, so going back can be taken back. Not when nothing was opened: then the
        // store is empty, and the copy is the only thing left.
        if (useStore.persist.hasHydrated()) await get().keepCopy('restore');
        set({
          settings: syncProgramStart(settings, planData.planState),
          workouts,
          dayLogs: savedDays(saved),
          customExercises: readCustomExercises(saved.customExercises),
          planDraft: null,
          active: repairWorkout(saved.active),
          warmupChecked: isNumberList(saved.warmupChecked) ? saved.warmupChecked : [],
          cooldownChecked: isNumberList(saved.cooldownChecked) ? saved.cooldownChecked : [],
          activeSport: isActiveSportShaped(saved.activeSport) ? saved.activeSport : null,
          rest: null,
          ...planData,
        });
        return { ok: true, workouts: workouts.length };
      },

      resetAll: () =>
        set({
          ...defaultData(),
          workouts: [],
          active: null,
          warmupChecked: [],
          cooldownChecked: [],
          activeSport: null,
          dayLogs: [],
          rest: null,
        }),
    }),
    {
      name: STORE_KEY,
      version: DATA_VERSION,
      storage: createJSONStorage(() => appStorage),
      // Data that can't be opened stays where it is, and the app shows what can be done about it.
      onRehydrateStorage: () => (_state, error) => setStorageStatus({ loadFailed: error !== undefined }),
      // An app update that changes the data's shape arrives here once, with what the phone had saved.
      migrate: async (persisted, version) => {
        if (version < DATA_VERSION) await keepSafetyCopy(persisted, version);
        return migrate(persisted, version) as unknown as Saved;
      },
      // A setting added later gets its default instead of being missing from older saved data, and
      // saved plan data is made usable (see normalizePlanData), and the old programStart follows
      // Court-Ready's start. A sport session in progress this app can't carry on with is dropped.
      merge: (persisted, current) => {
        // `body` is only written: what the app knows about a day is in dayLogs.
        const { body, ...saved } = (persisted ?? {}) as Partial<Saved>;
        const isSaved = persisted != null && typeof persisted === 'object';
        const merged = { ...current.settings, ...saved.settings };
        merged.restByExercise = readRestByExercise(merged.restByExercise);
        merged.mealPresets = readMealPresets(merged.mealPresets);
        const planData = isSaved ? normalizePlanData(saved, merged.programStart, todayISO()) : pickPlanData(current);
        const settings = syncProgramStart(merged, planData.planState);
        const sport = isSaved
          ? {
              activeSport: isActiveSportShaped(saved.activeSport) ? saved.activeSport : null,
              cooldownChecked: isNumberList(saved.cooldownChecked) ? saved.cooldownChecked : [],
            }
          : { activeSport: current.activeSport, cooldownChecked: current.cooldownChecked };
        const customExercises = isSaved ? readCustomExercises(saved.customExercises) : current.customExercises;
        const draft = isSaved ? saved.planDraft : current.planDraft;
        const planDraft = isPlanShaped(draft) ? draft : null;
        const dayLogs = isSaved ? savedDays({ dayLogs: saved.dayLogs, body }) : current.dayLogs;
        // A record that misses something would break every screen that shows it.
        const gym = isSaved
          ? {
              workouts: readWorkouts(saved.workouts),
              active: repairWorkout(saved.active),
              warmupChecked: isNumberList(saved.warmupChecked) ? saved.warmupChecked : [],
            }
          : {};
        return { ...current, ...saved, ...gym, settings, ...planData, ...sport, customExercises, planDraft, dayLogs };
      },
      partialize: toSaved,
    },
  ),
);

const subscribeHydration = (onChange: () => void) => useStore.persist.onFinishHydration(onChange);
let opened = false;
// Stays true when the data is read again later (another window saved something): the screens stay open.
const isHydrated = () => (opened ||= useStore.persist.hasHydrated());

/** True once saved data has been loaded from the phone. */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribeHydration, isHydrated, isHydrated);
}
