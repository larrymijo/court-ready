import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import Ionicons from '@/components/Icon';
import { NumInput } from '@/components/NumInput';
import { Check, Txt } from '@/components/ui';
import { useHoldToRepeat } from '@/components/useHoldToRepeat';
import { goalText } from '@/components/workout/ExerciseRows';
import { pressedState } from '@/lib/a11y';
import { formatKg } from '@/lib/format';
import type { SetGoal } from '@/lib/progression';
import type { ExerciseDef, WorkoutSet } from '@/lib/types';
import type { WarmupSet } from '@/lib/warmup';
import { C, R, S, SIZE, T } from '@/theme';

/** The number of a set. Tap it for what else can be done with the set. */
function SetBadge({ label, now, name, onPress }: { label: string; now?: boolean; name: string; onPress?: () => void }) {
  const badge = (
    <View style={[styles.badge, now && styles.badgeNow]}>
      <Text style={[styles.badgeText, now && { color: C.onAccent }]}>{label}</Text>
    </View>
  );
  if (!onPress) return <View style={styles.badgeTarget}>{badge}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Options for ${name}`} onPress={onPress} style={styles.badgeTarget}>
      {badge}
    </Pressable>
  );
}

function rirText(rir: number | null): string {
  return rir == null ? '' : `RIR ${rir >= 3 ? '3+' : rir}`;
}

/** A set that isn't open: done, or to come with its goal in grey. Tap it to change it; the circle at the end ticks and unticks it. */
export function SetRow({
  ex,
  set,
  label,
  planned,
  onTick,
  onOpen,
  onMenu,
}: {
  ex: ExerciseDef;
  set: WorkoutSet;
  /** The number of the working set. */
  label: string;
  planned: SetGoal;
  /** Missing in a finished workout: there the circle only shows that it was done. */
  onTick?: () => void;
  onOpen: () => void;
  onMenu?: () => void;
}) {
  const text = goalText(ex, planned);
  const name = `set ${label}`;
  return (
    <View style={styles.line}>
      <SetBadge label={label} name={name} onPress={onMenu} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Change ${name}: ${text}${set.done ? ', done' : ''}`}
        onPress={onOpen}
        style={({ pressed }) => [styles.lineMain, pressed && { opacity: 0.7 }]}>
        <Text style={[styles.lineText, !set.done && { color: C.textFaint }]} numberOfLines={1}>
          {text}
        </Text>
        {set.done ? <Txt v="small">{rirText(set.rir)}</Txt> : null}
        {onTick ? null : (
          <View style={styles.tick}>
            <Check done={set.done} size={26} />
          </View>
        )}
      </Pressable>
      {onTick ? (
        <Pressable
          accessibilityRole="checkbox"
          aria-checked={set.done}
          accessibilityLabel={`Set ${label}: ${text}`}
          onPress={onTick}
          style={({ pressed }) => [styles.tick, pressed && { opacity: 0.7 }]}>
          <Check done={set.done} size={26} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** One warm-up set of the ladder. */
export interface WarmupChip extends WarmupSet {
  key: string;
  done: boolean;
  onPress: () => void;
}

/** The warm-up sets in one row, light to heavy. The next one has a white edge. */
export function WarmupChips({ ex, chips, onSkip }: { ex: ExerciseDef; chips: readonly WarmupChip[]; onSkip: () => void }) {
  const next = chips.findIndex((c) => !c.done);
  if (next < 0) {
    return (
      <View style={styles.line}>
        <SetBadge label="W" name="the warm-up" />
        <Text style={[styles.lineText, { paddingLeft: S.xs }]} numberOfLines={1} accessibilityLabel={`Warm-up done: ${chips.map((c) => goalText(ex, c)).join(', ')}`}>
          {chips.map((c) => formatKg(c.weight)).join(' · ')} kg
        </Text>
        <View style={styles.tick}>
          <Check done size={26} />
        </View>
      </View>
    );
  }
  return (
    <View style={styles.warmup}>
      <View style={styles.warmupHead}>
        <Txt v="label">Warm-up sets</Txt>
        <Pressable accessibilityRole="button" accessibilityLabel="Skip the warm-up sets" onPress={onSkip} style={styles.skip}>
          <Txt v="small" style={{ fontWeight: '600' }}>
            Skip
          </Txt>
        </Pressable>
      </View>
      <View style={styles.chips}>
        {chips.map((c, i) => (
          <Pressable
            key={c.key}
            accessibilityRole="checkbox"
            aria-checked={c.done}
            accessibilityLabel={`Warm-up set: ${goalText(ex, c)}`}
            onPress={c.onPress}
            style={({ pressed }) => [styles.chip, c.done && { backgroundColor: C.text }, i === next && styles.chipNext, pressed && { opacity: 0.7 }]}>
            <Text style={[styles.chipWeight, c.done ? { color: C.onAccent } : i !== next && { color: C.textMuted }]}>{formatKg(c.weight)}</Text>
            <Text style={[styles.chipReps, c.done ? { color: C.onAccent } : i !== next && { color: C.textMuted }]}>× {c.reps}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** A number with minus and plus. Hold them to go on, or tap the number to type it. */
function BigStepper({
  unit,
  name,
  value,
  step,
  decimal,
  placeholder,
  onChange,
}: {
  /** Under the number: "kg", "reps". */
  unit: string;
  /** For screen readers: "weight", "reps". */
  name: string;
  value: number | null;
  step: number;
  decimal?: boolean;
  placeholder?: string;
  onChange: (v: number | null) => void;
}) {
  const by = (d: number) => onChange(Math.max(0, Math.round(((value ?? 0) + d) * 100) / 100));
  const less = useHoldToRepeat(() => by(-step));
  const more = useHoldToRepeat(() => by(step));
  return (
    <View style={styles.stepper}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Less ${name}`} {...less} style={({ pressed }) => [styles.step, pressed && styles.stepPressed]}>
        <Ionicons name="remove" size={20} color={C.text} />
      </Pressable>
      <View style={styles.value}>
        <NumInput value={value} onChange={onChange} decimal={!!decimal} placeholder={placeholder} accessibilityLabel={name === 'weight' ? 'Weight in kg' : 'Reps'} style={styles.number} />
        <Text style={styles.unit} aria-hidden>
          {unit}
        </Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`More ${name}`} {...more} style={({ pressed }) => [styles.step, pressed && styles.stepPressed]}>
        <Ionicons name="add" size={20} color={C.text} />
      </Pressable>
    </View>
  );
}

const RIR = [0, 1, 2, 3];

/** An iPhone that shows everything larger is 320 wide: weight and reps don't fit next to each other. */
const NARROW = 350;

/** The set to log now: weight and reps with steppers, and the reps left in reserve. */
export function SetEditor({
  ex,
  set,
  label,
  planned,
  aim,
  onWeight,
  onReps,
  onRir,
  onMenu,
}: {
  ex: ExerciseDef;
  set: Pick<WorkoutSet, 'type' | 'rir'>;
  /** "W" or the number of the working set. */
  label: string;
  planned: SetGoal;
  /** The reps in reserve that today asks for: the others are grey. */
  aim: [number, number] | null;
  onWeight: (v: number | null) => void;
  onReps: (v: number | null) => void;
  onRir: (v: number | null) => void;
  onMenu?: () => void;
}) {
  const narrow = useWindowDimensions().width < NARROW;
  return (
    <View style={styles.editor}>
      <View style={styles.editorRow}>
        <SetBadge label={label} now name={label === 'W' ? 'the warm-up set' : `set ${label}`} onPress={onMenu} />
        <View style={[styles.steppers, narrow && { flexDirection: 'column' }]}>
          {ex.tracking === 'weight_reps' ? (
            <BigStepper
              unit={ex.equipment === 'bodyweight' ? 'kg added' : 'kg'}
              name="weight"
              decimal
              value={planned.weight}
              step={ex.increment || 1}
              placeholder={ex.equipment === 'bodyweight' ? 'BW' : '–'}
              onChange={onWeight}
            />
          ) : null}
          <BigStepper unit="reps" name="reps" value={planned.reps} step={1} placeholder="–" onChange={(v) => onReps(v == null ? null : Math.round(v))} />
        </View>
      </View>
      {set.type === 'normal' ? (
        <View style={styles.editorRow}>
          <Text style={styles.rirLabel} accessibilityLabel="Reps in reserve">
            RIR
          </Text>
          <View style={styles.rirs}>
            {RIR.map((n) => {
              const on = set.rir === n || (n === 3 && (set.rir ?? 0) > 3);
              const asked = !aim || (n >= Math.min(3, aim[0]) && n <= aim[1]);
              const said = n === 3 ? '3 or more reps in reserve' : `${n} reps in reserve`;
              return (
                <Pressable
                  key={n}
                  accessibilityRole="button"
                  accessibilityLabel={aim && asked ? `${said}, as planned` : said}
                  {...pressedState(on)}
                  onPress={() => onRir(on ? null : n)}
                  style={({ pressed }) => [styles.rir, on && { backgroundColor: C.text }, pressed && { opacity: 0.7 }]}>
                  <Text style={[styles.rirText, !asked && { color: C.textFaint }, on && { color: C.onAccent }]}>{n === 3 ? '3+' : n}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', minHeight: 46 },
  lineMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 46, paddingLeft: S.xs },
  lineText: { ...T.rowTitle, flex: 1, color: C.text },
  tick: { width: SIZE.touch, height: 46, marginRight: -S.sm, alignItems: 'center', justifyContent: 'center' },
  // The badge lines up with the exercise's number; the area that takes the tap is 44 px.
  badgeTarget: { width: SIZE.touch, height: SIZE.touch, marginLeft: -S.sm, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  badge: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: C.outline, alignItems: 'center', justifyContent: 'center' },
  badgeNow: { backgroundColor: C.text, borderColor: C.text },
  badgeText: { ...T.secondary, lineHeight: 16, fontWeight: '700', color: C.text },
  warmup: { paddingBottom: S.sm },
  warmupHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: SIZE.touch, marginTop: -4 },
  skip: { height: SIZE.touch, minWidth: SIZE.touch, paddingHorizontal: S.sm, marginRight: -S.sm, justifyContent: 'center' },
  chips: { flexDirection: 'row', gap: 6 },
  chip: { flex: 1, minWidth: 0, height: 48, borderRadius: R.small, borderWidth: 1.5, borderColor: 'transparent', backgroundColor: C.control, alignItems: 'center', justifyContent: 'center' },
  chipNext: { borderColor: C.text },
  chipWeight: { ...T.body, lineHeight: 19, fontWeight: '700', color: C.text },
  chipReps: { fontSize: 12, lineHeight: 15, color: C.text, fontVariant: ['tabular-nums'] },
  editor: { gap: 6, paddingVertical: S.sm },
  editorRow: { flexDirection: 'row', alignItems: 'center' },
  steppers: { flex: 1, flexDirection: 'row', gap: S.sm },
  stepper: { flexGrow: 1, flexBasis: 0, minWidth: 0, minHeight: SIZE.button, height: SIZE.button, borderRadius: R.control, backgroundColor: C.control, flexDirection: 'row', alignItems: 'center' },
  step: { width: SIZE.touch, height: SIZE.button, borderRadius: R.control, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  stepPressed: { backgroundColor: C.track },
  value: { flex: 1, minWidth: 0, height: SIZE.button, justifyContent: 'center' },
  // The field fills the box, so all of it takes the tap; the unit stands in its lower part.
  number: { width: '100%', height: SIZE.button, paddingHorizontal: 0, paddingBottom: 14, fontSize: 21, lineHeight: 24, fontWeight: '700', backgroundColor: 'transparent' },
  unit: { position: 'absolute', left: 0, right: 0, bottom: 8, textAlign: 'center', pointerEvents: 'none', ...T.smallest, color: C.textMuted },
  rirLabel: { width: 36, fontSize: 12, lineHeight: 16, fontWeight: '600', color: C.textFaint, flexShrink: 0 },
  rirs: { flex: 1, flexDirection: 'row', gap: 6 },
  rir: { flex: 1, height: SIZE.touch, borderRadius: R.small, backgroundColor: C.control, alignItems: 'center', justifyContent: 'center' },
  rirText: { ...T.body, fontWeight: '600', color: C.text },
});
