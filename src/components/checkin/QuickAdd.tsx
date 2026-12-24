import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { NumInput } from '@/components/NumInput';
import { ProgressBar, Row, Txt } from '@/components/ui';
import { formatCount } from '@/lib/dayLog';
import { C, R, S, SIZE, T } from '@/theme';

/** "1,640 of 2,100 kcal": what is logged in white, the target in grey. */
export function DayTotal({ value, target, unit }: { value?: number; target?: number; unit: string }) {
  return (
    <Txt v="small">
      <Text style={styles.value}>{value === undefined ? '–' : formatCount(value)}</Text>
      {target ? ` of ${formatCount(target)}` : ''}
      {unit ? ` ${unit}` : ''}
    </Txt>
  );
}

function Cell({ label, outlined, wide, accessibilityLabel, onPress }: {
  label: string;
  outlined?: boolean;
  wide?: boolean;
  accessibilityLabel?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.cell, outlined && styles.outlined, wide && { flex: 1.2 }, pressed && { opacity: 0.7 }]}>
      <Text style={styles.cellText} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

/** Calories or protein of a day: the total against its target, amounts to add with one tap, and typing. */
export function QuickAdd({
  title,
  unit,
  value,
  target,
  amounts,
  amountUnit = '',
  action,
  onAdd,
  onSet,
}: {
  title: string;
  unit: string;
  value?: number;
  target?: number;
  amounts: readonly number[];
  /** Behind the amount on a button: " g". */
  amountUnit?: string;
  /** A small button next to the title. */
  action?: ReactNode;
  onAdd: (amount: number) => void;
  /** Replaces the day's total; null when it is set to nothing. */
  onSet: (total: number | null) => void;
}) {
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState<number | null>(null);
  const finish = (save: (n: number) => void) => {
    if (typed !== null) save(typed);
    setTyped(null);
    setTyping(false);
  };
  return (
    <View style={{ gap: S.sm }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={S.xs}>
          <Txt v="h2">{title}</Txt>
          {action}
        </Row>
        <DayTotal value={value} target={target} unit={unit} />
      </Row>
      {target ? <ProgressBar value={(value ?? 0) / target} /> : null}
      {typing ? (
        <View style={styles.cells}>
          <NumInput autoFocus decimal={false} value={typed} onChange={setTyped} placeholder={unit} accessibilityLabel={`${title} in ${unit}`} style={styles.input} />
          <Cell label="Add" accessibilityLabel={`Add to ${title.toLowerCase()}`} onPress={() => finish(onAdd)} />
          <Cell wide label="Set total" accessibilityLabel={`Set as the day’s ${title.toLowerCase()}`} onPress={() => finish((n) => onSet(n === 0 ? null : n))} />
        </View>
      ) : (
        <View style={styles.cells}>
          {amounts.map((n) => (
            <Cell key={n} label={`+${n}${amountUnit}`} accessibilityLabel={`Add ${n} ${unit} to ${title.toLowerCase()}`} onPress={() => onAdd(n)} />
          ))}
          <Cell outlined label="Type" accessibilityLabel={`Type ${title.toLowerCase()}`} onPress={() => setTyping(true)} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  value: { fontWeight: '600', color: C.text },
  cells: { flexDirection: 'row', gap: 6 },
  cell: { flex: 1, height: SIZE.touch, borderRadius: R.small, backgroundColor: C.control, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  outlined: { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.outline },
  cellText: { ...T.pill, color: C.text },
  input: { flex: 1.8, minWidth: 0 },
});
