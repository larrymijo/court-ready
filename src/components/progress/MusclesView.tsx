import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { BodyMap } from '@/components/charts/BodyMap';
import { MiniBars } from '@/components/charts/Sparkline';
import { Note } from '@/components/progress/parts';
import type { ProgressData } from '@/components/progress/useProgressData';
import { Card, EmptyState, Row, SectionTitle, Tag, Txt } from '@/components/ui';
import { exerciseLabel } from '@/lib/exerciseCatalog';
import { formatKg, listWithAnd, plural } from '@/lib/format';
import { muscleStats, type MuscleStat, type TrainedMuscle } from '@/lib/statsMuscles';
import { offPlanText } from '@/lib/statsOverview';
import { periodSpan } from '@/lib/statsPeriod';
import { useExerciseLookup } from '@/store/useExerciseLookup';
import { C, S, SHADES } from '@/theme';

/** One decimal at most, as sets per week are averages. */
const sets = (n: number) => formatKg(Math.round(n * 10) / 10);

/** Progress, Muscles: the body in greys by hard sets, and every muscle against the plan. */
export function MusclesView({ data }: { data: ProgressData }) {
  const { period, workouts, weeks, comparison, plan } = data;
  const { find } = useExerciseLookup();
  const stats = useMemo(() => muscleStats({ period, workouts, weeks, comparison, plan, find }), [period, workouts, weeks, comparison, plan, find]);
  const trained = stats.filter((m) => m.sets > 0);
  const thisWeek = period.id === 'week';
  if (trained.length === 0 && !(thisWeek && comparison)) {
    return (
      <EmptyState
        icon="body-outline"
        title={workouts.length === 0 ? 'No training logged yet' : `No gym sets ${periodSpan(period)}`}
        body="Finish a gym workout to see which muscles it trained, and how that compares with your plan."
      />
    );
  }
  // Muscles the plan doesn't train and that got no sets share the last line.
  const idle = stats.filter((m) => m.sets === 0 && !m.planPerWeek);
  const shown = stats.filter((m) => !idle.includes(m));
  const most = Math.max(...shown.map((m) => m.perWeek), 0.1);
  const shares = Object.fromEntries(stats.map((m) => [m.muscle, m.share])) as Record<TrainedMuscle, number>;
  const words = trained.map((m) => `${exerciseLabel(m.muscle)} ${formatKg(m.sets)}`).join(', ');
  return (
    <>
      <Card>
        <Row>
          {(['front', 'back'] as const).map((side) => (
            <View key={side} style={styles.figure}>
              <BodyMap
                side={side}
                shares={shares}
                width={132}
                label={side === 'front' ? `Front of the body. Hard sets: ${words || 'none yet'}` : 'Back of the body'}
              />
              <Note>{side === 'front' ? 'Front' : 'Back'}</Note>
            </View>
          ))}
        </Row>
        <Row gap={4} style={{ justifyContent: 'center' }}>
          <Note>None</Note>
          {SHADES.map((shade) => (
            <View key={shade} style={[styles.shade, { backgroundColor: shade }]} />
          ))}
          <Note>Most</Note>
        </Row>
        <Note center>Hard sets in the gym {periodSpan(period, 'over')}. Sport isn’t counted.</Note>
      </Card>

      <PlanNote data={data} stats={stats} />

      <SectionTitle title={thisWeek ? 'Hard sets this week' : 'Hard sets per week'} right={<Note>{comparison ? 'done of planned' : 'average'}</Note>} />
      <Card variant="list">
        {shown.map((m, i) => (
          <MuscleRow key={m.muscle} stat={m} most={most} divider={i < shown.length - 1 || idle.length > 0} />
        ))}
        {idle.length > 0 ? (
          <Row gap={S.md} style={styles.idle}>
            <Txt color={C.textFaint} style={{ flex: 1, fontWeight: '600' }}>
              {idle.map((m, i) => (i === 0 ? exerciseLabel(m.muscle) : m.muscle)).join(', ')}
            </Txt>
            <Txt v="caption">{comparison ? 'not in this plan' : 'no sets'}</Txt>
          </Row>
        ) : null}
      </Card>
      <Note>
        The main muscle of an exercise counts 1 set, a helper ½. The small bars are the last 4 weeks.
        {comparison && !thisWeek ? ' Below plan is under 85%, above plan over 115%.' : ''}
      </Note>
    </>
  );
}

/** What the comparison with the plan says, or why there is none. */
function PlanNote({ data, stats }: { data: ProgressData; stats: MuscleStat[] }) {
  const { period, comparison, plan } = data;
  if (period.id === 'week') return null;
  const below = stats.filter((m) => m.flag === 'below');
  const above = stats.filter((m) => m.flag === 'above');
  let icon: 'alert-circle-outline' | 'checkmark-circle-outline' | 'information-circle-outline' = 'checkmark-circle-outline';
  let title = 'On plan';
  let text = 'Every muscle got about what your plan asks for.';
  if (!comparison) {
    if (!plan) return null;
    icon = 'information-circle-outline';
    title = 'Nothing to compare with';
    text = `${plan.name} wasn’t your plan for most of this time. Choose another period to see its numbers next to yours.`;
  } else if (below.length > 0) {
    icon = 'alert-circle-outline';
    title = below.length === 1 ? `${exerciseLabel(below[0].muscle)}: below plan` : `${plural(below.length, 'muscle')} are below plan`;
    text = [
      below.length === 1 ? `${sets(below[0].perWeek)} of ${sets(below[0].planPerWeek ?? 0)} sets a week.` : `${sentence(below)}.`,
      offPlanText(stats, 'above').replace('above plan', 'above'),
    ].filter(Boolean).join(' ');
  } else if (above.length > 0) {
    title = 'Nothing is below plan';
    text = offPlanText(stats, 'above');
  }
  return (
    <Card>
      <Row gap={S.md} align="flex-start">
        <Ionicons name={icon} size={22} color={C.text} style={{ marginTop: 1 }} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="h2">{title}</Txt>
          <Txt v="small">{text}</Txt>
        </View>
      </Row>
    </Card>
  );
}

function sentence(list: MuscleStat[]): string {
  const text = listWithAnd(list.map((m) => m.muscle));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A muscle's sets per week with the plan's number as a mark on the bar, and the last four weeks. */
function MuscleRow({ stat, most, divider }: { stat: MuscleStat; most: number; divider: boolean }) {
  const { muscle, perWeek, planPerWeek, flag, recent } = stat;
  const asked = planPerWeek ?? 0;
  const full = planPerWeek ? Math.max(perWeek, asked) : most;
  const done = full > 0 ? perWeek / full : 0;
  const mark = planPerWeek && perWeek > asked * 1.01 ? asked / full : null;
  const flagText = flag === 'below' ? 'Below plan' : flag === 'above' ? 'Above plan' : null;
  return (
    <View
      style={[styles.row, divider && styles.divider]}
      accessible
      accessibilityLabel={`${exerciseLabel(muscle)}: ${sets(perWeek)}${planPerWeek ? ` of ${sets(asked)}` : ''} sets a week${flagText ? `, ${flagText.toLowerCase()}` : ''}. Last 4 weeks: ${recent.map(formatKg).join(', ')}`}>
      <Row gap={10} style={{ minHeight: 24 }}>
        <Row style={styles.name}>
          <Txt style={{ fontWeight: '600' }}>{exerciseLabel(muscle)}</Txt>
          {flagText ? <Tag label={flagText} style={styles.tag} /> : null}
        </Row>
        <MiniBars values={recent} />
        <Txt v="small" style={styles.numbers} numberOfLines={1}>
          <Txt style={{ fontWeight: '600' }}>{sets(perWeek)}</Txt>
          {planPerWeek ? ` of ${sets(asked)}` : ''}
        </Txt>
      </Row>
      <View style={styles.bar}>
        <View style={[styles.fill, { width: `${done * 100}%` }]} />
        {mark !== null ? <View style={[styles.mark, { left: `${mark * 100}%` }]} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  figure: { flex: 1, alignItems: 'center', gap: S.sm },
  shade: { width: 22, height: 8, borderRadius: 4 },
  row: { paddingTop: S.md, paddingBottom: 14, gap: S.sm },
  divider: { borderBottomWidth: 1, borderBottomColor: C.hairline },
  idle: { minHeight: 48 },
  // On a narrow phone the tag goes under the name.
  name: { flex: 1, flexWrap: 'wrap', rowGap: 4 },
  tag: { height: 22, paddingHorizontal: S.sm },
  numbers: { minWidth: 84, textAlign: 'right' },
  bar: { height: 4, borderRadius: 2, backgroundColor: C.track },
  fill: { height: 4, borderRadius: 2, backgroundColor: C.text },
  // The plan's number on a bar that goes past it: a notch in the card's black with a grey edge.
  mark: { position: 'absolute', top: -3, width: 4, height: 10, marginLeft: -2, borderRadius: 2, backgroundColor: C.surface, borderWidth: 1, borderColor: C.textMuted },
});
