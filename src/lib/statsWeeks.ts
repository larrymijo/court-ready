// The weeks of a period, day by day: what was trained, and what the plan had planned.
import { addDaysISO, mondayOfISO, parseISODate } from '@/lib/dates';
import { formatShortDate } from '@/lib/format';
import { planPosition, recordKind } from '@/lib/plans';
import { planWeekView } from '@/lib/planView';
import { firstSessionDay, inRange, sessionDay, type Period } from '@/lib/statsPeriod';
import type { GymWorkout, PhaseId, Plan, PlanState, Workout } from '@/lib/types';

export interface KindCount {
  gym: number;
  sport: number;
}

export interface DayMark {
  date: string;
  /** Inside the period. The days before it stay empty. */
  inside: boolean;
  /** After today. */
  ahead: boolean;
  /** Trained that day. */
  gym: boolean;
  sport: boolean;
  /** Planned for that day, the day is over, and it was not done on any day of its week. */
  missed: boolean;
  /** Today or later this week: what is planned and still open. */
  open: { gym: boolean; sport: boolean };
}

export interface TrainingWeek {
  monday: string;
  days: DayMark[];
  /** The plan in use now was in use that week, so there is something to compare with. */
  covered: boolean;
  /** Week inside the plan; null before its start. */
  planWeek: number | null;
  /** The plan's phase that week, when it was in use. */
  phase: PhaseId | null;
  /** A lighter week of the plan. */
  lighter: boolean;
  /** The plan's sessions that count so far (optional ones never do), and how many of those are done. */
  planned: KindCount;
  done: KindCount;
  /** Everything trained in the period that week. */
  trained: KindCount;
  /** What of that came on top of the plan's sessions. */
  extra: KindCount;
  /** The planned gym workouts among `planned`, to add up what they prescribe. */
  workouts: { workout: GymWorkout; phase: PhaseId }[];
}

const none = (): KindCount => ({ gym: 0, sport: 0 });

export const sumCounts = (list: readonly KindCount[]): KindCount =>
  list.reduce((a, b) => ({ gym: a.gym + b.gym, sport: a.sport + b.sport }), none());

/**
 * Whether the plan was the one in use in a week. Its own sessions say so best: they still do after its
 * start was moved. Without any, it counts from its start on, unless that was another plan's week.
 */
export function planInUse(plan: Plan, state: PlanState | undefined, monday: string, sessions: readonly Workout[]): boolean {
  if (sessions.some((w) => w.planId === plan.id)) return true;
  if (!state || typeof state.start !== 'string' || monday < mondayOfISO(state.start)) return false;
  return !sessions.some((w) => w.planId);
}

/**
 * The weeks from the first to the last day of a period, Monday first. A planned session counts from
 * the day after it was planned, or as soon as it is done (on any day of that week); in "This week"
 * the whole week counts, as on Today. What was planned before the first session ever doesn't count: the
 * app wasn't there yet. The plan is taken as it is now, as earlier versions aren't kept, but a week's
 * phase is the one its sessions were done in. `today` is only given for a period that ended before it.
 */
export function trainingWeeks(input: {
  period: Period;
  workouts: readonly Workout[];
  plan?: Plan;
  state?: PlanState;
  today?: string;
}): TrainingWeek[] {
  const { period, workouts, plan, state, today = period.to } = input;
  const firstMonday = mondayOfISO(period.from);
  const firstDay = firstSessionDay(workouts);
  const byWeek = new Map<string, Workout[]>();
  for (const w of workouts) {
    if (!w.finishedAt) continue;
    const day = sessionDay(w);
    if (day < firstMonday || day > period.to) continue;
    const monday = mondayOfISO(day);
    const list = byWeek.get(monday);
    if (list) list.push(w);
    else byWeek.set(monday, [w]);
  }

  const out: TrainingWeek[] = [];
  for (let monday = firstMonday; monday <= period.to; monday = addDaysISO(monday, 7)) {
    const sessions = byWeek.get(monday) ?? [];
    const covered = !!plan && planInUse(plan, state, monday, sessions) && !(firstDay && addDaysISO(monday, 6) < firstDay);
    const view = covered ? planWeekView(plan!, state, sessions, monday) : null;
    const recorded = sessions.find((w) => w.planId === plan?.id && w.phase && w.week);
    const started = plan && state && typeof state.start === 'string' && monday >= mondayOfISO(state.start);
    const position = started ? planPosition(plan, state, monday) : null;
    const phase = recorded?.phase ?? position?.phase ?? 'build';
    const week: TrainingWeek = {
      monday,
      days: [],
      covered,
      planWeek: recorded?.week ?? position?.week ?? null,
      phase: covered ? phase : null,
      lighter: covered && phase === 'deload',
      planned: none(),
      done: none(),
      trained: none(),
      extra: none(),
      workouts: [],
    };
    const planDone = none();

    for (let d = 0; d < 7; d++) {
      const date = addDaysISO(monday, d);
      const inside = inRange(date, period);
      const mark: DayMark = { date, inside, ahead: date > today, gym: false, sport: false, missed: false, open: { gym: false, sport: false } };
      if (inside) {
        for (const w of sessions) {
          if (sessionDay(w) !== date) continue;
          mark[recordKind(w)] = true;
          week.trained[recordKind(w)]++;
        }
      }
      for (const s of view?.days[d].sessions ?? []) {
        if (s.optional) continue;
        const doneOn = s.done && s.doneOnWeekday != null ? addDaysISO(monday, s.doneOnWeekday) : null;
        const doneInside = doneOn !== null && inRange(doneOn, period);
        const over = inside && date < today && !(firstDay && date < firstDay);
        if (doneInside) planDone[s.kind]++;
        if (!s.done && date >= today) mark.open[s.kind] = true;
        if (!s.done && over) mark.missed = true;
        if (!(period.id === 'week' || doneInside || over || (inside && s.done))) continue;
        week.planned[s.kind]++;
        if (s.done) week.done[s.kind]++;
        if (s.kind === 'gym') {
          const workout = plan!.workouts.find((w) => w.id === s.id);
          if (workout) week.workouts.push({ workout, phase });
        }
      }
      week.days.push(mark);
    }
    week.extra = { gym: week.trained.gym - planDone.gym, sport: week.trained.sport - planDone.sport };
    out.push(week);
  }
  return out;
}

/** The weeks added up. */
export interface SessionTotals {
  planned: KindCount;
  done: KindCount;
  trained: KindCount;
  extra: KindCount;
}

export function sessionTotals(weeks: readonly TrainingWeek[]): SessionTotals {
  return {
    planned: sumCounts(weeks.map((w) => w.planned)),
    done: sumCounts(weeks.map((w) => w.done)),
    trained: sumCounts(weeks.map((w) => w.trained)),
    extra: sumCounts(weeks.map((w) => w.extra)),
  };
}

/**
 * What stands under each week in a chart: the week of the plan in "This plan", its Monday when there are
 * few weeks, and otherwise the month where a new one begins.
 */
export function weekLabels(weeks: readonly TrainingWeek[], period: Pick<Period, 'id'>): string[] {
  const text = (day: string) => formatShortDate(parseISODate(day).getTime());
  if (period.id === 'plan') return weeks.map((w) => (w.planWeek === null ? '' : String(w.planWeek)));
  if (weeks.length <= 5) return weeks.map((w) => text(w.monday));
  return weeks.map((w, i) => (i === 0 || w.monday.slice(0, 7) !== weeks[i - 1].monday.slice(0, 7) ? text(w.monday).split(' ')[1] : ''));
}

/** The part of a period in which the plan was in use, to hold what was done against what it asked for. */
export interface PlanComparison {
  has: (day: string) => boolean;
  /** Its length, for numbers per week. */
  weeks: number;
  /** The plan was in use from the first day (or the first session) to the last. */
  whole: boolean;
}

/**
 * Null when the plan was in use for less than three quarters of the period: then its numbers would be
 * held against training that followed something else. Days before the first session don't matter.
 */
export function planComparison(weeks: readonly TrainingWeek[], period: Period, firstDay: string | null): PlanComparison | null {
  if (!firstDay || !weeks.some((w) => w.planned.gym + w.planned.sport > 0)) return null;
  const covered = new Set<string>();
  let uncovered = 0;
  for (const w of weeks) {
    for (const d of w.days) {
      if (!d.inside || d.date < firstDay) continue;
      if (w.covered) covered.add(d.date);
      else uncovered++;
    }
  }
  if (covered.size === 0 || uncovered * 3 > covered.size) return null;
  const whole = uncovered === 0;
  const days = covered.size - (period.open && covered.has(period.to) ? 1 : 0);
  return { has: (day) => covered.has(day), weeks: whole ? period.weeks : Math.max(1, days / 7), whole };
}
