import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { LineChart } from '@/components/charts/LineChart';
import { Note } from '@/components/progress/parts';
import { usePeriod } from '@/components/progress/useProgressData';
import { Button, Card, EmptyState, Row, SectionTitle, Segmented, StatTile, Tag, Txt } from '@/components/ui';
import { painTone } from '@/components/workout/PainPicker';
import { formatChange, formatKg, plural } from '@/lib/format';
import { setsText } from '@/lib/progression';
import { fullDay, liftHistory, liftTrend, maxText, oftenText, sessionLine, type LiftSession } from '@/lib/statsLifts';
import { dayText, inRange, periodSpan, type Period } from '@/lib/statsPeriod';
import { setVolume } from '@/lib/stats';
import type { ExerciseDef } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { C, S } from '@/theme';

type Metric = 'max' | 'weight' | 'volume' | 'reps';

const METRICS: Record<Metric, { tab: string; label: string; of: (s: LiftSession) => number; text: (n: number) => string; change: (n: number) => string; note: string }> = {
  max: {
    tab: '1-rep max',
    label: 'Estimated 1-rep max',
    of: (s) => s.score,
    text: maxText,
    change: formatChange,
    note: 'Worked out from your best set each session, so it moves when weight or reps go up.',
  },
  weight: { tab: 'Top weight', label: 'Heaviest set', of: (s) => s.topWeight, text: (n) => `${formatKg(n)} kg`, change: formatChange, note: 'The heaviest set of each session.' },
  volume: {
    tab: 'Volume',
    label: 'Volume in a session',
    of: (s) => s.volume,
    text: (n) => `${Math.round(n).toLocaleString('en-US')} kg`,
    change: (n) => (Math.round(n) === 0 ? '0 kg' : `${n < 0 ? '−' : '+'}${Math.abs(Math.round(n)).toLocaleString('en-US')} kg`),
    note: 'Weight × reps of all working sets of a session.',
  },
  reps: {
    tab: 'Reps',
    label: 'Most reps in a set',
    of: (s) => s.topReps,
    text: (n) => plural(n, 'rep'),
    change: (n) => (n === 0 ? 'the same' : `${n < 0 ? '−' : '+'}${plural(Math.abs(n), 'rep')}`),
    note: 'The set with the most reps each session.',
  },
};

const FIRST_SESSIONS = 4;
const MORE_SESSIONS = 12;

/** An exercise's Progress tab: how it develops in the period, its bests, and every session. */
export function LiftProgress({ def, missing }: { def: ExerciseDef; missing?: boolean }) {
  const workouts = useStore((s) => s.workouts);
  const { period } = usePeriod();
  // Without its definition only the numbers are known, so its weights are read as plain kilos.
  const shown = useMemo((): ExerciseDef => (missing ? { ...def, equipment: 'machine' } : def), [def, missing]);
  const lift = useMemo(() => liftHistory(shown, workouts), [shown, workouts]);
  const [limit, setLimit] = useState(FIRST_SESSIONS);

  if (lift.sessions.length === 0) {
    return <EmptyState icon="barbell-outline" title="Not logged yet" body="Log this exercise, and your sets, bests and a chart show up here." />;
  }
  const inPeriod = lift.sessions.filter((s) => inRange(s.day, period));
  const newest = [...lift.sessions].reverse();
  const latest = newest[0];
  return (
    <>
      {inPeriod.length > 0 ? (
        <>
          <Development lift={lift} sessions={inPeriod} />
          <Bests def={shown} sessions={inPeriod} period={period} />
        </>
      ) : (
        <Card>
          <Txt v="h2">Not done {periodSpan(period)}</Txt>
          <Txt v="small">{`Last time: ${fullDay(latest.date, period.to)}. Choose a longer period to see the chart.`}</Txt>
        </Card>
      )}

      <SectionTitle title="Sessions" right={<Note>{`${lift.sessions.length} in all`}</Note>} />
      <Card variant="list">
        {newest.slice(0, limit).map((s, i, list) => (
          <SessionRow key={s.workoutId} def={shown} session={s} today={period.to} divider={i < list.length - 1 || newest.length > limit} />
        ))}
        {newest.length > limit ? (
          <Button
            variant="ghost"
            title={newest.length <= limit + MORE_SESSIONS ? `Show all ${newest.length}` : 'Show more'}
            onPress={() => setLimit(limit + MORE_SESSIONS)}
            style={{ minHeight: 52 }}
          />
        ) : null}
      </Card>
    </>
  );
}

function Development({ lift, sessions }: { lift: ReturnType<typeof liftHistory>; sessions: LiftSession[] }) {
  const { period } = usePeriod();
  const weighted = sessions.some((s) => s.topWeight > 0);
  const metrics: Metric[] = lift.measure === 'max' ? ['max', 'weight', 'volume'] : weighted ? ['reps', 'weight'] : ['reps'];
  const [chosen, setChosen] = useState<Metric>(metrics[0]);
  const metric = metrics.includes(chosen) ? chosen : metrics[0];
  const m = METRICS[metric];
  const trend = useMemo(() => liftTrend(lift, period), [lift, period]);
  const last = trend?.last ?? sessions[sessions.length - 1];
  // Records are kept in the first measure; the others only show their line.
  const records = metric === metrics[0];
  const light = sessions.filter((s) => s.light);
  return (
    <Card>
      <View style={{ gap: 2 }}>
        <Note>{m.label}</Note>
        <Txt v="hero">{m.text(m.of(last))}</Txt>
        <Txt v="small">
          {trend ? `${m.change(m.of(trend.last) - m.of(trend.first))} since ${dayText(trend.first.day, period.to)}` : `${fullDay(last.date, period.to)}, nothing to compare with ${periodSpan(period)}`}
        </Txt>
      </View>
      {metrics.length > 1 ? (
        <Segmented<Metric> onCard value={metric} onChange={setChosen} options={metrics.map((value) => ({ value, label: METRICS[value].tab }))} />
      ) : null}
      {sessions.length > 1 ? (
        <>
          <LineChart
            height={176}
            points={sessions.map((s) => ({
              x: s.date,
              y: m.of(s),
              light: s.light,
              // With more than two the words would run into each other; the grey marks are explained below.
              note: s.light && light.length <= 2 ? 'lighter' : undefined,
              ...(records ? { strong: s.record } : {}),
            }))}
            formatY={(v) => (metric === 'max' ? formatKg(Math.round(v * 10) / 10) : Math.round(v * 100) / 100 >= 1000 ? Math.round(v).toLocaleString('en-US') : formatKg(v))}
            label={`${m.label} per session ${periodSpan(period)}, oldest first: ${sessions.map((s) => m.text(m.of(s))).join(', ')}`}
          />
          <Row gap={S.lg}>
            {records && sessions.some((s) => s.record) ? <Legend text="Record" filled /> : null}
            <Legend text="Session" />
            {light.length > 0 ? <Legend text="Lighter session" light /> : null}
          </Row>
        </>
      ) : null}
      <Note>{m.note}</Note>
    </Card>
  );
}

function Legend({ text, filled, light }: { text: string; filled?: boolean; light?: boolean }) {
  return (
    <Row gap={6}>
      <View style={[styles.mark, filled ? styles.markFilled : { borderColor: light ? C.textFaint : C.text }]} />
      <Note>{text}</Note>
    </Row>
  );
}

function Bests({ def, sessions, period }: { def: ExerciseDef; sessions: LiftSession[]; period: Period }) {
  const day = (s: LiftSession) => dayText(s.day, period.to);
  const often = <StatTile label="Sessions" value={String(sessions.length)} caption={oftenText(sessions.length, period.weeks)} />;
  const heaviest = sessions.reduce((a, b) => (b.topWeight > a.topWeight ? b : a));
  if (heaviest.topWeight === 0) {
    const most = sessions.reduce((a, b) => (b.topReps > a.topReps ? b : a));
    const total = (s: LiftSession) => s.sets.reduce((n, x) => n + (x.reps ?? 0), 0);
    const fullest = sessions.reduce((a, b) => (total(b) > total(a) ? b : a));
    return (
      <Row gap={S.sm} align="stretch">
        <StatTile label="Best set" value={plural(most.topReps, 'rep')} caption={day(most)} />
        <StatTile label="In a session" value={plural(total(fullest), 'rep')} caption={day(fullest)} />
        {often}
      </Row>
    );
  }
  const best = sessions.flatMap((s) => s.sets).reduce((a, b) => (setVolume(b) > setVolume(a) ? b : a));
  const plus = def.equipment === 'bodyweight' ? '+' : '';
  return (
    <Row gap={S.sm} align="stretch">
      <StatTile label="Heaviest" value={`${plus}${formatKg(heaviest.topWeight)} kg`} caption={day(heaviest)} />
      <StatTile label="Best set" value={`${Math.round(setVolume(best)).toLocaleString('en-US')} kg`} caption={`${formatKg(best.weight ?? 0)} kg × ${best.reps ?? 0}`} />
      {often}
    </Row>
  );
}

function SessionRow({ def, session: s, today, divider }: { def: ExerciseDef; session: LiftSession; today: string; divider: boolean }) {
  const sets = setsText(def, s.sets);
  const line = sessionLine(s, today);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${sets}, ${line}${s.record ? ', record' : ''}${s.pain != null ? `, pain ${s.pain} of 10` : ''}. Opens the workout`}
      onPress={() => router.push(`/history/${s.workoutId}`)}
      style={({ pressed }) => [styles.session, divider && styles.divider, pressed && { opacity: 0.7 }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Row gap={S.sm} style={{ flexWrap: 'wrap', rowGap: 2 }}>
          <Txt style={{ fontWeight: '600', flexShrink: 1 }}>{sets}</Txt>
          {s.record ? <Tag label="Record" style={styles.tag} /> : null}
          {s.pain != null ? <Tag label={`Pain ${s.pain}`} tone={painTone(s.pain)} style={styles.tag} /> : null}
        </Row>
        <Txt v="small">{line}</Txt>
      </View>
      <Ionicons name="chevron-forward" size={18} color={C.textFaint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  mark: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 },
  markFilled: { backgroundColor: C.text, borderColor: C.text },
  tag: { height: 22, paddingHorizontal: S.sm },
  session: { minHeight: 68, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: S.md },
  divider: { borderBottomWidth: 1, borderBottomColor: C.hairline },
});
