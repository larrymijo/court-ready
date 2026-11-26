import { CHECKLISTS, checklist } from '@/data/checklists';
import { DAY_LONG, DAY_SHORT } from '@/data/schedule';
import { planFeedback, setSessionOptional, suggestChecklists, updateGymWorkout, validatePlan, type PlanProblem } from '@/lib/planEdit';
import { findSportSession, resolveSession } from '@/lib/plans';
import type { ExerciseDef, Plan, RoutineItem } from '@/lib/types';

type FindExercise = (id: string) => ExerciseDef | undefined;
type SessionKind = 'gym' | 'sport';

export function editorDay(raw: string | undefined): number {
  return raw && /^[0-6]$/.test(raw) ? Number(raw) : -1;
}

export function editorWeek(plan: Plan) {
  return DAY_LONG.map((name, day) => ({
    day, name, short: DAY_SHORT[day],
    sessions: (plan.week[day]?.sessions ?? []).map(({ ref, optional }) => {
      const resolved = resolveSession(plan, ref);
      const item = resolved?.kind === 'gym' ? resolved.workout : resolved?.session;
      const workoutOptional = resolved?.kind === 'gym' && !!resolved.workout.optional;
      return {
        ref, name: item?.name || 'Untitled session', minutes: item?.minutes ?? 0,
        optional: !!optional || workoutOptional,
      };
    }),
  }));
}

export function setEditorSessionOptional(plan: Plan, day: number, index: number, optional: boolean): Plan {
  const ref = plan.week[day]?.sessions[index]?.ref;
  const resolved = ref && resolveSession(plan, ref);
  if (optional || resolved?.kind !== 'gym' || !resolved.workout.optional) {
    return setSessionOptional(plan, day, index, optional);
  }
  // Older plans can mark a workout optional everywhere. Keep all its other occurrences optional.
  const workoutId = resolved.workout.id;
  let updated = updateGymWorkout(plan, workoutId, { optional: false });
  plan.week.forEach(({ sessions }, weekday) => sessions.forEach((entry, at) => {
    if (entry.ref.kind === 'gym' && entry.ref.workoutId === workoutId) {
      updated = setSessionOptional(updated, weekday, at, weekday !== day || at !== index);
    }
  }));
  return updated;
}

export function editorTotals(plan: Plan, find: FindExercise, week = editorWeek(plan)) {
  const { sessions, minutesPerDay, muscleSets, warnings } = planFeedback(plan, find);
  const optionalMinutes = week.flatMap((day) => day.sessions)
    .reduce((sum, session) => sum + (session.optional ? session.minutes : 0), 0);
  const minutes = minutesPerDay.reduce((sum, time) => sum + time, 0) - optionalMinutes;
  const muscles = Object.entries(muscleSets)
    .sort(([, a], [, b]) => b - a)
    .map(([key, sets]) => ({ label: key[0].toUpperCase() + key.slice(1), sets }));
  return {
    lines: [
      { label: 'Gym sessions', value: String(sessions.gym) },
      { label: 'Sport sessions', value: String(sessions.sport) },
      ...(sessions.optional ? [{ label: 'Optional sessions', value: String(sessions.optional) }] : []),
      { label: 'Planned time', value: `${Math.floor(minutes / 60)}h ${minutes % 60}m` },
    ],
    muscles,
    hasOptional: sessions.optional > 0,
    warnings: warnings.map(({ day, sessionId }) =>
      `${DAY_LONG[day]} trains legs before ${findSportSession(plan, sessionId)?.name || 'sport'}.`),
  };
}

const PROBLEM_TEXT: Record<PlanProblem, string> = {
  emptyName: 'Give the plan a name in Plan options.',
  nameTooLong: 'Use 40 characters or fewer for the plan name in Plan options.',
  invalidWeekLength: 'The week needs seven days.',
  invalidSessionReference: 'Remove the missing session from the schedule.',
  duplicateWorkoutId: 'This plan has duplicate gym workouts.',
  duplicateSportSessionId: 'This plan has duplicate sport sessions.',
  duplicateItemKey: 'Remove the duplicate exercise from its workout.',
  invalidLighterWeek: 'Choose Off or every 4 to 8 weeks in Plan options.',
  invalidSets: 'Each exercise needs at least one set.',
  invalidReps: 'Maximum reps must be at least the minimum reps.',
};

export function editorSaveProblem(plan: Plan): string | undefined {
  const [problem] = validatePlan(plan);
  if (problem) return PROBLEM_TEXT[problem];
  const sessions = plan.week.flatMap((day) => day.sessions);
  if (!sessions.length) return 'Add at least one session to the week.';
  for (const { ref } of sessions) {
    const resolved = resolveSession(plan, ref);
    const item = resolved?.kind === 'gym' ? resolved.workout : resolved?.session;
    if (!item?.name.trim()) return 'Give each session a name.';
    if (resolved?.kind === 'gym' && !resolved.workout.items.length) return `Add an exercise to ${item.name}.`;
  }
}

export function checklistChoices(session: SessionKind, kind: 'warmup' | 'cooldown', suggested: string) {
  return [
    { value: '', label: `Suggested · ${checklist(suggested)?.title ?? ''}` },
    ...CHECKLISTS.filter((entry) => entry.kind === kind &&
      (kind !== 'warmup' || session === 'sport' || ['upper', 'lower'].includes(entry.id)))
      .map(({ id, title }) => ({ value: id, label: title })),
  ];
}

/** Empty checklist IDs mean “Suggested” while editing. Save the resolved IDs for the workout flow. */
export function resolveDraftChecklists(draft: Plan, find: FindExercise): Plan {
  return draft.workouts.reduce((plan, workout) => {
    if (workout.warmup !== '' && workout.cooldown !== '') return plan;
    const suggested = suggestChecklists(workout, find);
    return updateGymWorkout(plan, workout.id, {
      warmup: workout.warmup === '' ? suggested.warmup : workout.warmup,
      cooldown: workout.cooldown === '' ? suggested.cooldown : workout.cooldown,
    });
  }, draft);
}

export function fieldNumber(text: string): number | undefined {
  const normalized = text.trim().replace(',', '.');
  if (!/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(normalized)) return undefined;
  const number = Number(normalized);
  return Number.isFinite(number) ? number : undefined;
}

type RepKey = 'repsMin' | 'repsMax';
export type RepEdits = Partial<Record<RepKey, number | undefined>>;

export function exerciseRepValue(item: RoutineItem, edits: RepEdits, key: RepKey): number | undefined {
  return key in edits ? edits[key] : item[key];
}

export function exerciseRepPatch(item: RoutineItem, edits: RepEdits): Pick<RoutineItem, RepKey> | undefined {
  const repsMin = exerciseRepValue(item, edits, 'repsMin');
  const repsMax = exerciseRepValue(item, edits, 'repsMax');
  if (repsMin !== undefined && repsMax !== undefined && repsMin <= repsMax) return { repsMin, repsMax };
}
