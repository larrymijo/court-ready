import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { LineChart } from '@/components/LineChart';
import { Button, Card, EmptyState, ListRow, Row, SectionTitle, Stat, StatTile, Txt } from '@/components/ui';
import { weeklyAdvice } from '@/lib/body';
import { addDaysISO, parseISODate, todayISO } from '@/lib/dates';
import {
  averageOf, chartTime, dayLine, formatCount, formatSleep, formatWeight, weightRate, weightSeries, type DayAverage, type DayField,
} from '@/lib/dayLog';
import { formatChange, formatDate, formatKg, formatShortDate, plural } from '@/lib/format';
import type { DayLog, Plan } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { C, S } from '@/theme';

const PAGE = 10;
/** With more weigh-ins than this the single dots would only hide the line. */
const MAX_DOTS = 120;

const signed = (n: number) => `${n < 0 ? '−' : n > 0 ? '+' : ''}${formatKg(Math.abs(Math.round(n * 10) / 10))}`;

/** "Plan: −0.5% a week", from the plan's optional target. */
function planRateText(range: NonNullable<Plan['targets']>['weightPctPerWeek']): string {
  if (!range) return '';
  const [a, b] = range;
  return `Plan: ${a === b ? signed(a) : `${signed(a)} to ${signed(b)}`}% a week.`;
}

/** Progress, Body: what the daily check-ins add up to, and every day to open and change. */
export function BodyView() {
  const dayLogs = useStore((s) => s.dayLogs);
  const plan = useStore((s) => s.plans.find((p) => p.id === s.activePlanId));
  const [shown, setShown] = useState(PAGE);
  const today = todayISO();
  const series = useMemo(() => weightSeries(dayLogs), [dayLogs]);
  const days = useMemo(() => [...dayLogs].reverse(), [dayLogs]);

  return (
    <>
      <Button variant="secondary" icon="create-outline" title="Check in" onPress={() => router.push('/check-in')} />
      {series.length > 0 ? (
        <WeightCard dayLogs={dayLogs} series={series} today={today} plan={plan} />
      ) : (
        <EmptyState icon="scale-outline" title="No weigh-ins yet" body="Your weight, its 7-day average and how fast it changes show up here." />
      )}
      {/* The advice is about the food plan's calories, so it only fits a plan that has it. */}
      {plan?.articles?.includes('food') ? <WeeklyAdvice dayLogs={dayLogs} today={today} /> : null}
      <Averages dayLogs={dayLogs} today={today} targets={plan?.targets} />
      <WaistCard dayLogs={dayLogs} />

      {days.length > 0 ? (
        <>
          <SectionTitle title="Days" right={<Txt v="caption">{plural(days.length, 'day')} logged</Txt>} />
          <Card variant="list">
            {days.slice(0, shown).map((d, i, list) => (
              <ListRow
                key={d.date}
                title={formatDate(parseISODate(d.date).getTime())}
                subtitle={dayLine(d)}
                subtitleLines={3}
                chevron
                divider={i < list.length - 1}
                onPress={() => router.push({ pathname: '/check-in', params: { date: d.date } })}
              />
            ))}
          </Card>
          {days.length > shown ? <Button variant="ghost" title="Show more" onPress={() => setShown(shown + 3 * PAGE)} /> : null}
        </>
      ) : null}

      <Button title="How to read your progress" variant="ghost" iconRight="chevron-forward" onPress={() => router.push('/guide/track')} />
    </>
  );
}

function WeightCard({ dayLogs, series, today, plan }: {
  dayLogs: DayLog[];
  series: ReturnType<typeof weightSeries>;
  today: string;
  plan?: Plan;
}) {
  const latest = series[series.length - 1];
  const rate = weightRate(dayLogs, today);
  // The first week as one number: a single first morning says little.
  const firstWeekEnd = addDaysISO(series[0].date, 6);
  const first = averageOf(dayLogs, 'weight', firstWeekEnd);
  const stale = latest.date < addDaysISO(today, -6);
  return (
    <Card>
      <Txt v="label">Weight</Txt>
      <Row gap={S.md} align="flex-start">
        <Stat
          value={`${formatWeight(latest.average)} kg`}
          label={stale ? `7-day average on ${formatShortDate(chartTime(latest.date))}` : '7-day average'}
        />
        <Stat value={rate ? formatChange(rate.kg) : '–'} label={rate ? `in a week (${signed(rate.pct)}%)` : 'in a week'} />
        <Stat value={first && latest.date > firstWeekEnd ? formatChange(latest.average - first.value) : '–'} label="since you started" />
      </Row>
      {plan?.targets?.weightPctPerWeek ? <Txt v="small">{planRateText(plan.targets.weightPctPerWeek)}</Txt> : null}
      <LineChart
        points={series.map((p) => ({ x: chartTime(p.date), y: p.average }))}
        dots={series.length <= MAX_DOTS ? series.map((p) => ({ x: chartTime(p.date), y: p.weight })) : []}
        formatY={formatWeight}
      />
      <Txt v="caption">
        {series.length <= MAX_DOTS ? 'The line is the 7-day average, the dots are single mornings.' : 'The line is the 7-day average.'}
      </Txt>
    </Card>
  );
}

/** The food plan's weekly check-in: what the change of the 7-day average means, and what to do. */
function WeeklyAdvice({ dayLogs, today }: { dayLogs: DayLog[]; today: string }) {
  const advice = weeklyAdvice(dayLogs, today);
  if (!advice) return <Txt v="caption">Log your weight two weeks running to get your weekly check-in.</Txt>;
  return (
    <Card>
      <Txt v="label">Weekly check-in</Txt>
      <Row gap={S.md} align="flex-start">
        <Ionicons
          name={advice.tone === 'warn' ? 'alert-circle-outline' : 'checkmark-circle-outline'}
          size={22}
          color={C.text}
          style={{ marginTop: 1 }}
        />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="h2">{advice.title}</Txt>
          <Txt v="small">{advice.detail}</Txt>
        </View>
      </Row>
    </Card>
  );
}

function Averages({ dayLogs, today, targets }: { dayLogs: DayLog[]; today: string; targets: Plan['targets'] }) {
  const yesterday = addDaysISO(today, -1);
  // Food and steps of today are not complete yet; last night's sleep is.
  const of = (field: DayField, end: string) => averageOf(dayLogs, field, end);
  const kcal = of('kcal', yesterday);
  const protein = of('proteinG', yesterday);
  const steps = of('steps', yesterday);
  const sleep = of('sleepMin', today);
  const rested = of('rested', today);
  if (!kcal && !protein && !steps && !sleep) return null;

  const caption = (avg: DayAverage | null, goal: string) => (avg ? `${goal ? `${goal}\n` : ''}${plural(avg.count, 'day')}` : 'nothing yet');
  const target = (n: number | undefined, unit = '') => (n ? `of ${formatCount(n)}${unit}` : '');
  return (
    <>
      <SectionTitle title="Last 7 days, per day" />
      <Row gap={S.sm} align="stretch">
        <StatTile label="Calories" value={kcal ? formatCount(kcal.value) : '–'} caption={caption(kcal, target(targets?.kcal))} />
        <StatTile label="Protein" value={protein ? `${formatCount(protein.value)} g` : '–'} caption={caption(protein, target(targets?.proteinG, ' g'))} />
        <StatTile label="Steps" value={steps ? formatCount(steps.value) : '–'} caption={caption(steps, target(targets?.steps))} />
        <StatTile label="Sleep" value={sleep ? formatSleep(sleep.value) : '–'} caption={caption(sleep, rested ? `rested ${formatWeight(rested.value)}` : '')} />
      </Row>
      <Txt v="caption">Days without a number are left out. Today’s food and steps count from tomorrow.</Txt>
    </>
  );
}

function WaistCard({ dayLogs }: { dayLogs: DayLog[] }) {
  const waists = dayLogs.flatMap((d) => (d.waist === undefined ? [] : [{ x: chartTime(d.date), y: d.waist }]));
  if (waists.length === 0) return null;
  const first = waists[0];
  const latest = waists[waists.length - 1];
  const change = Math.round((latest.y - first.y) * 10) / 10;
  return (
    <Card>
      <Txt v="label">Waist</Txt>
      <Row gap={S.md} align="flex-start">
        <Stat value={`${formatKg(latest.y)} cm`} label={formatShortDate(latest.x)} />
        <Stat value={waists.length > 1 ? `${change === 0 ? '0' : signed(change)} cm` : '–'} label={`since ${formatShortDate(first.x)}`} />
      </Row>
      {waists.length > 1 ? <LineChart points={waists} formatY={formatWeight} /> : null}
    </Card>
  );
}
