import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ItemBadge } from '@/components/ItemBadge';
import { Button, Card, Check, EmptyState, ListRow, Row, SectionTitle, Tag, Txt } from '@/components/ui';
import { WarmupCard } from '@/components/workout/WarmupCard';
import type { Workout } from '@/lib/types';
import { isStopped } from '@/lib/workoutFlow';
import { workoutPhaseText } from '@/lib/workoutPlan';
import { useExerciseLookup } from '@/store/useExerciseLookup';
import { useStore } from '@/store/useStore';
import { C, S, T } from '@/theme';

/** The first page of a workout, and its overview: the warm-up checklist and every exercise to jump to. */
export function StartPage({
  workout,
  warmupKind,
  shortOnTime,
  onOpen,
  onAdd,
  onDiscard,
}: {
  workout: Workout;
  warmupKind: 'upper' | 'lower' | null;
  shortOnTime?: string;
  onOpen: (workoutExerciseId: string) => void;
  onAdd: () => void;
  onDiscard: () => void;
}) {
  const lookup = useExerciseLookup();
  const plans = useStore((s) => s.plans);
  const renameWorkout = useStore((s) => s.renameWorkout);
  const [editingName, setEditingName] = useState(false);
  const phaseText = workoutPhaseText(plans, workout);
  const started = workout.exercises.some((e) => e.sets.some((s) => s.done));

  return (
    <View style={{ gap: S.lg }}>
      <View style={{ gap: S.sm }}>
        {editingName ? (
          <TextInput
            autoFocus
            value={workout.name}
            onChangeText={renameWorkout}
            onBlur={() => setEditingName(false)}
            accessibilityLabel="Workout name"
            style={styles.nameInput}
            enterKeyHint="done"
          />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${workout.name}. Tap to rename.`}
            onPress={() => setEditingName(true)}
            style={styles.name}>
            <Txt v="hero">{workout.name}</Txt>
          </Pressable>
        )}
        {phaseText.tag || workout.gameMode ? (
          <Row gap={6} style={{ flexWrap: 'wrap' }}>
            {phaseText.tag ? <Tag label={phaseText.tag} /> : null}
            {workout.gameMode ? <Tag label="Game mode" /> : null}
          </Row>
        ) : null}
        {phaseText.rule ? <Txt v="small">{phaseText.rule}</Txt> : null}
      </View>

      {warmupKind ? <WarmupCard kind={warmupKind} folded={started} /> : null}

      {workout.exercises.length > 0 ? (
        <View style={{ gap: S.sm }}>
          <SectionTitle title="Exercises" />
          <Card variant="list">
            {workout.exercises.map((e, i) => {
              const done = e.sets.filter((s) => s.done).length;
              return (
                <ListRow
                  key={e.id}
                  leading={<ItemBadge label={e.itemKey ?? String(i + 1)} superset={!!e.group} />}
                  title={lookup.get(e.exerciseId).name}
                  subtitle={`${done} of ${e.sets.length} sets${isStopped(e) ? ` · stopped, pain ${e.pain}` : ''}`}
                  trailing={e.sets.length > 0 && done === e.sets.length ? <Check done /> : undefined}
                  onPress={() => onOpen(e.id)}
                  divider={i < workout.exercises.length - 1}
                />
              );
            })}
          </Card>
        </View>
      ) : (
        <EmptyState icon="barbell-outline" title="No exercises yet" body="Add your first exercise." />
      )}

      {shortOnTime ? <Txt v="caption">{shortOnTime}</Txt> : null}
      <Button title="Add exercise" icon="add" variant="outline" onPress={onAdd} />
      <Button title="Discard workout" variant="danger" onPress={onDiscard} />
    </View>
  );
}

const styles = StyleSheet.create({
  name: { minHeight: 44, justifyContent: 'center' },
  nameInput: { ...T.hero, color: C.text, borderBottomWidth: 1, borderBottomColor: C.text, minHeight: 44, paddingVertical: 2 },
});
