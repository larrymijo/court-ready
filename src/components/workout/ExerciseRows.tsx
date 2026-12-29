// The exercises of a workout as lines of one list: what is done, and what is still to come.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Check, Txt } from '@/components/ui';
import { formatKg, formatSet, plural } from '@/lib/format';
import { loadText, setsText, type SetGoal } from '@/lib/progression';
import type { ExerciseDef, WorkoutSet } from '@/lib/types';
import { C, S, T } from '@/theme';

/** An exercise's number: white when it is the one to do now, outlined for the partners of a superset. */
export function NumberBadge({ label, superset, now }: { label: string; superset?: boolean; now?: boolean }) {
  return (
    <View style={[styles.badge, now ? styles.badgeNow : superset ? styles.badgeSuperset : styles.badgePlain]}>
      <Text style={[styles.badgeText, now && { color: C.onAccent }]}>{label}</Text>
    </View>
  );
}

/** The sets as small boxes with their reps: white once done. */
function SetPills({ sets, planned }: { sets: readonly WorkoutSet[]; planned: readonly SetGoal[] }) {
  return sets.map((s, i) =>
    s.type === 'warmup' ? null : (
      <View key={s.id} style={[styles.pill, s.done && { backgroundColor: C.text }]}>
        <Text style={[styles.pillText, s.done && { color: C.onAccent }]}>{planned[i]?.reps ?? '–'}</Text>
      </View>
    ),
  );
}

/** "28 kg", "26–28 kg" when the sets differ, "BW", or nothing for an exercise without weight. */
function weightText(ex: ExerciseDef, sets: readonly WorkoutSet[], planned: readonly SetGoal[]): string {
  if (ex.tracking !== 'weight_reps') return '';
  const weights = [...new Set(planned.filter((_, i) => sets[i]?.type === 'normal').map((p) => p.weight))];
  if (weights.length <= 1) {
    const weight = weights[0] ?? null;
    return weight === null && ex.equipment !== 'bodyweight' ? 'First time' : loadText(ex, weight);
  }
  const known = weights.map((w) => w ?? 0);
  return `${formatKg(Math.min(...known))}–${formatKg(Math.max(...known))} kg`;
}

/** An exercise that isn't open: its weight, and every set as a box. */
export function ExerciseRow({
  number,
  superset,
  ex,
  sets,
  planned,
  divider = true,
  tag,
  note,
  trailing,
  onPress,
}: {
  number: string;
  superset?: boolean;
  ex: ExerciseDef;
  sets: readonly WorkoutSet[];
  /** What each set was, or will be, logged as. */
  planned: readonly SetGoal[];
  divider?: boolean;
  /** At the end of the second line. */
  tag?: ReactNode;
  /** A third line. */
  note?: string;
  /** A button of its own at the end of the row. */
  trailing?: ReactNode;
  onPress: () => void;
}) {
  const weight = weightText(ex, sets, planned);
  const working = sets.filter((s) => s.type === 'normal');
  const done = working.filter((s) => s.done).length;
  return (
    <View style={[styles.row, divider && styles.divider]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${number}. ${ex.name}, ${done === working.length ? setsText(ex, planned) : `${done} of ${plural(working.length, 'set')} done${weight ? `, ${weight}` : ''}`}`}
        onPress={onPress}
        style={({ pressed }) => [styles.main, pressed && { opacity: 0.7 }]}>
        <NumberBadge label={number} superset={superset} />
        <View style={styles.text}>
          <Text style={styles.name}>{ex.name}</Text>
          <View style={styles.sets}>
            {weight ? <Txt v="small" style={styles.weight}>{weight}</Txt> : null}
            <SetPills sets={sets} planned={planned} />
            {tag ? <View style={styles.tag}>{tag}</View> : null}
          </View>
          {note ? <Txt v="small">{note}</Txt> : null}
        </View>
      </Pressable>
      {trailing}
    </View>
  );
}

/** An exercise whose sets are all done, or that was stopped: one line. */
export function DoneRow({ ex, sets, stopped, onPress }: { ex: ExerciseDef; sets: readonly WorkoutSet[]; stopped?: number | null; onPress: () => void }) {
  const working = sets.filter((s) => s.type === 'normal' && s.done);
  // Without "kg", so the name keeps its room.
  const text = stopped ? `Stopped, pain ${stopped}` : working.length > 0 ? setsText(ex, working).replaceAll(' kg × ', ' × ') : '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${ex.name}, done: ${text}`}
      onPress={onPress}
      style={({ pressed }) => [styles.done, styles.divider, pressed && { opacity: 0.7 }]}>
      <View style={styles.check}>
        <Check done={!stopped} />
      </View>
      <Text style={styles.doneName} numberOfLines={2}>
        {ex.name}
      </Text>
      <Txt v="small" numberOfLines={1} style={styles.doneSets}>
        {text}
      </Txt>
    </Pressable>
  );
}

/** "24 kg × 10", or "10 reps" while the weight of a first time isn't known. */
export function goalText(ex: ExerciseDef, { weight, reps }: SetGoal): string {
  if (reps == null) return '–';
  const unknown = weight == null && ex.tracking === 'weight_reps' && ex.equipment !== 'bodyweight';
  return unknown ? plural(reps, 'rep') : formatSet(ex, weight, reps);
}

const styles = StyleSheet.create({
  badge: { width: 30, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  badgePlain: { backgroundColor: C.control },
  badgeSuperset: { borderWidth: 1, borderColor: C.outline },
  badgeNow: { backgroundColor: C.text },
  badgeText: { ...T.secondary, lineHeight: 16, fontWeight: '700', color: C.text },
  pill: { minWidth: 32, height: 24, borderRadius: 8, paddingHorizontal: 7, backgroundColor: C.control, alignItems: 'center', justifyContent: 'center' },
  pillText: { ...T.secondary, lineHeight: 16, fontWeight: '600', color: C.textMuted },
  row: { flexDirection: 'row', alignItems: 'center' },
  divider: { borderBottomWidth: 1, borderBottomColor: C.control },
  main: { flex: 1, minHeight: 68, flexDirection: 'row', alignItems: 'flex-start', gap: S.md, paddingTop: 9, paddingBottom: 10 },
  text: { flex: 1, gap: 5, paddingTop: 2 },
  name: { ...T.rowTitle, color: C.text },
  sets: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  // The boxes of all exercises start in the same place.
  weight: { minWidth: 58, marginRight: S.xs },
  tag: { marginLeft: 'auto' },
  done: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: S.sm },
  check: { width: 30, marginRight: S.xs, alignItems: 'center' },
  doneName: { ...T.body, flex: 1, fontWeight: '600', color: C.textMuted },
  doneSets: { flexShrink: 0, maxWidth: '50%' },
});
