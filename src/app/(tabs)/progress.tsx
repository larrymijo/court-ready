import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BodyView } from '@/components/progress/BodyView';
import { LiftsView } from '@/components/progress/LiftsView';
import { MusclesView } from '@/components/progress/MusclesView';
import { OverviewView } from '@/components/progress/OverviewView';
import { PeriodButton } from '@/components/progress/PeriodButton';
import { SportsView } from '@/components/progress/SportsView';
import { useProgressData, type ProgressData } from '@/components/progress/useProgressData';
import { TabScreen } from '@/components/TabScreen';
import { IconButton, Row, Segmented, Txt } from '@/components/ui';
import { plural } from '@/lib/format';
import { planPosition } from '@/lib/plans';
import { S } from '@/theme';

const VIEWS = [
  { value: 'overview', label: 'Overview' },
  { value: 'muscles', label: 'Muscles' },
  { value: 'lifts', label: 'Lifts' },
  { value: 'body', label: 'Body' },
  { value: 'sports', label: 'Sports' },
] as const;
type ProgressView = (typeof VIEWS)[number]['value'];

const isView = (v: unknown): v is ProgressView => VIEWS.some((o) => o.value === v);

/** What was trained, how strong, how the body changes and how much sport, all over one period. */
export default function ProgressScreen() {
  const { view: param } = useLocalSearchParams<{ view?: string }>();
  const [view, setView] = useState<ProgressView>(isView(param) ? param : 'overview');
  const data = useProgressData();
  // Before the first session there is no time to choose from; the body can be logged without one.
  const choosable = data.workouts.length > 0 || view === 'body';
  return (
    <TabScreen>
      <View style={styles.header}>
        <Txt v="label" numberOfLines={1}>{planLine(data)}</Txt>
        <Row align="flex-end" gap={S.sm}>
          <Txt v="title" accessibilityRole="header" style={{ flex: 1 }}>
            Progress
          </Txt>
          <IconButton
            icon="time-outline"
            size={20}
            label={`History: ${plural(data.workouts.length, 'session')}`}
            onPress={() => router.push('/history')}
          />
          {choosable ? <PeriodButton /> : null}
        </Row>
      </View>
      <Segmented<ProgressView> fit value={view} onChange={setView} options={[...VIEWS]} />
      {view === 'overview' ? <OverviewView data={data} onMuscles={() => setView('muscles')} /> : null}
      {view === 'muscles' ? <MusclesView data={data} /> : null}
      {view === 'lifts' ? <LiftsView data={data} /> : null}
      {view === 'body' ? <BodyView period={data.period} /> : null}
      {view === 'sports' ? <SportsView data={data} /> : null}
    </TabScreen>
  );
}

/** "Court-Ready · week 9". */
function planLine({ plan, state, today }: ProgressData): string {
  if (!plan) return 'Body & training';
  if (!state || state.start > today) return plan.name;
  return `${plan.name} · week ${planPosition(plan, state, today).week}`;
}

const styles = StyleSheet.create({
  // The buttons are taller than the title, so the label moves down to it.
  header: { gap: 2, marginBottom: -2 },
});
