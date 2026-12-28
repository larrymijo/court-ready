import { Pressable, StyleSheet, Text, View } from 'react-native';

import Ionicons from '@/components/Icon';
import { NumInput } from '@/components/NumInput';
import { Check, Row, Txt } from '@/components/ui';
import { pressedState } from '@/lib/a11y';
import { formatSet, plural } from '@/lib/format';
import type { SetGoal } from '@/lib/progression';
import type { ExerciseDef, WorkoutSet } from '@/lib/types';
import { C, R, S, SIZE, T } from '@/theme';

function Badge({ label }: { label: string }) {
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>{label}</Text>
    </View>
  );
}

function rirText(rir: number | null): string {
  return rir == null ? '' : `RIR ${rir >= 3 ? '3+' : rir}`;
}

/** A set that isn't the current one: a done set to reopen, or a later set with its target in grey. */
export function SetLine({
  ex,
  set,
  label,
  planned,
  onOpen,
  onMenu,
}: {
  ex: ExerciseDef;
  set: WorkoutSet;
  /** "W" or the number of the working set. */
  label: string;
  planned: SetGoal;
  /** Reopens a done set. */
  onOpen: () => void;
  onMenu: () => void;
}) {
  // A first time has no weight yet: "6 reps", not "0 kg × 6".
  const noWeight = planned.weight == null && ex.tracking === 'weight_reps' && ex.equipment !== 'bodyweight';
  const text = planned.reps == null ? '–' : noWeight ? plural(planned.reps, 'rep') : formatSet(ex, planned.weight, planned.reps);
  const name = label === 'W' ? 'Warm-up set' : `Set ${label}`;
  return (
    <View style={styles.line}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Options for ${name.toLowerCase()}`} onPress={onMenu} style={styles.badgeTarget}>
        <Badge label={label} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={set.done ? `${name}: ${text}, done. Tap to change it.` : `${name}: ${text}, not done yet. Options.`}
        onPress={set.done ? onOpen : onMenu}
        style={({ pressed }) => [styles.lineMain, pressed && { opacity: 0.7 }]}>
        <Text style={[styles.lineText, !set.done && { color: C.textFaint }]} numberOfLines={1}>
          {text}
        </Text>
        {set.done ? <Txt v="caption">{rirText(set.rir)}</Txt> : null}
        <Check done={set.done} />
      </Pressable>
    </View>
  );
}

/** The warm-up as one line: an offer that one tap adds, or a summary once it is done. */
export function WarmupLine({ ex, sets, done, onPress }: { ex: ExerciseDef; sets: readonly SetGoal[]; done: boolean; onPress: () => void }) {
  const text = sets.map((s) => formatSet(ex, s.weight, s.reps, true).replace(' × ', '×')).join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={done ? `Warm-up done: ${text}. Tap to show the sets.` : `Add warm-up sets: ${text}`}
      onPress={onPress}
      style={({ pressed }) => [styles.line, { gap: 8 }, pressed && { opacity: 0.7 }]}>
      <View style={styles.badgeTarget}>
        <Badge label="W" />
      </View>
      <Text style={styles.warmup}>Warm-up</Text>
      <Txt v="caption" numberOfLines={1} style={{ flex: 1, textAlign: 'right' }}>
        {text}
      </Txt>
      <View style={styles.end}>
        <Ionicons name={done ? 'checkmark' : 'add'} size={20} color={done ? C.textFaint : C.text} />
      </View>
    </Pressable>
  );
}

/** A number with minus and plus. Tap the number to type it. */
function BigStepper({
  label,
  name,
  value,
  step,
  decimal,
  placeholder,
  onChange,
}: {
  label: string;
  /** For screen readers: "weight", "reps". */
  name: string;
  value: number | null;
  step: number;
  decimal?: boolean;
  placeholder?: string;
  onChange: (v: number | null) => void;
}) {
  const by = (d: number) => onChange(Math.max(0, Math.round(((value ?? 0) + d) * 100) / 100));
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.stepper}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Less ${name}`} onPress={() => by(-step)} style={({ pressed }) => [styles.step, pressed && styles.stepPressed]}>
          <Ionicons name="remove" size={22} color={C.text} />
        </Pressable>
        <NumInput
          value={value}
          onChange={onChange}
          decimal={!!decimal}
          placeholder={placeholder}
          accessibilityLabel={label}
          style={styles.number}
        />
        <Pressable accessibilityRole="button" accessibilityLabel={`More ${name}`} onPress={() => by(step)} style={({ pressed }) => [styles.step, pressed && styles.stepPressed]}>
          <Ionicons name="add" size={22} color={C.text} />
        </Pressable>
      </View>
    </View>
  );
}

const RIR = [0, 1, 2, 3];

/** The set to log now: weight and reps with steppers, and reps in reserve. */
export function CurrentSet({
  ex,
  set,
  title,
  planned,
  onWeight,
  onReps,
  onRir,
  onMenu,
}: {
  ex: ExerciseDef;
  set: WorkoutSet;
  /** "Set 2 of 3". */
  title: string;
  planned: SetGoal;
  onWeight: (v: number | null) => void;
  onReps: (v: number | null) => void;
  onRir: (v: number | null) => void;
  onMenu: () => void;
}) {
  const weighted = ex.tracking === 'weight_reps';
  return (
    <View style={styles.card}>
      <Row style={{ minHeight: SIZE.touch, marginVertical: -8 }}>
        <Txt v="label" color={C.text} style={{ flex: 1 }}>
          {title}
        </Txt>
        <Pressable accessibilityRole="button" accessibilityLabel="Set options" onPress={onMenu} style={styles.menu}>
          <Ionicons name="ellipsis-horizontal" size={20} color={C.textMuted} />
        </Pressable>
      </Row>
      <Row gap={10}>
        {weighted ? (
          <BigStepper
            label={ex.equipment === 'bodyweight' ? 'Added · kg' : 'Weight · kg'}
            name="weight"
            decimal
            value={planned.weight}
            step={ex.increment || 1}
            placeholder={ex.equipment === 'bodyweight' ? 'BW' : '–'}
            onChange={onWeight}
          />
        ) : null}
        <BigStepper
          label="Reps"
          name="reps"
          value={planned.reps}
          step={1}
          placeholder="–"
          onChange={(v) => onReps(v == null ? null : Math.round(v))}
        />
      </Row>
      {set.type === 'normal' ? (
        <Row gap={S.sm}>
          <Text style={[styles.fieldLabel, { width: 34 }]} accessibilityLabel="Reps in reserve">
            RIR
          </Text>
          {RIR.map((n) => {
            const on = set.rir === n || (n === 3 && (set.rir ?? 0) > 3);
            return (
              <Pressable
                key={n}
                accessibilityRole="button"
                accessibilityLabel={n === 3 ? '3 or more reps in reserve' : `${n} reps in reserve`}
                {...pressedState(on)}
                onPress={() => onRir(on ? null : n)}
                style={[styles.rir, on && { backgroundColor: C.text }]}>
                <Text style={[styles.rirText, on && { color: C.onAccent }]}>{n === 3 ? '3+' : n}</Text>
              </Pressable>
            );
          })}
        </Row>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', minHeight: SIZE.touch },
  lineMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: SIZE.touch, paddingLeft: S.xs, paddingRight: S.xs },
  lineText: { ...T.rowTitle, flex: 1, color: C.text },
  warmup: { ...T.body, fontWeight: '500', color: C.textMuted },
  end: { width: 28, alignItems: 'center', paddingRight: S.xs },
  // The badge lines up with the screen's content; the area that takes the tap is 44 px.
  badgeTarget: { width: SIZE.touch, height: SIZE.touch, marginLeft: -8, alignItems: 'center', justifyContent: 'center' },
  badge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 12, lineHeight: 16, fontWeight: '600', color: C.textMuted, fontVariant: ['tabular-nums'] },
  card: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.track, borderRadius: R.card, padding: 14, gap: S.md },
  menu: { width: SIZE.touch, height: SIZE.touch, marginRight: -10, alignItems: 'center', justifyContent: 'center' },
  fieldLabel: { ...T.smallest, fontWeight: '600', letterSpacing: 0.88, textTransform: 'uppercase', color: C.textFaint },
  stepper: {
    height: SIZE.control,
    borderRadius: R.control,
    backgroundColor: C.control,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
  },
  step: { width: SIZE.touch, height: SIZE.touch, borderRadius: R.small, alignItems: 'center', justifyContent: 'center' },
  stepPressed: { backgroundColor: C.track },
  number: { flex: 1, minWidth: 0, fontSize: 24, lineHeight: 28, fontWeight: '700', letterSpacing: -0.24, backgroundColor: 'transparent', paddingHorizontal: 0 },
  rir: { flex: 1, height: SIZE.touch, borderRadius: R.small, backgroundColor: C.control, alignItems: 'center', justifyContent: 'center' },
  rirText: { ...T.body, fontWeight: '600', color: C.text },
});
