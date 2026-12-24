// The period every Progress view shares: the days it covers, and what they are compared with.
import { addDaysISO, daysBetween, isoFromTimestamp, mondayOfISO, parseISODate, weekdayIndex } from '@/lib/dates';
import { formatDate, formatShortDate } from '@/lib/format';
import { planWeekView } from '@/lib/planView';
import type { Plan, PlanState, Workout } from '@/lib/types';

export type PeriodId = 'week' | '4w' | '12w' | 'plan' | 'all';

/** Days from and to, both included (YYYY-MM-DD). */
export interface DayRange {
  from: string;
  to: string;
}

export interface Period extends DayRange {
  id: PeriodId;
  /** What it is called: "4 weeks". */
  label: string;
  /** The days in words: "16 Nov to today". */
  range: string;
  /** What a number per week is divided by: whole training time, from the first session on, never under 1. */
  weeks: number;
  /** As many days just before it. Only for 4 and 12 weeks, and only when there was training to compare with. */
  before: DayRange | null;
  /** Today's planned session is still to come: today is not a full day yet. */
  open: boolean;
}

export const DEFAULT_PERIOD: PeriodId = '4w';

const LABEL: Record<PeriodId, string> = { week: 'This week', '4w': '4 weeks', '12w': '12 weeks', plan: 'This plan', all: 'All time' };

export const inRange = (day: string, r: DayRange): boolean => day >= r.from && day <= r.to;

/** The day a session was started on, as every other number of the app dates it. */
export const sessionDay = (w: Pick<Workout, 'startedAt'>): string => isoFromTimestamp(w.startedAt);

/** So long ago that the day needs its year. */
export const isLongAgo = (day: string, today: string): boolean => daysBetween(day, today) > 330;

/** "3 Aug", with the year once it is long ago: "3 Aug 2025". */
export function dayText(day: string, today: string): string {
  const text = formatShortDate(parseISODate(day).getTime());
  return isLongAgo(day, today) ? `${text} ${day.slice(0, 4)}` : text;
}

/** The day of the first finished session, or null. */
export function firstSessionDay(workouts: readonly Workout[]): string | null {
  let first = Infinity;
  for (const w of workouts) if (w.finishedAt && w.startedAt < first) first = w.startedAt;
  return Number.isFinite(first) ? isoFromTimestamp(first) : null;
}

/** Whether the plan has a session for today that isn't done, and nothing else was finished today either. */
function isOpenToday(today: string, workouts: readonly Workout[], plan?: Plan, state?: PlanState): boolean {
  if (!plan || !state || typeof state.start !== 'string' || state.start > today) return false;
  if (workouts.some((w) => w.finishedAt && sessionDay(w) === today)) return false;
  const day = planWeekView(plan, state, workouts, today).days[weekdayIndex(parseISODate(today))];
  return day.sessions.some((s) => !s.optional && !s.done);
}

/**
 * The periods to choose from, in the order they are listed. "4 weeks" holds 28 days with today. While
 * today's planned session is still to come it starts a day earlier, so the numbers don't drop in the
 * morning and come back at night. "This plan" is left out until the plan has started.
 */
export function periodOptions(input: {
  today: string;
  workouts: readonly Workout[];
  plan?: Plan;
  state?: PlanState;
}): Period[] {
  const { today, workouts, plan, state } = input;
  const first = firstSessionDay(workouts);
  const open = isOpenToday(today, workouts, plan, state);

  /** Weeks from `day` on; time before the first session was no training time. */
  const weeksSince = (day: string): number => {
    const start = first && first > day ? first : day;
    return Math.max(1, (daysBetween(start, today) + (open ? 0 : 1)) / 7);
  };
  const rolling = (id: '4w' | '12w', weeks: number): Period => {
    const days = weeks * 7;
    const from = addDaysISO(today, open ? -days : 1 - days);
    const before = { from: addDaysISO(from, -days), to: addDaysISO(from, -1) };
    return {
      id,
      label: LABEL[id],
      range: `${dayText(from, today)} to today`,
      from,
      to: today,
      weeks: weeksSince(from),
      // Compared only with a stretch that was trained from (about) its first week on.
      before: first && first <= addDaysISO(before.from, 6) ? before : null,
      open,
    };
  };

  const monday = mondayOfISO(today);
  const out: Period[] = [
    {
      id: 'week',
      label: LABEL.week,
      range: monday === today ? 'today, Monday' : `${formatDate(parseISODate(monday).getTime())} to today`,
      from: monday,
      to: today,
      weeks: 1,
      before: null,
      open,
    },
    rolling('4w', 4),
    rolling('12w', 12),
  ];
  if (plan && state && typeof state.start === 'string' && state.start <= today) {
    out.push({
      id: 'plan',
      label: LABEL.plan,
      range: `${plan.name}, since ${dayText(state.start, today)}`,
      from: state.start,
      to: today,
      weeks: weeksSince(state.start),
      before: null,
      open,
    });
  }
  out.push({
    id: 'all',
    label: LABEL.all,
    range: first ? `since your first session, ${dayText(first, today)}` : 'from your first session on',
    from: first ?? today,
    to: today,
    weeks: weeksSince(first ?? today),
    before: null,
    open,
  });
  return out;
}

/** The chosen period; 4 weeks when it isn't there (any more). */
export function pickPeriod(options: readonly Period[], id: PeriodId): Period {
  return options.find((p) => p.id === id) ?? options.find((p) => p.id === DEFAULT_PERIOD) ?? options[0];
}

/** How a period is named after a number: "in 4 weeks", "since 12 Oct", "this week". */
export function periodSpan(period: Period, word: 'in' | 'over' = 'in'): string {
  if (period.id === 'week') return 'this week';
  if (period.id === '4w' || period.id === '12w') return `${word} ${period.label}`;
  return `since ${dayText(period.from, period.to)}`;
}

/** The days before a period as a period of its own, to work out the same numbers for them. */
export function periodBefore(period: Period): Period | null {
  return period.before ? { ...period, ...period.before, before: null, open: false } : null;
}
