import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { PickerBox } from '@/components/sport/PickerField';
import { Sheet, Txt } from '@/components/ui';
import { isoFromTimestamp, todayISO } from '@/lib/dates';
import { formatDate, plural } from '@/lib/format';
import { confirm } from '@/lib/platform';
import { clockHHMM, startTimeMs } from '@/lib/sportClock';
import type { Workout } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { C, R, S, T } from '@/theme';

const LENGTHS = [30, 45, 60, 75, 90, 120];

/** Which workout it was, and when: the top of a past workout. */
export function PastFields({ workout }: { workout: Workout }) {
  const plans = useStore((s) => s.plans);
  const activePlanId = useStore((s) => s.activePlanId);
  const startPast = useStore((s) => s.startPast);
  const setPastTime = useStore((s) => s.setPastTime);
  const [sheet, setSheet] = useState<'workout' | 'length' | null>(null);

  const plan = plans.find((p) => p.id === (workout.planId ?? activePlanId));
  const minutes = Math.max(1, Math.round(((workout.finishedAt ?? workout.startedAt) - workout.startedAt) / 60_000));
  const date = isoFromTimestamp(workout.startedAt);
  const time = clockHHMM(workout.startedAt);

  const setTime = (day: string, clock: string) => {
    const at = startTimeMs(day, clock);
    // A workout of tomorrow isn't a past one.
    if (at !== null) setPastTime(Math.min(at, Date.now()), minutes);
  };
  const choose = async (workoutId: string | undefined) => {
    if (workoutId === workout.sessionId) return;
    const ticked = workout.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
    if (ticked > 0 && !(await confirm('Change the workout?', `${plural(ticked, 'ticked set')} ${ticked === 1 ? 'goes' : 'go'} with it.`, 'Change it', true, 'Keep it'))) return;
    startPast({ startedAt: workout.startedAt, minutes, ...(workoutId ? { planId: plan?.id, workoutId } : {}) });
  };

  return (
    <View style={styles.fields}>
      <Field label="Workout" value={workout.name} onPress={() => setSheet('workout')} />
      <View style={styles.row}>
        <PickerBox kind="date" label="Day" text={formatDate(workout.startedAt)} value={date} max={todayISO()} onChange={(day) => setTime(day, time)} style={styles.day} />
        <PickerBox kind="time" label="Start" text={time} value={time} onChange={(clock) => setTime(date, clock)} style={styles.start} />
        <Field label="Length" value={`${minutes} min`} onPress={() => setSheet('length')} style={styles.length} />
      </View>
      <Sheet
        visible={sheet === 'workout'}
        title="Which workout was it?"
        subtitle={plan?.name}
        actions={[
          ...(plan?.workouts ?? []).map((w) => ({ label: w.name, hint: w.focus, onPress: () => void choose(w.id) })),
          { label: 'Another workout', hint: 'Starts empty: add what you did', onPress: () => void choose(undefined) },
        ]}
        onClose={() => setSheet(null)}
      />
      <Sheet
        visible={sheet === 'length'}
        title="How long did it take?"
        actions={LENGTHS.map((n) => ({ label: `${n} min`, onPress: () => setPastTime(workout.startedAt, n) }))}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

function Field({ label, value, onPress, style }: { label: string; value: string; onPress: () => void; style?: ViewStyle }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}. Tap to change.`} onPress={onPress} style={({ pressed }) => [styles.field, style, pressed && { opacity: 0.7 }]}>
      <Txt v="small" style={{ fontSize: 12, lineHeight: 16 }}>{label}</Txt>
      <Text style={styles.value} numberOfLines={1}>{value}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fields: { gap: S.sm, paddingTop: S.xs, paddingBottom: 10 },
  // On a narrow phone the length goes to a line of its own.
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
  day: { flexGrow: 1.6, flexBasis: 118 },
  start: { flexGrow: 1, flexBasis: 80 },
  length: { flexGrow: 1, flexBasis: 92 },
  field: { minHeight: 58, borderRadius: R.control, backgroundColor: C.control, paddingHorizontal: S.md, justifyContent: 'center' },
  value: { ...T.rowTitle, color: C.text },
});
