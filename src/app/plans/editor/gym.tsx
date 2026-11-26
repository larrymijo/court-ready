import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ItemBadge } from '@/components/ItemBadge';
import { EditorField, EditorHeading, EditorMissing, EditorNumber, EditorPage, EditorSelect, useDraft } from '@/components/plan/Editor';
import { Button, Card, ListRow, SectionTitle, Txt } from '@/components/ui';
import { DAY_LONG } from '@/data/schedule';
import { formatClock } from '@/lib/format';
import { suggestChecklists, updateGymWorkout } from '@/lib/planEdit';
import { checklistChoices, editorDay } from '@/lib/planEditorView';
import { findWorkout } from '@/lib/plans';
import { repsText } from '@/lib/program';
import type { GymWorkout } from '@/lib/types';
import { cooldownOf } from '@/lib/workoutPlan';
import { useExerciseLookup } from '@/store/useExerciseLookup';
import { useStore } from '@/store/useStore';

export default function EditGymScreen() {
  const { day: rawDay, workoutId } = useLocalSearchParams<{ day?: string; workoutId?: string }>();
  const day = editorDay(rawDay);
  const { draft, edit } = useDraft();
  const lookup = useExerciseLookup();
  const [problem, setProblem] = useState(false);
  if (!draft) return <EditorMissing />;
  const workout = workoutId && findWorkout(draft, workoutId);
  if (!workout) return <EditorMissing title="This draft workout is unavailable." />;
  const patch = (value: Parameters<typeof updateGymWorkout>[2]) =>
    edit((plan) => updateGymWorkout(plan, workout.id, value));
  const gymProblem = (value: GymWorkout) => !value.name.trim() ? 'Give this workout a name.'
    : !value.items.length ? 'Pick at least one exercise.' : undefined;
  const done = () => {
    const current = useStore.getState().planDraft;
    const updated = current && findWorkout(current, workout.id);
    if (!updated) return;
    if (gymProblem(updated)) {
      setProblem(true);
      return;
    }
    if (day >= 0) router.dismissTo({ pathname: '/plans/editor/day', params: { day } });
    else router.dismissTo('/plans/editor/week');
  };
  const suggestion = suggestChecklists(workout, lookup.find);
  return (
    <EditorPage primary={{ title: 'Done', onPress: done }} problem={problem ? gymProblem(workout) : undefined}>
      <EditorHeading label={DAY_LONG[day]} title={workout.name || 'New gym workout'} />
      <EditorField label="Workout name" value={workout.name} maxLength={80} onChangeText={(name) => patch({ name })} />
      <EditorField label="Focus" value={workout.focus} maxLength={80} placeholder="e.g. Chest and triceps"
        onChangeText={(focus) => patch({ focus })} />
      <EditorNumber label="Planned minutes" value={workout.minutes} min={1} max={600}
        onChange={(minutes) => { if (minutes !== undefined) patch({ minutes }); }} />
      <SectionTitle title="Exercises" right={<Button title="Add exercises" variant="ghost" onPress={() =>
        router.push({ pathname: '/exercises', params: { draft: draft.id, workoutId: workout.id, day } })} />} />
      <Card variant={workout.items.length ? 'list' : undefined}>
        {workout.items.length ? workout.items.map((item, index) => (
          <ListRow key={item.key} title={lookup.get(item.exerciseId).name}
            subtitle={`${item.sets} × ${repsText(item, item.perSide)} · ${formatClock(item.restSec)} rest${item.group ? ' · Superset' : ''}`}
            leading={<ItemBadge label={String(index + 1)} superset={!!item.group} />} chevron
            divider={index < workout.items.length - 1}
            onPress={() => router.push({ pathname: '/plans/editor/exercise', params: { day, workoutId: workout.id, itemKey: item.key } })} />
        )) : <Txt v="small">Select one or more exercises from the Library.</Txt>}
      </Card>
      <SectionTitle title="Checklists" />
      <EditorSelect label="Warm-up" value={workout.warmup}
        options={checklistChoices('gym', 'warmup', suggestion.warmup)} onChange={(warmup) => patch({ warmup })} />
      <EditorSelect label="Cool-down" value={workout.cooldown ?? cooldownOf(workout)?.id ?? ''}
        options={checklistChoices('gym', 'cooldown', suggestion.cooldown)} onChange={(cooldown) => patch({ cooldown })} />
    </EditorPage>
  );
}
