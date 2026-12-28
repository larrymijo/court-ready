import { StyleSheet, View } from 'react-native';

import { IconButton, Txt } from '@/components/ui';
import { exerciseLabel } from '@/lib/exerciseCatalog';
import { pressOnce } from '@/lib/pressOnce';
import { gapsText, gapsTitle, gapText, goalText, type WeekGaps } from '@/lib/weekGaps';
import { useStore } from '@/store/useStore';
import { C, S } from '@/theme';

/** After the last set: what to add for the muscles that end the week below plan. An added one moves into the list. */
export function Additions({ gaps, inWorkout }: { gaps: WeekGaps; inWorkout: ReadonlySet<string> }) {
  const addExercises = useStore((s) => s.addExercises);
  const left = gaps.additions.filter((a) => !inWorkout.has(a.ex.id));
  if (left.length === 0) return null;
  const open = { ...gaps, additions: left, short: gaps.short - (gaps.additions.length - left.length) };
  return (
    <View style={styles.box}>
      <View style={{ gap: 2, paddingBottom: S.xs }}>
        <Txt v="h2" accessibilityRole="header">
          {gapsTitle(open)}
        </Txt>
        <Txt v="small">{gapsText(open)}</Txt>
      </View>
      {left.map((a) => (
        <View key={a.ex.id} style={styles.row}>
          <View style={{ flex: 1, gap: 1 }}>
            <Txt v="h2">{a.ex.name}</Txt>
            <Txt v="small">{goalText(a)}</Txt>
            <Txt v="caption">
              {exerciseLabel(a.muscle)}: {gapText(a)}
            </Txt>
          </View>
          <IconButton
            icon="add"
            label={`Add ${a.ex.name}`}
            onPress={() => pressOnce(() => addExercises([a.ex.id], { [a.ex.id]: { target: a.target, restSec: a.restSec } }))}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginHorizontal: -8, marginVertical: S.sm, paddingVertical: 14, paddingHorizontal: 14, borderRadius: 20, backgroundColor: C.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 68, borderTopWidth: 1, borderTopColor: C.hairline },
});
