import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { EditorField, EditorHeading, EditorMissing, EditorNumber, EditorPage, EditorSelect, useDraft } from '@/components/plan/Editor';
import { Button, Row } from '@/components/ui';
import { removeWorkoutItem, setSuperset, updateWorkoutItem } from '@/lib/planEdit';
import { exerciseRepPatch, exerciseRepValue, type RepEdits } from '@/lib/planEditorView';
import { findWorkout } from '@/lib/plans';
import { useExerciseLookup } from '@/store/useExerciseLookup';
import { S } from '@/theme';

export default function EditExerciseScreen() {
  const { workoutId, itemKey, day } = useLocalSearchParams<{ workoutId?: string; itemKey?: string; day?: string }>();
  const { draft, edit } = useDraft();
  const lookup = useExerciseLookup();
  const [reps, setReps] = useState<RepEdits>({});
  const [showProblem, setShowProblem] = useState(false);
  if (!draft) return <EditorMissing />;
  const workout = workoutId && findWorkout(draft, workoutId);
  const index = workout ? workout.items.findIndex((item) => item.key === itemKey) : -1;
  if (!workout || index < 0) return <EditorMissing title="This draft exercise is unavailable." />;
  const item = workout.items[index];
  const previous = workout.items[index - 1];
  const patch = (value: Parameters<typeof updateWorkoutItem>[3]) =>
    edit((plan) => updateWorkoutItem(plan, workout.id, item.key, value));
  const updateReps = (key: keyof RepEdits, value?: number) => {
    const next = { ...reps, [key]: value };
    setReps(next);
    const range = exerciseRepPatch(item, next);
    if (range) patch(range);
  };
  const back = () => router.dismissTo({ pathname: '/plans/editor/gym', params: { workoutId: workout.id, day: day ?? '' } });
  const problem = exerciseRepPatch(item, reps) ? undefined : 'Check the sets, rest and rep range.';
  const done = () => problem ? setShowProblem(true) : back();
  return (
    <EditorPage primary={{ title: 'Done', onPress: done }} problem={showProblem ? problem : undefined}>
      <EditorHeading label={workout.name} title={lookup.get(item.exerciseId).name} />
      <EditorNumber label="Sets" value={item.sets} min={1} max={10} onChange={(sets) => patch({ sets })} />
      <Row gap={S.md} align="stretch">
        <EditorNumber label="Minimum reps" value={exerciseRepValue(item, reps, 'repsMin')} min={1} max={100} optional
          onChange={(value) => updateReps('repsMin', value)} />
        <EditorNumber label="Maximum reps" value={exerciseRepValue(item, reps, 'repsMax')} min={1} max={999} optional
          onChange={(value) => updateReps('repsMax', value)} />
      </Row>
      <EditorNumber label="Rest in seconds" value={item.restSec} max={600} onChange={(restSec) => patch({ restSec })} />
      <EditorField label="Effort · reps in reserve" value={item.rir} maxLength={80} onChangeText={(rir) => patch({ rir })} />
      <EditorSelect label="Superset with previous exercise" value={item.group && item.group === previous?.group ? 'yes' : 'no'}
        options={[{ value: 'no', label: 'Separate exercise' }, ...(previous ? [{ value: 'yes', label: 'Pair with previous exercise' }] : [])]}
        onChange={(choice) => {
          if (choice === 'yes' && previous) edit((plan) => setSuperset(plan, workout.id, [previous.key, item.key], true));
          if (choice === 'no' && item.group && item.group === previous?.group) {
            edit((plan) => setSuperset(plan, workout.id, [item.key], false));
          }
        }} />
      <Button title="Remove exercise" variant="danger" onPress={() => {
        edit((plan) => removeWorkoutItem(plan, workout.id, item.key));
        back();
      }} />
    </EditorPage>
  );
}
