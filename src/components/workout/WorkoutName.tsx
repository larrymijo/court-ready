import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import Ionicons from '@/components/Icon';
import { Txt } from '@/components/ui';
import { useStore } from '@/store/useStore';
import { C, S, T } from '@/theme';

/** The name of the workout in progress. Tap it to change it. Large above an empty workout, small below a planned one. */
export function WorkoutName({ name, large }: { name: string; large?: boolean }) {
  const renameWorkout = useStore((s) => s.renameWorkout);
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <TextInput
        autoFocus
        value={name}
        onChangeText={renameWorkout}
        onBlur={() => setEditing(false)}
        onSubmitEditing={() => setEditing(false)}
        accessibilityLabel="Workout name"
        enterKeyHint="done"
        style={[styles.input, large ? T.hero : T.rowTitle, { color: C.text }]}
      />
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}. Tap to rename.`}
      onPress={() => setEditing(true)}
      style={({ pressed }) => [styles.row, large ? { justifyContent: 'space-between' } : { gap: S.md }, pressed && { opacity: 0.7 }]}>
      {large ? null : <Ionicons name="create-outline" size={20} color={C.textMuted} style={styles.icon} />}
      <Txt v={large ? 'hero' : 'h2'}>{name}</Txt>
      {large ? <Ionicons name="create-outline" size={20} color={C.textMuted} style={styles.end} /> : <View />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52 },
  icon: { width: 30, textAlign: 'center' },
  end: { paddingHorizontal: 2 },
  input: { minHeight: 52, paddingVertical: 2, borderBottomWidth: 1, borderBottomColor: C.text },
});
