import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';

import { Txt } from '@/components/ui';
import { jointNames, type EasierGroup, type Suggestion } from '@/lib/suggest';
import { C, SIZE } from '@/theme';

/** An exercise to swap to: how it is like this one, and your history with it. */
export function SwapRow({ suggestion: { ex, reason, note }, onPress }: { suggestion: Suggestion; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={['Swap to ' + ex.name, reason, note].filter(Boolean).join('. ')}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
      <Ionicons name="swap-horizontal" size={22} color={C.text} />
      <View style={styles.text}>
        <Txt v="h2">{ex.name}</Txt>
        <Txt v="small">{reason}</Txt>
        {note ? <Txt v="caption">{note}</Txt> : null}
      </View>
    </Pressable>
  );
}

const GO_ON = 'Leave it out today and go on with the next exercise.';

/** What is easier on the joints an exercise loads, a heading for each. Says so when there is nothing. */
export function EasierSwaps({
  groups,
  stop,
  onSwap,
}: {
  groups: readonly EasierGroup[];
  /** The exercise is stopped for today, so without a swap it is left out. */
  stop?: boolean;
  onSwap: (exerciseId: string) => void;
}) {
  if (groups.length === 0) return <Txt v="small">There is no easier version to suggest. {GO_ON}</Txt>;
  const nothing = groups.every((g) => g.suggestions.length === 0);
  return groups.map(({ joints, suggestions }) => (
    <View key={joints.join()} style={{ gap: 2 }}>
      <Txt v="label" accessibilityRole="header">
        Easier on the {jointNames(joints)}
      </Txt>
      {suggestions.map((s) => (
        <SwapRow key={s.ex.id} suggestion={s} onPress={() => onSwap(s.ex.id)} />
      ))}
      {suggestions.length === 0 ? (
        <Txt v="small">
          Nothing in the Library trains this muscle with less load on the {jointNames(joints, 'or')}.
          {!stop ? '' : nothing ? ` ${GO_ON}` : ' If it hurts there, leave it out today.'}
        </Txt>
      ) : null}
    </View>
  ));
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, minHeight: SIZE.touch, paddingVertical: 6 },
  text: { flex: 1, gap: 1 },
});
