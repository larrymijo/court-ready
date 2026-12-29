import { useState } from 'react';
import { Pressable, StyleSheet, TextInput } from 'react-native';

import Ionicons from '@/components/Icon';
import { Txt, fieldStyle } from '@/components/ui';
import { useStore } from '@/store/useStore';
import { C, S, T } from '@/theme';

/** Changes the name of the workout in progress: as its title above an empty workout, as a line below any other. */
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
        selectTextOnFocus
        style={[fieldStyle, styles.input, large && T.hero]}
      />
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={large ? `${name}. Tap to rename.` : 'Rename workout'}
      onPress={() => setEditing(true)}
      style={({ pressed }) => [styles.row, large ? { justifyContent: 'space-between' } : { gap: S.md }, pressed && { opacity: 0.7 }]}>
      {large ? null : <Ionicons name="create-outline" size={20} color={C.textMuted} style={styles.icon} />}
      <Txt v={large ? 'hero' : 'h2'}>{large ? name : 'Rename workout'}</Txt>
      {large ? <Ionicons name="create-outline" size={20} color={C.textMuted} style={styles.end} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52 },
  icon: { width: 30, textAlign: 'center' },
  end: { paddingHorizontal: 2 },
  input: { minHeight: 52, marginVertical: S.xs },
});
