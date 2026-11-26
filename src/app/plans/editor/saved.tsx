import { useLocalSearchParams } from 'expo-router';

import { EditorHeading, EditorMissing, EditorPage, useBackToPlans } from '@/components/plan/Editor';
import { usePlanActivation } from '@/components/plan/PlanActivation';
import { Button } from '@/components/ui';
import { useStore } from '@/store/useStore';

export default function PlanSavedScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const backToPlans = useBackToPlans();
  const plan = useStore((s) => s.plans.find((entry) => entry.id === id));
  const inUse = useStore((s) => s.activePlanId === id);
  const { useThisPlan, activation } = usePlanActivation(plan, true);
  if (!plan) return <EditorMissing title="This saved plan is unavailable." />;

  return (
    <EditorPage primary={inUse
      ? { title: 'Back to plans', onPress: backToPlans }
      : { title: 'Use this plan', onPress: useThisPlan }}>
      <EditorHeading label="Saved" title={plan.name}
        subtitle={inUse ? 'Your active plan now uses the saved week.' : 'Use this plan for your next workout?'} />
      {!inUse ? <Button title="Keep current plan" variant="secondary" onPress={backToPlans} /> : null}
      {activation}
    </EditorPage>
  );
}
