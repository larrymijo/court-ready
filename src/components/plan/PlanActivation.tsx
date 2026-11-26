import { router } from 'expo-router';
import { useState } from 'react';

import { Sheet } from '@/components/ui';
import { addDaysISO, mondayOfISO, parseISODate, todayISO } from '@/lib/dates';
import { formatShortDate } from '@/lib/format';
import { planFacts, planStanding, weekOfText } from '@/lib/planView';
import type { Plan } from '@/lib/types';
import { useStore } from '@/store/useStore';

export function usePlanActivation(plan: Plan | undefined, chooseStart = false) {
  const state = useStore((s) => plan && s.planState[plan.id]);
  const inUse = useStore((s) => s.activePlanId === plan?.id);
  const [ask, setAsk] = useState<'start' | 'continue' | null>(null);
  if (!plan) return { useThisPlan: () => {}, activation: null };

  const today = todayISO();
  const thisMonday = mondayOfISO(today);
  const nextMonday = addDaysISO(thisMonday, 7);
  const standing = planStanding(plan, state, inUse, today);
  const dateText = (iso: string) => formatShortDate(parseISODate(iso).getTime());
  const activate = (start: string) => {
    if (useStore.getState().activatePlan(plan.id, start)) router.navigate('/plan');
  };
  const useThisPlan = () => {
    if (chooseStart || planFacts(plan).hasRhythm) setAsk(standing.status === 'paused' ? 'continue' : 'start');
    else activate('continue');
  };
  const activation = (
    <>
      <Sheet visible={ask === 'start'} title="When does week 1 start?"
        subtitle={planFacts(plan).hasRhythm ? `${plan.name} has weeks that change. Pick the Monday it begins.` : undefined}
        onClose={() => setAsk(null)} actions={[
          { label: 'This Monday', hint: dateText(thisMonday), onPress: () => activate(thisMonday) },
          { label: 'Next Monday', hint: dateText(nextMonday), onPress: () => activate(nextMonday) },
        ]} />
      <Sheet visible={ask === 'continue' && standing.status === 'paused'} title={`Use ${plan.name}`}
        subtitle={standing.status === 'paused' ? `You left it in ${weekOfText(standing.week, standing.cycleLength)}.` : undefined}
        onClose={() => setAsk(null)} actions={standing.status === 'paused' ? [
          { label: `Continue at week ${standing.week}`, hint: 'Back to the week you left it in.', onPress: () => activate('continue') },
          { label: 'Start again at week 1', hint: `From ${dateText(thisMonday)}.`, onPress: () => activate(thisMonday) },
        ] : []} />
    </>
  );
  return { useThisPlan, activation };
}
