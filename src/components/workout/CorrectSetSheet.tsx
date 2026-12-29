import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { NumberStepper } from '@/components/sport/NumberStepper';
import { Button, Chip, Row, Sheet, Txt } from '@/components/ui';
import { formatKg } from '@/lib/format';
import type { ExerciseDef, WorkoutSet } from '@/lib/types';
import { isUnusualWeight, missingFrom } from '@/lib/workoutFlow';
import type { SetCorrection } from '@/store/useStore';
import { C, S } from '@/theme';

const RIR = [0, 1, 2, 3];

/** Corrects one set of a finished workout: its weight, reps and reps in reserve, or takes it out. Also enters a new one. */
export function CorrectSetSheet({
  ex,
  set,
  title,
  usual,
  onSave,
  onDelete,
  onClose,
}: {
  ex: ExerciseDef;
  set: Pick<WorkoutSet, 'type' | 'weight' | 'reps' | 'rir'>;
  /** "Low-incline dumbbell press, set 2". */
  title: string;
  /** What is usually lifted. A new weight far from it is asked about once. */
  usual: number | null;
  onSave: (correction: SetCorrection) => void;
  /** Missing for a new set. */
  onDelete?: () => void;
  onClose: () => void;
}) {
  const [weight, setWeight] = useState(set.weight);
  const [reps, setReps] = useState(set.reps);
  const [rir, setRir] = useState(set.rir);
  const [askedAbout, setAskedAbout] = useState<number | null>(null);
  const weighted = ex.tracking === 'weight_reps';
  const unusual = weight !== set.weight && isUnusualWeight(weight, usual, ex.increment, set.type === 'warmup');
  const asking = unusual && askedAbout === weight;
  return (
    <Sheet visible title={title} onClose={onClose}>
      <View style={styles.body}>
        {weighted ? (
          <Row style={styles.line}>
            <Txt v="h2">{ex.equipment === 'bodyweight' ? 'Added weight' : 'Weight'}</Txt>
            <NumberStepper
              value={weight ?? undefined}
              onChange={(v) => setWeight(v ?? null)}
              unit="kg"
              step={ex.increment || 1}
              min={0}
              decimal
              decrementLabel="Less weight"
              incrementLabel="More weight"
              accessibilityLabel="Weight in kg"
            />
          </Row>
        ) : null}
        <Row style={styles.line}>
          <Txt v="h2">Reps</Txt>
          <NumberStepper
            value={reps ?? undefined}
            onChange={(v) => setReps(v === undefined ? null : Math.round(v))}
            step={1}
            min={1}
            decrementLabel="Fewer reps"
            incrementLabel="More reps"
            accessibilityLabel="Reps"
          />
        </Row>
        {set.type === 'normal' ? (
          <Row style={styles.line}>
            <Txt v="h2" accessibilityLabel="Reps in reserve">RIR</Txt>
            <Row gap={6}>
              {RIR.map((n) => {
                const on = rir === n || (n === 3 && (rir ?? 0) > 3);
                return (
                  <Chip
                    key={n}
                    label={n === 3 ? '3+' : String(n)}
                    accessibilityLabel={n === 3 ? '3 or more reps in reserve' : `${n} reps in reserve`}
                    selected={on}
                    onPress={() => setRir(on ? null : n)}
                    style={styles.rir}
                  />
                );
              })}
            </Row>
          </Row>
        ) : null}
        {asking ? (
          <Txt color={C.text} aria-live="polite" style={{ textAlign: 'center' }}>
            You usually lift about {formatKg(usual!)} kg.
          </Txt>
        ) : null}
        <Button
          title={asking ? `Save ${formatKg(weight!)} kg` : 'Save'}
          disabled={!!missingFrom(ex, { weight, reps })}
          onPress={() => (unusual && !asking ? setAskedAbout(weight) : onSave({ weight, reps, rir }))}
        />
        {onDelete ? <Button variant="danger" title="Delete this set" onPress={onDelete} style={{ alignSelf: 'center' }} /> : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: S.md, paddingHorizontal: S.sm, paddingTop: S.sm },
  line: { justifyContent: 'space-between', minHeight: 52 },
  rir: { paddingHorizontal: 0, width: 44, justifyContent: 'center' },
});
