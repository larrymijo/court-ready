// The daily check-in: reading saved days, changing one, and the averages the screens show.
import { addDaysISO, isISODate, parseISODate } from '@/lib/dates';
import { formatKg } from '@/lib/format';
import type { BodyEntry, DayLog, MealPreset } from '@/lib/types';

export const DAY_FIELDS = ['weight', 'waist', 'kcal', 'proteinG', 'steps', 'sleepMin', 'rested'] as const;
export type DayField = (typeof DAY_FIELDS)[number];
/** Changes to a day: null clears a field, a field that isn't mentioned stays. */
export type DayPatch = { [K in DayField]?: NonNullable<DayLog[K]> | null };

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Only whether it can be read. Odd numbers were typed by the owner once and are theirs to correct. */
function isReadable(field: DayField, value: unknown): boolean {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return false;
  return field !== 'rested' || (Number.isInteger(value) && value >= 1 && value <= 5);
}

const isEmpty = (log: DayLog) => DAY_FIELDS.every((f) => log[f] === undefined);
const byDate = (a: DayLog, b: DayLog) => (a.date < b.date ? -1 : 1);

/**
 * Saved days as the app uses them: one entry per date, oldest first, without values that can't be
 * read. Two entries for one date are joined, the later one first. Fields it doesn't know are kept.
 */
export function readDayLogs(value: unknown): DayLog[] {
  if (!Array.isArray(value)) return [];
  const days = new Map<string, DayLog>();
  for (const entry of value) {
    if (!isObject(entry) || typeof entry.date !== 'string' || !isISODate(entry.date)) continue;
    const log = { ...days.get(entry.date), ...entry } as unknown as Record<string, unknown>;
    for (const field of DAY_FIELDS) {
      if (isReadable(field, log[field])) continue;
      const before = days.get(entry.date)?.[field];
      if (before === undefined) delete log[field];
      else log[field] = before;
    }
    days.set(entry.date, log as unknown as DayLog);
  }
  return [...days.values()].filter((log) => !isEmpty(log)).sort(byDate);
}

/** The days with one of them changed. A day left without any value is removed. */
export function withDay(logs: readonly DayLog[], date: string, patch: DayPatch): DayLog[] {
  const next: DayLog = { ...logs.find((d) => d.date === date), date };
  for (const field of DAY_FIELDS) {
    const value = patch[field];
    if (value === null) delete next[field];
    else if (value !== undefined) (next as unknown as Record<DayField, number>)[field] = value;
  }
  const others = logs.filter((d) => d.date !== date);
  return isEmpty(next) ? others : [...others, next].sort(byDate);
}

/** The weigh-ins as versions before 8 saved them, for the `body` field that is kept for one release. */
export function bodyEntries(logs: readonly DayLog[]): BodyEntry[] {
  return logs
    .filter((d) => d.weight !== undefined || d.waist !== undefined)
    .map(({ date, weight, waist }) => ({
      date,
      ...(weight !== undefined ? { weight } : {}),
      ...(waist !== undefined ? { waist } : {}),
    }));
}

/** Saved meals as the app uses them: with a name and at least one number. */
export function readMealPresets(value: unknown): MealPreset[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((entry): MealPreset[] => {
    if (!isObject(entry) || typeof entry.id !== 'string' || seen.has(entry.id)) return [];
    const name = typeof entry.name === 'string' ? entry.name.trim() : '';
    const kcal = isReadable('kcal', entry.kcal) ? (entry.kcal as number) : undefined;
    const proteinG = isReadable('proteinG', entry.proteinG) ? (entry.proteinG as number) : undefined;
    if (!name || (kcal === undefined && proteinG === undefined)) return [];
    seen.add(entry.id);
    return [{ id: entry.id, name, ...(kcal !== undefined ? { kcal } : {}), ...(proteinG !== undefined ? { proteinG } : {}) }];
  });
}

/** What can be typed. Checked on what is entered now, not on days saved before. */
const LIMITS: Record<Exclude<DayField, 'rested'>, { min: number; max: number; name: string; unit: string }> = {
  weight: { min: 30, max: 250, name: 'Weight', unit: ' kg' },
  waist: { min: 40, max: 200, name: 'Waist', unit: ' cm' },
  kcal: { min: 0, max: 15_000, name: 'Calories', unit: ' kcal' },
  proteinG: { min: 0, max: 600, name: 'Protein', unit: ' g' },
  steps: { min: 0, max: 100_000, name: 'Steps', unit: '' },
  sleepMin: { min: 0, max: 24 * 60, name: 'Sleep', unit: '' },
};

/** What is wrong with a changed day, in words; null when it can be saved. */
export function dayPatchError(patch: DayPatch): string | null {
  for (const field of DAY_FIELDS) {
    const value = patch[field];
    if (field === 'rested' || value == null) continue;
    const { min, max, name, unit } = LIMITS[field];
    if (value >= min && value <= max) continue;
    if (field === 'sleepMin') return 'Sleep must be 24 hours or less.';
    return `${name} must be from ${min} to ${max.toLocaleString('en-US')}${unit}.`;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Averages

export interface DayAverage {
  value: number;
  /** Days in the window that have the value. */
  count: number;
}

/** The average of a field over the `days` days that end on `end` (included). Null when no day has it. */
export function averageOf(logs: readonly DayLog[], field: DayField, end: string, days = 7): DayAverage | null {
  const start = addDaysISO(end, 1 - days);
  const values = logs.flatMap((d) => (d.date >= start && d.date <= end && d[field] !== undefined ? [d[field]] : []));
  return values.length ? { value: values.reduce((a, b) => a + b, 0) / values.length, count: values.length } : null;
}

/** The last day up to and including `date` that has the field. */
export function lastWith(logs: readonly DayLog[], field: DayField, date: string): DayLog | undefined {
  for (let i = logs.length - 1; i >= 0; i--) {
    if (logs[i].date <= date && logs[i][field] !== undefined) return logs[i];
  }
  return undefined;
}

export interface WeightPoint {
  date: string;
  weight: number;
  /** Average of the seven days that end on this one. */
  average: number;
}

/** Every weigh-in with its 7-day average, oldest first. */
export function weightSeries(logs: readonly DayLog[]): WeightPoint[] {
  const weighed = logs.filter((d) => d.weight !== undefined);
  let from = 0;
  return weighed.map((d, i) => {
    const start = addDaysISO(d.date, -6);
    while (weighed[from].date < start) from++;
    const window = weighed.slice(from, i + 1);
    return { date: d.date, weight: d.weight!, average: window.reduce((sum, x) => sum + x.weight!, 0) / window.length };
  });
}

export interface WeightRate {
  /** Change of the 7-day average in a week, in kg. */
  kg: number;
  /** The same as a part of the body weight, in %. */
  pct: number;
}

/**
 * How fast the weight changes: the 7-day average now against the one a week earlier. Null without a
 * weigh-in in both weeks, so it never talks about a trend that has gone stale.
 */
export function weightRate(logs: readonly DayLog[], today: string): WeightRate | null {
  const now = averageOf(logs, 'weight', today);
  const before = averageOf(logs, 'weight', addDaysISO(today, -7));
  if (!now || !before || before.value <= 0) return null;
  const kg = now.value - before.value;
  return { kg, pct: (kg / before.value) * 100 };
}

export interface WeightChange {
  kg: number;
  /** The first day of the comparison. */
  from: string;
  /** The period had weigh-ins from (about) its start on. Otherwise it began with the first one. */
  whole: boolean;
}

/**
 * How much the 7-day average changed over some days, from the first weigh-in to the last. When that
 * first one stands alone it says little, so its whole week counts, and the change waits for the week
 * after. Null without two weigh-ins to compare.
 */
export function weightChange(logs: readonly DayLog[], range: { from: string; to: string }): WeightChange | null {
  const first = logs.find((d) => d.weight !== undefined && d.date >= range.from && d.date <= range.to);
  const last = lastWith(logs, 'weight', range.to);
  if (!first || !last) return null;
  const firstWeek = addDaysISO(first.date, 6);
  const alone = averageOf(logs, 'weight', first.date)!.count === 1;
  if (last.date <= (alone ? firstWeek : first.date)) return null;
  const start = averageOf(logs, 'weight', alone ? firstWeek : first.date)!;
  const end = averageOf(logs, 'weight', last.date)!;
  return { kg: end.value - start.value, from: first.date, whole: first.date <= addDaysISO(range.from, 6) };
}

// ---------------------------------------------------------------------------------------------
// Text

/** 440 → "7 h 20", 425 → "7 h 05". */
export function formatSleep(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const m = total % 60;
  return `${Math.floor(total / 60)} h ${m < 10 ? '0' : ''}${m}`;
}

/** 6412.4 → "6,412". */
export function formatCount(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

/** A kg value with one decimal at most: 79.38 → "79.4". */
export function formatWeight(kg: number): string {
  return formatKg(Math.round(kg * 10) / 10);
}

/** What a meal adds: "480 kcal · 38 g protein". */
export function mealText(meal: Pick<MealPreset, 'kcal' | 'proteinG'>): string {
  return [
    meal.kcal !== undefined ? `${formatCount(meal.kcal)} kcal` : '',
    meal.proteinG !== undefined ? `${formatCount(meal.proteinG)} g protein` : '',
  ].filter(Boolean).join(' · ');
}

/** What was logged on a day, in one line: "79.4 kg · 7 h 20 · 1,640 kcal · 120 g protein · 6,412 steps". */
export function dayLine(log: DayLog): string {
  return [
    log.weight !== undefined ? `${formatKg(log.weight)} kg` : '',
    log.waist !== undefined ? `waist ${formatKg(log.waist)} cm` : '',
    log.sleepMin !== undefined ? formatSleep(log.sleepMin) : '',
    log.rested !== undefined ? `rested ${log.rested}/5` : '',
    log.kcal !== undefined ? `${formatCount(log.kcal)} kcal` : '',
    log.proteinG !== undefined ? `${formatCount(log.proteinG)} g protein` : '',
    log.steps !== undefined ? `${formatCount(log.steps)} steps` : '',
  ].filter(Boolean).join(' · ');
}

/** A date as a point on a chart's time axis. */
export const chartTime = (date: string): number => parseISODate(date).getTime();
