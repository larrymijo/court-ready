import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BodyView } from '@/components/progress/BodyView';
import { TabScreen } from '@/components/TabScreen';
import {
  Button,
  Card,
  EmptyState,
  PageHeader,
  ProgressBar,
  Row,
  SectionTitle,
  Segmented,
  Stat,
  Txt,
} from '@/components/ui';
import { useExerciseLookup } from '@/store/useExerciseLookup';
import { addDaysISO, mondayOfISO, parseISODate, todayISO } from '@/lib/dates';
import { formatDuration, formatKg, formatShortDate, plural } from '@/lib/format';
import { planFacts, planWeekView } from '@/lib/planView';
import { weekKindCounts } from '@/lib/sportView';
import { muscleSets, plannedMuscleSets, weekSummary, workoutsInWeek } from '@/lib/stats';
import type { MuscleGroup } from '@/lib/types';
import { workoutPosition } from '@/store/planData';
import { useStore } from '@/store/useStore';
import { C, S } from '@/theme';

const MUSCLES: { key: MuscleGroup; label: string }[] = [
  { key: 'chest', label: 'Chest' },
  { key: 'back', label: 'Back' },
  { key: 'shoulders', label: 'Shoulders' },
  { key: 'biceps', label: 'Biceps' },
  { key: 'triceps', label: 'Triceps' },
  { key: 'forearms', label: 'Forearms' },
  { key: 'quads', label: 'Quads' },
  { key: 'hamstrings', label: 'Hamstrings' },
  { key: 'glutes', label: 'Glutes' },
  { key: 'adductors', label: 'Adductors' },
  { key: 'calves', label: 'Calves' },
  { key: 'core', label: 'Core' },
];

type ProgressView = 'overview' | 'body';

export default function ProgressScreen() {
  const { view: param } = useLocalSearchParams<{ view?: string }>();
  const [view, setView] = useState<ProgressView>(param === 'body' ? 'body' : 'overview');
  const workouts = useStore((s) => s.workouts);
  return (
    <TabScreen>
      <PageHeader
        subtitle="Body & training"
        title="Progress"
        right={
          <Button
            size="pill"
            variant="secondary"
            title="History"
            icon="time-outline"
            accessibilityLabel={`History: ${plural(workouts.length, 'session')}`}
            onPress={() => router.push('/history')}
          />
        }
      />
      <Segmented<ProgressView>
        value={view}
        onChange={setView}
        options={[
          { value: 'overview', label: 'Overview' },
          { value: 'body', label: 'Body' },
        ]}
      />
      {view === 'body' ? <BodyView /> : <OverviewView />}
    </TabScreen>
  );
}

/** Progress, Overview: hard sets per muscle this week, and sessions per week. */
function OverviewView() {
  const workouts = useStore((s) => s.workouts);
  const plans = useStore((s) => s.plans);
  const activePlanId = useStore((s) => s.activePlanId);
  const planState = useStore((s) => s.planState);
  const today = todayISO();

  const monday = mondayOfISO(today);
  const plan = plans.find((p) => p.id === activePlanId);
  const week = plan ? workoutPosition(plan, planState[plan.id], today) : null;
  const lookup = useExerciseLookup();
  const thisWeek = muscleSets(workoutsInWeek(workouts, monday), lookup.find);
  const planned: Partial<Record<MuscleGroup, number>> =
    plan && week ? plannedMuscleSets(plan, week.phase, lookup.find) : {};
  const gymPlanned = plan ? planFacts(plan).gymPerWeek : 0;
  const sessionsText = plan ? plural(gymPlanned, 'session') : 'sessions';

  // Sessions and minutes count gym and sport; the planned number is the active plan's required sessions.
  const weekNow = weekSummary(workouts, monday);
  const weekView = plan ? planWeekView(plan, planState[plan.id], workouts, today) : null;
  const sessionLabel = (weekView?.sessionsPlannedAll ?? weekNow.sessions) === 1 ? 'session' : 'sessions';
  const perWeek = Array.from({ length: 8 }, (_, i) => {
    const m = addDaysISO(monday, -7 * (7 - i));
    return { monday: m, ...weekKindCounts(workouts, m) };
  });
  const maxCount = Math.max(gymPlanned, 1, ...perWeek.map((w) => w.gym + w.sport));

  return (
    <>
      <SectionTitle title="Hard sets this week" right={week ? <Txt v="caption">plan: week {week.week}</Txt> : undefined} />
      {workouts.length === 0 ? (
        <EmptyState icon="stats-chart-outline" title="No training logged yet" body="Your weekly sets per muscle show up here once you finish a workout." />
      ) : (
        <Card>
          {MUSCLES.map(({ key, label }) => {
            const done = thisWeek[key] ?? 0;
            const target = planned[key] ?? 0;
            const reached = target > 0 && done >= target;
            return (
              <View key={key} style={{ gap: 6 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Txt v="small" color={C.text}>
                    {label}
                  </Txt>
                  <Txt v="small" color={reached ? C.text : C.textMuted} style={reached ? { fontWeight: '600' } : null}>
                    {formatKg(done)} of {formatKg(target)}
                  </Txt>
                </Row>
                <ProgressBar value={target ? done / target : 0} />
              </View>
            );
          })}
          <Txt v="caption">Main muscle counts 1 set, helper muscles ½. The target is what your {sessionsText} {gymPlanned === 1 ? 'prescribes' : 'prescribe'} this week.</Txt>
        </Card>
      )}

      <SectionTitle title="Sessions per week" />
      <Card>
        <Row gap={S.md} align="flex-start">
          <Stat
            value={weekView ? `${weekView.sessionsDoneAll} of ${weekView.sessionsPlannedAll}` : String(weekNow.sessions)}
            label={weekView ? `planned ${sessionLabel} done this week` : `${sessionLabel} this week`}
          />
          <Stat value={formatDuration(weekNow.minutes * 60_000)} label="time this week" />
        </Row>
        <Row align="flex-end" gap={S.sm} style={{ height: 112 }}>
          {perWeek.map((w) => {
            const total = w.gym + w.sport;
            const unit = 70 / maxCount;
            return (
              <View key={w.monday} style={styles.weekColumn}>
                <Txt v="tiny" color={C.text}>
                  {total || ''}
                </Txt>
                {total === 0 ? (
                  <View style={{ width: '70%', height: 4, borderRadius: 4, backgroundColor: C.track }} />
                ) : (
                  <View style={{ width: '70%' }}>
                    {w.sport > 0 ? (
                      <View
                        style={{
                          height: Math.max(4, w.sport * unit),
                          borderRadius: 4,
                          borderWidth: 1.5,
                          borderColor: C.textMuted,
                        }}
                      />
                    ) : null}
                    {w.gym > 0 ? (
                      <View
                        style={{
                          height: Math.max(4, w.gym * unit),
                          borderRadius: 4,
                          backgroundColor: gymPlanned > 0 && w.gym >= gymPlanned ? C.text : C.textFaint,
                        }}
                      />
                    ) : null}
                  </View>
                )}
                <Txt v="tiny">{formatShortDate(parseISODate(w.monday).getTime()).split(' ')[0]}</Txt>
              </View>
            );
          })}
        </Row>
        <Txt v="caption">
          Weeks starting Monday.
          {gymPlanned > 0 ? ` White means ${gymPlanned} or more gym sessions, as the plan asks.` : ''} The outlined part is
          sport.
        </Txt>
      </Card>

      <Button title="How to read your progress" variant="ghost" iconRight="chevron-forward" onPress={() => router.push('/guide/track')} />
    </>
  );
}

const styles = StyleSheet.create({
  weekColumn: { flex: 1, alignItems: 'center', gap: 4 },
});
