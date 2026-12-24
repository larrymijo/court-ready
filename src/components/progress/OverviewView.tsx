import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { BodyMap } from '@/components/charts/BodyMap';
import { useChartWidth } from '@/components/charts/parts';
import { Sparkline } from '@/components/charts/Sparkline';
import { TrainingColumns, TrainingRows } from '@/components/charts/TrainingDays';
import { FirstDay } from '@/components/progress/FirstDay';
import { CardHead, Note } from '@/components/progress/parts';
import type { ProgressData } from '@/components/progress/useProgressData';
import { Button, Card, ProgressBar, Row, Stat, StatTile, Txt } from '@/components/ui';
import { formatCount } from '@/lib/dayLog';
import { formatChange, formatClock, formatDuration, formatKg, plural } from '@/lib/format';
import { exerciseLabel } from '@/lib/exerciseCatalog';
import { liftTrend, maxText } from '@/lib/statsLifts';
import { muscleStats, type TrainedMuscle } from '@/lib/statsMuscles';
import { changePct, keyLift, lighterWeeksText, offPlanText, periodTotals, volumeShort, type PeriodTotals } from '@/lib/statsOverview';
import { dayText, periodBefore, periodSpan } from '@/lib/statsPeriod';
import { planComparison, sessionTotals, trainingWeeks, weekLabels, type KindCount } from '@/lib/statsWeeks';
import { useExerciseLookup } from '@/store/useExerciseLookup';
import { C, S } from '@/theme';

const all = (n: KindCount) => n.gym + n.sport;

/** Progress, Overview: how much was trained, what most, how regularly, and how the main lift does. */
export function OverviewView({ data, onMuscles }: { data: ProgressData; onMuscles: () => void }) {
  return data.workouts.length === 0 ? <FirstDay /> : <Overview data={data} onMuscles={onMuscles} />;
}

function Overview({ data, onMuscles }: { data: ProgressData; onMuscles: () => void }) {
  const totals = useTotals(data);
  return (
    <>
      <Tiles data={data} totals={totals} />
      <MostTrained data={data} onPress={onMuscles} />
      <WeekByWeek data={data} />
      <KeyLift data={data} />
      <Time totals={totals} />
      <Button title="How to read your progress" variant="ghost" iconRight="chevron-forward" onPress={() => router.push('/guide/track')} />
    </>
  );
}

interface Totals {
  now: PeriodTotals;
  /** The same for the time before; null when there is nothing to compare with. */
  before: PeriodTotals | null;
  /** Planned sessions done in the time before, when the plan was in use then too. */
  sessionsBefore: number | null;
}

function useTotals({ period, workouts, lifts, plan, state, firstDay, today }: ProgressData): Totals {
  return useMemo(() => {
    const before = periodBefore(period);
    const weeks = before ? trainingWeeks({ period: before, workouts, plan, state, today }) : [];
    return {
      now: periodTotals(workouts, period, lifts),
      before: before ? periodTotals(workouts, before, lifts) : null,
      sessionsBefore: before && planComparison(weeks, before, firstDay) ? all(sessionTotals(weeks).done) : null,
    };
  }, [period, workouts, lifts, plan, state, firstDay, today]);
}

/** Four numbers, each with what it was before. */
function Tiles({ data, totals: { now, before, sessionsBefore } }: { data: ProgressData; totals: Totals }) {
  const { period, weeks, comparison, firstDay, today } = data;
  const sessions = sessionTotals(weeks);
  const caption = (value: number, was: number | undefined, text: string) =>
    was === undefined ? undefined : `${changePct(value, was) ?? 'new'}\n${text} before`;
  const trained = [`${sessions.trained.gym} gym`, ...(sessions.trained.sport ? [`${sessions.trained.sport} sport`] : [])].join('\n');

  const weekCount = plural(Math.round(period.weeks), 'week');
  const compared = before
    ? `Compared with the ${period.label} before.`
    : period.id === 'week'
      ? comparison ? 'This week so far, against the whole week’s plan.' : ''
      : period.id === 'plan' || period.id === 'all'
        ? `${weekCount} ${periodSpan(period)}.`
        : `Your first session was on ${dayText(firstDay ?? today, today)}, so there is nothing to compare with yet.`;
  const note = [compared, lighterWeeksText(weeks, today)].filter(Boolean).join(' ');
  return (
    <>
      <Row gap={S.sm} align="stretch">
        <StatTile
          label="Sessions"
          value={String(comparison ? all(sessions.done) : now.sessions)}
          caption={comparison ? `of ${all(sessions.planned)}\n${sessionsBefore === null ? 'planned' : `${sessionsBefore} before`}` : trained}
        />
        <StatTile label="Hard sets" value={formatCount(now.sets)} caption={caption(now.sets, before?.sets, formatCount(before?.sets ?? 0))} />
        <StatTile label="Volume" value={volumeShort(now.volume)} caption={caption(now.volume, before?.volume, volumeShort(before?.volume ?? 0))} />
        <StatTile label="Records" value={String(now.records)} caption={before ? `new\n${before.records} before` : 'new'} />
      </Row>
      {note ? <Note>{note}</Note> : null}
    </>
  );
}

/** The five muscles with the most hard sets, and all of them on the body. */
function MostTrained({ data, onPress }: { data: ProgressData; onPress: () => void }) {
  const { period, workouts, weeks, comparison, plan } = data;
  const { find } = useExerciseLookup();
  const stats = useMemo(() => muscleStats({ period, workouts, weeks, comparison, plan, find }), [period, workouts, weeks, comparison, plan, find]);
  const top = stats.filter((m) => m.sets > 0).slice(0, 5);
  if (top.length === 0) {
    return (
      <Card>
        <CardHead title="Most trained" />
        <Txt v="small">No gym sets {periodSpan(period)} yet.</Txt>
      </Card>
    );
  }
  const shares = Object.fromEntries(stats.map((m) => [m.muscle, m.share])) as Record<TrainedMuscle, number>;
  const names = top.map((m) => `${exerciseLabel(m.muscle)} ${formatKg(m.sets)}`).join(', ');
  const below = offPlanText(stats, 'below', true);
  return (
    <Card onPress={onPress} accessibilityLabel={`Most trained ${periodSpan(period)}, in hard sets: ${names}. ${below} Opens the muscles`}>
      <CardHead title="Most trained" right={`hard sets, ${period.label.toLowerCase()}`} />
      <Row gap={S.lg}>
        <Row gap={S.sm}>
          {(['front', 'back'] as const).map((side) => (
            <View key={side} style={{ alignItems: 'center', gap: 6 }}>
              <BodyMap side={side} shares={shares} width={70} label={side === 'front' ? 'Front of the body' : 'Back of the body'} />
              <Txt v="tiny">{side === 'front' ? 'Front' : 'Back'}</Txt>
            </View>
          ))}
        </Row>
        <View style={{ flex: 1, gap: 10 }}>
          {top.map((m) => (
            <View key={m.muscle} style={{ gap: 5 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Txt v="small" color={C.text} style={{ fontWeight: '500' }}>
                  {exerciseLabel(m.muscle)}
                </Txt>
                <Txt v="small" color={C.text} style={{ fontWeight: '600' }}>
                  {formatKg(m.sets)}
                </Txt>
              </Row>
              <ProgressBar value={m.share} height={3} />
            </View>
          ))}
        </View>
      </Row>
      <Row gap={S.md}>
        <Note grow>Brighter means more sets.{below ? ` ${below}` : ''}</Note>
        <Ionicons name="chevron-forward" size={18} color={C.textFaint} />
      </Row>
    </Card>
  );
}

function LegendMark({ ring, dot, line, dark }: { ring?: boolean; dot?: boolean; line?: boolean; dark?: boolean }) {
  if (line) return <View style={{ width: 10, height: 2, borderRadius: 1, backgroundColor: C.textFaint }} />;
  return (
    <View
      style={{
        width: 9,
        height: 9,
        borderRadius: 4.5,
        alignItems: 'center',
        justifyContent: 'center',
        ...(ring ? { borderWidth: 1.5, borderColor: C.textMuted } : { backgroundColor: dark ? C.outline : C.text }),
      }}>
      {ring && dot ? <View style={{ width: 3, height: 3, borderRadius: 1.5, backgroundColor: C.text }} /> : null}
    </View>
  );
}

/** What the marks of "Week by week" mean: only the ones that are there. */
function WeekLegend({ weeks }: { weeks: ProgressData['weeks'] }) {
  const days = weeks.flatMap((w) => w.days);
  const items = [
    { on: days.some((d) => d.gym && !d.sport), mark: <LegendMark dot />, text: 'Gym' },
    { on: days.some((d) => d.sport && !d.gym), mark: <LegendMark ring />, text: 'Sport' },
    { on: days.some((d) => d.gym && d.sport), mark: <LegendMark ring dot />, text: 'Both' },
    { on: days.some((d) => d.missed), mark: <LegendMark line />, text: 'Planned, not done' },
    { on: days.some((d) => d.open.gym || d.open.sport), mark: <LegendMark dot dark />, text: 'To come' },
  ].filter((i) => i.on);
  return (
    <Row gap={S.lg} style={{ flexWrap: 'wrap', rowGap: S.xs }}>
      {items.map((i) => (
        <Row key={i.text} gap={6}>
          {i.mark}
          <Txt v="tiny" style={{ fontSize: 12, lineHeight: 16 }}>{i.text}</Txt>
        </Row>
      ))}
    </Row>
  );
}

function WeekByWeek({ data }: { data: ProgressData }) {
  const { period, weeks, comparison } = data;
  const { planned, done, trained, extra } = sessionTotals(weeks);
  const part = (kind: keyof KindCount) =>
    comparison ? (planned[kind] ? [`${kind} ${done[kind]} of ${planned[kind]}`] : []) : trained[kind] ? [`${trained[kind]} ${kind}`] : [];
  const more = [extra.gym ? `${extra.gym} gym` : '', extra.sport ? `${extra.sport} sport` : ''].filter(Boolean).join(' and ');
  return (
    <Card>
      <CardHead title="Week by week" right={[...part('gym'), ...part('sport')].join(' · ')} />
      {weeks.length <= 5 ? <TrainingRows weeks={weeks} /> : <TrainingColumns weeks={weeks} labels={weekLabels(weeks, period)} hint="Swipe to see earlier weeks." />}
      <WeekLegend weeks={weeks} />
      {comparison && more ? (
        <Note>
          {more} {all(extra) === 1 ? 'session' : 'sessions'} {comparison.whole ? 'came on top of the plan' : 'didn’t belong to the plan'}.
        </Note>
      ) : null}
    </Card>
  );
}

/** The estimated max of the plan's main lift: a line without numbers, as the page behind it has them. */
function KeyLift({ data }: { data: ProgressData }) {
  const { lifts, period, plan } = data;
  const lift = useMemo(() => keyLift(plan, lifts.flatMap((l) => liftTrend(l, period) ?? [])), [plan, lifts, period]);
  if (!lift) return null;
  const change = formatChange(lift.change);
  return (
    <Card
      onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: lift.id, tab: 'progress' } })}
      accessibilityLabel={`${lift.def.name}: estimated 1-rep max ${maxText(lift.last.score)}, ${change} ${periodSpan(period)}. Opens the lift`}>
      <Row align="flex-start" gap={S.md} style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Note>Key lift · estimated 1-rep max</Note>
          <Txt style={{ fontWeight: '600' }}>{lift.def.name}</Txt>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <Txt v="num">{maxText(lift.last.score)}</Txt>
          <Txt v="small" style={{ fontSize: 12, lineHeight: 16 }}>{change}</Txt>
        </View>
      </Row>
      <WideSparkline values={lift.sessions.map((s) => s.score)} />
    </Card>
  );
}

function WideSparkline({ values }: { values: number[] }) {
  const { width, onLayout } = useChartWidth();
  return (
    <View onLayout={onLayout} style={{ height: 60, borderBottomWidth: 1, borderBottomColor: C.track }}>
      {width > 0 ? <Sparkline values={values} width={width} height={58} strong /> : null}
    </View>
  );
}

/** How long and how densely was trained. */
function Time({ totals: { now, before } }: { totals: Totals }) {
  if (now.sessions === 0) return null;
  return (
    <Card>
      <CardHead title="Time" />
      <Row gap={S.md} align="flex-start">
        <Stat value={formatDuration(now.minutes * 60_000)} label="trained in all, sport included" />
        <Stat value={now.gymMinutes === null ? '–' : `${Math.round(now.gymMinutes)} min`} label="a gym workout, on average" />
        <Stat
          value={now.restSec === null ? '–' : formatClock(now.restSec)}
          label={now.restSec === null ? 'rest between sets: not timed yet' : `rest between sets${before?.restSec ? `, ${formatClock(before.restSec)} before` : ''}`}
        />
      </Row>
    </Card>
  );
}
