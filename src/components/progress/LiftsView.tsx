import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Sparkline } from '@/components/charts/Sparkline';
import { Note } from '@/components/progress/parts';
import type { ProgressData } from '@/components/progress/useProgressData';
import { Button, Card, EmptyState, Row, SectionTitle, Txt } from '@/components/ui';
import { formatChange, plural } from '@/lib/format';
import {
  bestSetChange, bestSetText, fullDay, maxText, pctText, rankLifts, recordCount, recordGroups, type LiftTrend, type RecordGroup,
} from '@/lib/statsLifts';
import { periodSpan } from '@/lib/statsPeriod';
import { C, S } from '@/theme';

const FIRST = 6;
const FIRST_RECORDS = 3;
const MORE_RECORDS = 10;

/** Opens an exercise on its Progress tab. */
export function openLift(id: string) {
  router.push({ pathname: '/exercise/[id]', params: { id, tab: 'progress' } });
}

/** Progress, Lifts: who got stronger, by percent, and every record. */
export function LiftsView({ data }: { data: ProgressData }) {
  const { lifts, period } = data;
  const { up, flat, best, tooFew } = useMemo(() => rankLifts(lifts, period), [lifts, period]);
  const ranked = up.length + flat.length;
  if (ranked + best.length === 0) {
    return (
      <>
        <EmptyState
          icon="barbell-outline"
          title="Nothing to compare yet"
          body={`A lift shows up here after its second session${lifts.length > 0 ? `. ${tooFew > 0 ? 'Choose a longer period to see more.' : `You trained none ${periodSpan(period)}.`}` : '.'}`}
        />
        <Records data={data} />
      </>
    );
  }
  return (
    <>
      {ranked > 0 ? (
        <Card>
          <Row gap={S.sm} align="baseline">
            <Txt v="hero">{`${up.length} of ${ranked}`}</Txt>
            <Txt style={{ fontWeight: '600', flexShrink: 1 }}>{ranked === 1 ? 'lift is stronger' : 'lifts are stronger'}</Txt>
          </Row>
          <View style={styles.steps} aria-hidden>
            {Array.from({ length: ranked }, (_, i) => (
              <View key={i} style={[styles.step, i < up.length && { backgroundColor: C.text }]} />
            ))}
          </View>
          <Note>Estimated 1-rep max: your first session in this period against the latest one. Lighter weeks and game mode are left out.</Note>
        </Card>
      ) : null}
      <LiftList title="Stronger" lifts={up} />
      <LiftList title="No gain yet" lifts={flat} />
      <LiftList title="By best set" remark="without a 1-rep max" lifts={best} />
      {tooFew > 0 ? <Note>{plural(tooFew, 'more lift')} had too few sessions to compare.</Note> : null}
      <Records data={data} />
    </>
  );
}

function LiftList({ title, remark, lifts }: { title: string; remark?: string; lifts: LiftTrend[] }) {
  const [open, setOpen] = useState(false);
  if (lifts.length === 0) return null;
  // One or two hidden rows would only cost a tap.
  const shown = open || lifts.length <= FIRST + 2 ? lifts : lifts.slice(0, FIRST);
  const more = lifts.length - shown.length;
  return (
    <>
      <SectionTitle title={title} right={remark ? <Note>{remark}</Note> : undefined} />
      <Card variant="list">
        {shown.map((l, i) => (
          <LiftRow key={l.id} lift={l} divider={i < shown.length - 1 || more > 0} />
        ))}
        {more > 0 ? <Button variant="ghost" title={`Show ${more} more`} iconRight="chevron-down" onPress={() => setOpen(true)} style={styles.more} /> : null}
      </Card>
    </>
  );
}

function LiftRow({ lift, divider }: { lift: LiftTrend; divider: boolean }) {
  const { def, measure, first, last, sessions, change, pct } = lift;
  const isMax = measure === 'max';
  const value = isMax ? maxText(last.score) : null;
  const main = isMax ? pctText(pct) : bestSetText(def, last.best);
  const small = isMax ? formatChange(change) : bestSetChange(first.best, last.best);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${def.name}: ${value ? `${value}, ` : ''}${main}, ${small}. Opens the lift`}
      onPress={() => openLift(lift.id)}
      style={({ pressed }) => [styles.lift, divider && styles.divider, pressed && styles.pressed]}>
      <View style={styles.name}>
        <Txt style={{ fontWeight: '600' }} numberOfLines={2}>{def.name}</Txt>
        {value ? <Txt v="small">{value}</Txt> : null}
      </View>
      <Sparkline values={sessions.map((s) => s.score)} />
      <View style={styles.change}>
        <Txt v="h2" numberOfLines={1} style={{ fontWeight: '700' }}>{main}</Txt>
        <Note>{small}</Note>
      </View>
    </Pressable>
  );
}

function Records({ data }: { data: ProgressData }) {
  const { lifts, period, today } = data;
  const groups = useMemo(() => recordGroups(lifts, period), [lifts, period]);
  const count = useMemo(() => recordCount(lifts, period), [lifts, period]);
  const [limit, setLimit] = useState(FIRST_RECORDS);
  if (groups.length === 0) return null;
  const shown = groups.slice(0, limit);
  return (
    <>
      <SectionTitle title="Records" right={<Note>{`${count} ${periodSpan(period)}`}</Note>} />
      <Card style={{ gap: 0 }}>
        {shown.map((g, i) => (
          <RecordDay key={g.workoutId} group={g} today={today} last={i === shown.length - 1} />
        ))}
        {groups.length > limit ? (
          <Button
            variant="secondary"
            size="small"
            title={limit === FIRST_RECORDS ? 'Show more records' : 'Show more'}
            onPress={() => setLimit(limit + MORE_RECORDS)}
            style={{ marginTop: 14 }}
          />
        ) : null}
      </Card>
      <Note>A record is a new best estimated 1-rep max, or more reps than ever where no weight is logged. It counts once per lift and workout.</Note>
    </>
  );
}

/** The records of one workout, on a line that runs through the days. */
function RecordDay({ group, today, last }: { group: RecordGroup; today: string; last: boolean }) {
  const day = fullDay(group.date, today);
  return (
    <Row gap={S.md} align="stretch">
      <View style={styles.rail}>
        <View style={styles.dot} />
        {last ? null : <View style={styles.line} />}
      </View>
      <View style={[styles.day, last && { paddingBottom: 0 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${day}, ${group.workout}: ${plural(group.records.length, 'record')}. Opens the workout`}
          onPress={() => router.push(`/history/${group.workoutId}`)}
          style={({ pressed }) => [styles.dayHead, pressed && styles.pressed]}>
          <Txt style={{ fontWeight: '600' }}>{day}</Txt>
          <Txt v="caption" numberOfLines={1} style={{ flex: 1, textAlign: 'right' }}>{group.workout}</Txt>
          <Ionicons name="chevron-forward" size={14} color={C.textFaint} />
        </Pressable>
        {group.records.map((r) => (
          <Row key={r.id} gap={S.md} align="baseline">
            <Txt style={{ flex: 1 }}>{r.def.name}</Txt>
            <Txt v="small">{bestSetText(r.def, r.best)}</Txt>
          </Row>
        ))}
      </View>
    </Row>
  );
}

const styles = StyleSheet.create({
  steps: { flexDirection: 'row', gap: 3 },
  step: { flex: 1, height: 6, borderRadius: 3, backgroundColor: C.track },
  lift: { minHeight: 64, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: S.md },
  divider: { borderBottomWidth: 1, borderBottomColor: C.hairline },
  pressed: { opacity: 0.7 },
  name: { flex: 1, gap: 2 },
  change: { minWidth: 58, alignItems: 'flex-end', gap: 2 },
  more: { minHeight: 52 },
  rail: { width: 12, alignItems: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 17, backgroundColor: C.text },
  line: { flex: 1, width: 2, marginTop: 5, marginBottom: -12, borderRadius: 1, backgroundColor: C.track },
  day: { flex: 1, gap: 6, paddingBottom: 6 },
  dayHead: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: S.sm, marginBottom: -8 },
});
