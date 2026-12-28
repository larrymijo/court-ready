import { addDaysISO } from '@/lib/dates';
import { averageOf, lastWith } from '@/lib/dayLog';
import { formatKg } from '@/lib/format';
import type { DayLog } from '@/lib/types';

export interface Advice {
  tone: 'ok' | 'warn' | 'info';
  title: string;
  detail: string;
  change: number;
}

/** The guide asks for 3 to 7 weigh-ins a week. With fewer, one heavy morning decides the average. */
const MIN_WEIGH_INS = 3;
/** Less than this in a week is no real loss. */
const FLAT_KG = 0.3;
/** Only after this many flat weeks the food changes. */
const FLAT_WEEKS = 3;
/** A waist older than this says nothing about now. The guide asks for one every two weeks. */
const WAIST_VALID_DAYS = 21;
/** A tape can't tell less than this. */
const WAIST_STEP_CM = 0.5;

/** Whether the last waist is smaller than the one before it, on the guide's two-week rhythm. */
function waistGoesDown(logs: readonly DayLog[], today: string): boolean {
  const last = lastWith(logs, 'waist', today);
  if (!last || last.date < addDaysISO(today, -WAIST_VALID_DAYS)) return false;
  const before = lastWith(logs, 'waist', addDaysISO(last.date, -1));
  return before !== undefined && before.waist! - last.waist! >= WAIST_STEP_CM - 1e-9;
}

/** The average of the week that ends on `day`, when it has enough weigh-ins to go by. */
function weekWeight(logs: readonly DayLog[], day: string): number | null {
  const week = averageOf(logs, 'weight', day);
  return week && week.count >= MIN_WEIGH_INS ? week.value : null;
}

const upOrDown = (kg: number) => (kg > 0 ? `Up ${formatKg(kg)} kg` : `Down ${formatKg(-kg)} kg`);

/**
 * The food plan's weekly check-in: what the change of the 7-day average against a week earlier
 * means, and what to do. Eating less is only suggested after three flat weeks, as in the guide's
 * "Track progress": one week is mostly water. Null without a weigh-in in both weeks.
 */
export function weeklyAdvice(logs: readonly DayLog[], today: string): Advice | null {
  if (!averageOf(logs, 'weight', today) || !averageOf(logs, 'weight', addDaysISO(today, -7))) return null;
  const now = weekWeight(logs, today);
  const before = weekWeight(logs, addDaysISO(today, -7));
  if (now === null || before === null) {
    return { tone: 'info', title: 'Weigh in more often', detail: `${MIN_WEIGH_INS} mornings a week make the average worth reading.`, change: 0 };
  }
  const change = Math.round((now - before) * 10) / 10;

  if (change <= -1) {
    return {
      tone: 'warn',
      title: `${upOrDown(change)} in a week`,
      detail: 'That’s fast. If you feel flat in games, add 150–200 kcal a day: an extra banana and a knäckebröd.',
      change,
    };
  }
  if (change <= -0.5) return { tone: 'ok', title: `${upOrDown(change)} in a week`, detail: 'Perfect: change nothing.', change };
  if (change <= -FLAT_KG) {
    return { tone: 'ok', title: `${upOrDown(change)} in a week`, detail: 'On track. Keep your steps up and keep going.', change };
  }
  if (waistGoesDown(logs, today)) {
    return { tone: 'ok', title: 'Same weight, smaller waist', detail: 'You’re losing fat and gaining muscle: keep going.', change };
  }

  const start = weekWeight(logs, addDaysISO(today, -7 * FLAT_WEEKS));
  const total = start === null ? null : Math.round((now - start) * 10) / 10;
  if (total !== null && total > -FLAT_KG * FLAT_WEEKS) {
    return {
      tone: 'warn',
      title: Math.abs(total) < 0.1 ? `Same weight for ${FLAT_WEEKS} weeks` : `${total < 0 ? `Down only ${formatKg(-total)} kg` : upOrDown(total)} in ${FLAT_WEEKS} weeks`,
      detail: 'Check your steps and weigh your food for a few days, then cut 150 kcal (drop the peanut butter and knäckebröd).',
      change,
    };
  }
  return {
    tone: 'info',
    title: change === 0 ? 'Same weight as a week ago' : `${upOrDown(change)} in a week`,
    detail: 'One week says little. Change nothing yet.',
    change,
  };
}
