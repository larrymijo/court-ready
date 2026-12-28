import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Txt } from '@/components/ui';
import { pressedState } from '@/lib/a11y';
import type { DayLog } from '@/lib/types';
import { C, R, SIZE, T } from '@/theme';

type Rested = NonNullable<DayLog['rested']>;
const SCORES: Rested[] = [1, 2, 3, 4, 5];

/** How rested, 1 to 5. Tap the chosen one again to clear it. */
export function RestedPicker({ value, onChange }: { value?: Rested; onChange: (v: Rested | null) => void }) {
  return (
    <View style={styles.row}>
      <Txt v="small" style={{ width: 56 }}>Rested</Txt>
      {SCORES.map((n) => {
        const on = value === n;
        return (
          <Pressable
            key={n}
            accessibilityRole="button"
            accessibilityLabel={`Rested ${n} of 5`}
            {...pressedState(on)}
            onPress={() => onChange(on ? null : n)}
            style={[styles.cell, on && { backgroundColor: C.text }]}>
            <Text style={[styles.num, on && { color: C.onAccent }]}>{n}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cell: { flex: 1, height: SIZE.touch, borderRadius: R.small, backgroundColor: C.control, alignItems: 'center', justifyContent: 'center' },
  num: { ...T.body, fontWeight: '600', color: C.text },
});
