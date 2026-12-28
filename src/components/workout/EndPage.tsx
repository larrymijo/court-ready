import { StyleSheet, View } from 'react-native';

import { Button, Card, Row, Txt } from '@/components/ui';
import { exerciseLabel } from '@/lib/exerciseCatalog';
import { pressOnce } from '@/lib/pressOnce';
import { isWorkingSet } from '@/lib/stats';
import type { Workout } from '@/lib/types';
import { gapsText, gapsTitle, gapText, goalText, type Addition, type WeekGaps } from '@/lib/weekGaps';
import { currentSet, isStopped } from '@/lib/workoutFlow';
import { useStore } from '@/store/useStore';
import { C, S } from '@/theme';

/** After the last set of a workout: what to add for the muscles that end the week below plan. */
export function EndPage({ workout, gaps, onAdd }: { workout: Workout; gaps: WeekGaps; onAdd: () => void }) {
  // An exercise stopped for pain keeps the sets that were not done.
  const stopped = workout.exercises.some((e) => isStopped(e) && currentSet(e));
  return (
    <View style={{ gap: S.md }}>
      <View style={{ gap: S.xs }}>
        <Txt v="label" numberOfLines={1}>
          {workout.name} · {stopped ? 'last set done' : 'all sets done'}
        </Txt>
        <Txt v="h1" accessibilityRole="header">
          {gapsTitle(gaps)}
        </Txt>
      </View>
      <Txt v="small">{gapsText(gaps)}</Txt>
      {gaps.additions.map((a) => (
        <AdditionCard key={a.ex.id} addition={a} workout={workout} />
      ))}
      <Button variant="ghost" icon="add" title="Add another exercise" onPress={onAdd} style={{ alignSelf: 'center' }} />
    </View>
  );
}

function AdditionCard({ addition: a, workout }: { addition: Addition; workout: Workout }) {
  const addExercises = useStore((s) => s.addExercises);
  const removeExercise = useStore((s) => s.removeExercise);
  const added = workout.exercises.find((e) => e.exerciseId === a.ex.id);
  const done = added?.sets.filter(isWorkingSet).length ?? 0;
  const left = added?.sets.filter((s) => !s.done).length ?? 0;
  const have = a.have + done;
  const share = Math.min(1, have / a.planned);
  const toDo = Math.min(1 - share, left / a.planned);
  return (
    <Card style={{ gap: 14 }}>
      <View style={{ gap: S.sm }}>
        <Row align="baseline">
          <Txt v="small" style={{ flex: 1, fontWeight: '600' }}>
            {exerciseLabel(a.muscle)}
          </Txt>
          <Txt v="small">
            {gapText({ have, planned: a.planned })}
            {left > 0 ? `, ${left} to do` : ''}
          </Txt>
        </Row>
        {/* The words above say the same. */}
        <View style={styles.bar} aria-hidden>
          <View style={[styles.part, { flex: share, backgroundColor: C.text }]} />
          {toDo > 0 ? <View style={[styles.part, { flex: toDo, backgroundColor: C.mid }]} /> : null}
          <View style={{ flex: Math.max(0, 1 - share - toDo) }} />
        </View>
      </View>
      <Row gap={S.md}>
        <View style={{ flex: 1, gap: 1 }}>
          <Txt v="h2">{a.ex.name}</Txt>
          <Txt v="small">{goalText(a)}</Txt>
          <Txt v="caption">{a.reason}</Txt>
        </View>
        {added ? (
          <Button
            size="pill"
            variant="outline"
            icon="checkmark"
            title={left > 0 ? 'Added' : 'Done'}
            accessibilityLabel={left > 0 ? `${a.ex.name} added. Tap to take it out again.` : `${a.ex.name} done`}
            disabled={done > 0}
            style={{ paddingHorizontal: S.md }}
            // Add and Added stand in the same place: a double tap would undo itself.
            onPress={() => pressOnce(() => removeExercise(added.id))}
          />
        ) : (
          <Button
            size="pill"
            variant="secondary"
            icon="add"
            title="Add"
            accessibilityLabel={`Add ${a.ex.name}`}
            onPress={() => pressOnce(() => addExercises([a.ex.id], { [a.ex.id]: { target: a.target, restSec: a.restSec } }))}
          />
        )}
      </Row>
    </Card>
  );
}

const styles = StyleSheet.create({
  bar: { height: 4, borderRadius: 2, backgroundColor: C.track, flexDirection: 'row', gap: 2, overflow: 'hidden' },
  part: { height: 4, borderRadius: 2 },
});
