// What "Add a past workout" starts with: the workout that is most likely missing, and when it was.
import { addDaysISO, isoFromTimestamp, parseISODate, weekdayIndex } from '@/lib/dates';
import { daySessions, plannedGymWorkouts, recordKind } from '@/lib/plans';
import type { Plan, Workout } from '@/lib/types';

export interface PastGuess {
  startedAt: number;
  minutes: number;
  /** Missing for a plan without gym workouts. */
  workoutId?: string;
}

const DEFAULT_HOUR = 18;
const DEFAULT_MINUTES = 60;

/**
 * The last planned gym day of the past week without that workout; when none was missed, yesterday. The
 * time of day and the length are those of the last time the workout was done.
 */
export function guessPastWorkout(plan: Plan, workouts: readonly Workout[], today: string): PastGuess {
  const gym = workouts.filter((w) => recordKind(w) === 'gym');
  const doneOn = (id: string, day: string) => gym.some((w) => w.planId === plan.id && w.sessionId === id && isoFromTimestamp(w.startedAt) === day);
  let date = addDaysISO(today, -1);
  let workoutId = plannedGymWorkouts(plan)[0]?.id;
  for (let n = 1; n <= 7; n++) {
    const day = addDaysISO(today, -n);
    const missed = daySessions(plan, weekdayIndex(parseISODate(day))).find((s) => s.kind === 'gym' && !s.optional && !doneOn(s.workout.id, day));
    if (missed?.kind === 'gym') {
      date = day;
      workoutId = missed.workout.id;
      break;
    }
  }
  const before = gym.find((w) => w.sessionId === workoutId && w.planId === plan.id) ?? gym[0];
  const at = before ? new Date(before.startedAt) : null;
  const minutes = before?.finishedAt ? Math.round((before.finishedAt - before.startedAt) / 300_000) * 5 : 0;
  const start = parseISODate(date);
  start.setHours(at ? at.getHours() : DEFAULT_HOUR, at ? Math.round(at.getMinutes() / 5) * 5 : 0, 0, 0);
  return {
    startedAt: start.getTime(),
    minutes: minutes >= 15 && minutes <= 180 ? minutes : (plan.workouts.find((w) => w.id === workoutId)?.minutes ?? DEFAULT_MINUTES),
    ...(workoutId ? { workoutId } : {}),
  };
}
