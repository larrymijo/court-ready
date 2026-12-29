import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, EmptyState, Row, Screen, SectionTitle, Sheet, Txt } from '@/components/ui';
import { WorkoutCard } from '@/components/WorkoutCard';
import { formatMonth, plural } from '@/lib/format';
import { recordKind } from '@/lib/plans';
import { startPastFlow } from '@/lib/startWorkout';
import type { Workout } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { C, S } from '@/theme';

/** Every finished workout, newest first, by month. Opened from Progress. */
export default function HistoryScreen() {
  const workouts = useStore((s) => s.workouts);
  const [adding, setAdding] = useState(false);

  const groups: { month: string; items: Workout[] }[] = [];
  for (const w of workouts) {
    const m = formatMonth(w.startedAt);
    const g = groups[groups.length - 1];
    if (g && g.month === m) g.items.push(w);
    else groups.push({ month: m, items: [w] });
  }

  const hasSport = workouts.some((w) => recordKind(w) === 'sport');

  return (
    <Screen edgesTop={false}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="small">{plural(workouts.length, 'session')} logged</Txt>
        <Button size="pill" variant="secondary" icon="add" title="Add a past one" onPress={() => setAdding(true)} />
      </Row>
      {workouts.length === 0 ? (
        <EmptyState
          icon="time-outline"
          title="No workouts yet"
          body="Finish your first session and it shows up here, with every set, your volume and your PRs."
        />
      ) : null}
      {groups.map((g) => (
        <View key={g.month} style={{ gap: S.md }}>
          <SectionTitle title={g.month} right={<Txt v="caption">{plural(g.items.length, 'session')}</Txt>} />
          {g.items.map((w) => (
            <WorkoutCard key={w.id} w={w} />
          ))}
        </View>
      ))}
      {hasSport ? (
        <Row gap={S.lg} style={{ justifyContent: 'center' }}>
          <Txt v="caption">Gym shows its sets</Txt>
          <Row gap={6}>
            <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: C.textMuted }} />
            <Txt v="caption">Sport</Txt>
          </Row>
        </Row>
      ) : null}
      <Sheet
        visible={adding}
        title="Add a past session"
        actions={[
          // The sheet has to close before a question or a page opens.
          { label: 'Gym workout', hint: 'Tick what you did', icon: 'barbell-outline', onPress: () => setTimeout(() => void startPastFlow(), 250) },
          { label: 'Sport session', hint: 'Length and effort', icon: 'basketball-outline', onPress: () => setTimeout(() => router.push('/log-sport'), 250) },
        ]}
        onClose={() => setAdding(false)}
      />
    </Screen>
  );
}
