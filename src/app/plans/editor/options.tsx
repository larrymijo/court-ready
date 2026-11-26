import { router } from 'expo-router';
import { useState } from 'react';

import { EditorField, EditorHeading, EditorMissing, EditorNumber, EditorPage, EditorSelect, useDraft } from '@/components/plan/Editor';
import { Button, Row, SectionTitle, Sheet, Txt } from '@/components/ui';
import { renamePlan, setLighterWeek, setProgression, setTargets } from '@/lib/planEdit';
import type { PlanTargets } from '@/lib/types';
import { S } from '@/theme';
import { useStore } from '@/store/useStore';

export default function PlanOptionsScreen() {
  const { draft, edit } = useDraft();
  const [discard, setDiscard] = useState(false);
  const [problem, setProblem] = useState<string>();
  if (!draft) return <EditorMissing />;

  const target = (patch: Partial<PlanTargets>) => edit((plan) => setTargets(plan, { ...plan.targets, ...patch }));
  const done = () => {
    if (!useStore.getState().planDraft?.name.trim()) {
      setProblem('Give the plan a name.');
      return;
    }
    router.dismissTo('/plans/editor/week');
  };
  return (
    <EditorPage primary={{ title: 'Done', onPress: done }} problem={problem}>
      <EditorHeading label={draft.name || 'Untitled plan'} title="Plan options" />
      <EditorField label="Plan name" value={draft.name} maxLength={80}
        onChangeText={(name) => { edit((plan) => renamePlan(plan, name)); setProblem(undefined); }} />
      <EditorSelect label="Weight progression" value={draft.progression}
        options={[{ value: 'progress', label: 'Add reps, then weight' }, { value: 'maintain', label: 'Hold weights' }]}
        onChange={(value) => edit((plan) => setProgression(plan, value))} />
      {draft.cycle ? <Txt v="small">This example uses its {draft.cycle.phases.length}-week cycle.</Txt> : (
        <EditorSelect label="Lighter week" value={draft.lighterWeekEvery ?? 0}
          options={[{ value: 0, label: 'Off' }, ...[4, 5, 6, 7, 8].map((value) => ({ value, label: `Every ${value} weeks` }))]}
          onChange={(value) => edit((plan) => setLighterWeek(plan, value || null))} />
      )}
      <SectionTitle title="Optional targets" />
      <Row gap={S.md} align="stretch">
        <EditorNumber label="Calories per day" value={draft.targets?.kcal} max={20000} optional
          onChange={(kcal) => target({ kcal })} />
        <EditorNumber label="Protein, g per day" value={draft.targets?.proteinG} max={800} optional
          onChange={(proteinG) => target({ proteinG })} />
      </Row>
      <Row gap={S.md} align="stretch">
        <EditorNumber label="Steps per day" value={draft.targets?.steps} max={100000} optional
          onChange={(steps) => target({ steps })} />
        <EditorNumber label="Weight change, % / week" value={draft.targets?.weightPctPerWeek?.[0]} min={-10} max={10} decimal optional
          onChange={(value) => target({ weightPctPerWeek: value === undefined ? undefined : [value, value] })} />
      </Row>
      <Button title="Discard draft" variant="danger" onPress={() => setDiscard(true)} />
      <Sheet visible={discard} title="Discard draft?" subtitle="Your last saved plan stays available."
        onClose={() => setDiscard(false)} actions={[{ label: 'Discard draft', destructive: true, onPress: () => {
          useStore.getState().discardPlanDraft();
          router.dismissTo('/plans');
        } }]} />
    </EditorPage>
  );
}
