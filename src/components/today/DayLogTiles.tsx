import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { StatTile } from '@/components/ui';
import { formatCount, formatSleep } from '@/lib/dayLog';
import { formatKg } from '@/lib/format';
import type { DayTargets } from '@/lib/planView';
import type { DayLog } from '@/lib/types';
import { S } from '@/theme';

/** Today's check-in in four figures, against the plan's targets. The whole row opens the sheet. */
export function DayLogTiles({ log, targets }: { log?: DayLog; targets: DayTargets }) {
  const of = (target: number | undefined, none: string) => (target ? `of ${formatCount(target)}` : none);
  const tiles = [
    { label: 'Weight', value: log?.weight === undefined ? '–' : formatKg(log.weight), caption: 'kg' },
    {
      label: 'Sleep',
      value: log?.sleepMin === undefined ? '–' : formatSleep(log.sleepMin),
      caption: log?.rested === undefined ? 'last night' : `rested ${log.rested}/5`,
    },
    { label: 'Calories', value: log?.kcal === undefined ? '–' : formatCount(log.kcal), caption: of(targets.kcal, 'kcal') },
    { label: 'Steps', value: log?.steps === undefined ? '–' : formatCount(log.steps), caption: of(targets.steps, 'today') },
  ];
  const spoken = tiles.map((t) => `${t.label}: ${t.value === '–' ? 'nothing yet' : t.value} ${t.caption}`).join('. ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${spoken}. Opens the daily check-in.`}
      onPress={() => router.push('/check-in')}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
      {tiles.map((t) => <StatTile key={t.label} {...t} />)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch', gap: S.sm },
});
