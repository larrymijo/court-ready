import { useState } from 'react';

import { EditorField, EditorHeading, EditorPage, EditorSelect, useOpenDraft } from '@/components/plan/Editor';
import { Txt } from '@/components/ui';
import { PLAN_NAME_MAX_LENGTH } from '@/lib/planEdit';
import { useStore } from '@/store/useStore';

export default function NewPlanScreen() {
  const plans = useStore((s) => s.plans);
  const hasDraft = useStore((s) => !!s.planDraft);
  const [name, setName] = useState('');
  const [source, setSource] = useState('');
  const [problem, setProblem] = useState<string>();
  const { openDraft, confirmation } = useOpenDraft();
  const create = () => {
    if (!name.trim()) {
      setProblem('Give your plan a name.');
      return;
    }
    openDraft(source || undefined, !!source, name);
  };
  return (
    <EditorPage primary={{ title: 'Create draft', onPress: create }} problem={problem}>
      <EditorHeading label="Plans" title="New plan" />
      <EditorField label="Plan name" value={name} placeholder="My training week" maxLength={PLAN_NAME_MAX_LENGTH}
        onChangeText={(text) => { setName(text); setProblem(undefined); }} />
      <EditorSelect label="Start from" value={source} onChange={setSource}
        options={[{ value: '', label: 'Blank week' }, ...plans.map((plan) => ({ value: plan.id, label: `Copy of ${plan.name}` }))]} />
      {hasDraft ? <Txt v="caption">Starting a new draft replaces your current draft.</Txt> : null}
      {confirmation}
    </EditorPage>
  );
}
