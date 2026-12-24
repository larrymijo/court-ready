import { addDaysISO } from '@/lib/dates';
import { lastWith, weightRate } from '@/lib/dayLog';
import { formatKg } from '@/lib/format';
import type { DayLog } from '@/lib/types';

export interface Advice {
  tone: 'ok' | 'warn' | 'info';
  title: string;
  detail: string;
  change: number;
}

/** A waist older than this says nothing about now. The guide asks for one every two weeks. */
const WAIST_VALID_DAYS = 21;

/** Whether the last waist is smaller than the one before it, on the guide's two-week rhythm. */
function waistGoesDown(logs: readonly DayLog[], today: string): boolean {
  const last = lastWith(logs, 'waist', today);
  if (!last || last.date < addDaysISO(today, -WAIST_VALID_DAYS)) return false;
  const before = lastWith(logs, 'waist', addDaysISO(last.date, -1));
  return before !== undefined && last.waist! < before.waist!;
}

/**
 * The food plan's weekly check-in: what the change of the 7-day average against a week earlier
 * means, and what to do. The same number as the weekly rate in Progress, Body. Null without a
 * weigh-in in both weeks.
 */
export function weeklyAdvice(logs: readonly DayLog[], today: string): Advice | null {
  const rate = weightRate(logs, today);
  if (!rate) return null;
  const change = Math.round(rate.kg * 10) / 10;
  const abs = formatKg(Math.abs(change));

  if (change <= -1) {
    return {
      tone: 'warn',
      title: `Down ${abs} kg in a week`,
      detail: 'That’s fast. If you feel flat in games, add 150–200 kcal a day: an extra banana and a knäckebröd.',
      change,
    };
  }
  if (change <= -0.5) {
    return { tone: 'ok', title: `Down ${abs} kg in a week`, detail: 'Perfect: change nothing.', change };
  }
  if (change <= -0.3) {
    return {
      tone: 'ok',
      title: `Down ${abs} kg in a week`,
      detail: 'On track. Keep your steps up and keep going.',
      change,
    };
  }
  if (waistGoesDown(logs, today)) {
    return {
      tone: 'ok',
      title: 'Same weight, smaller waist',
      detail: 'You’re losing fat and gaining muscle: keep going.',
      change,
    };
  }
  return {
    tone: 'warn',
    title: change > 0 ? `Up ${abs} kg in a week` : change < 0 ? `Down only ${abs} kg in a week` : 'Same weight as a week ago',
    detail: 'Check your steps and weigh your food for a few days, then cut 150 kcal (drop the peanut butter and knäckebröd).',
    change,
  };
}
