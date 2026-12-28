import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { ExerciseList } from '@/components/ExerciseList';
import { BOTTOM_BAR_SPACE, BottomBar, Button, Screen, Txt } from '@/components/ui';
import { currentWeekGaps, useSuggestContext } from '@/components/workout/useSuggestions';
import { getExercise } from '@/lib/exerciseCatalog';
import { plural } from '@/lib/format';
import { findWorkout } from '@/lib/plans';
import { swapList } from '@/lib/suggest';
import type { ExerciseDef } from '@/lib/types';
import { additionSuggestion } from '@/lib/weekGaps';
import { useStore } from '@/store/useStore';
import { C } from '@/theme';

/** How many swaps the picker recommends. */
const MAX_RECOMMENDED = 6;

export default function ExercisesScreen() {
  const { pick, swap, to, planId, workoutId, draft, day } = useLocalSearchParams<{
    /** A finished workout to add an exercise to. */
    to?: string;
    pick?: string; swap?: string; planId?: string; workoutId?: string; draft?: string; day?: string;
  }>();
  const active = useStore((s) => s.active);
  const plan = useStore((s) => draft
    ? (s.planDraft?.id === draft ? s.planDraft : undefined)
    : s.plans.find((p) => p.id === planId));
  const custom = useStore((s) => s.customExercises);
  const addExercises = useStore((s) => s.addExercises);
  const addPlanExercises = useStore((s) => s.addPlanExercises);
  const addDraftExercises = useStore((s) => s.addDraftExercises);
  const swapExercise = useStore((s) => s.swapExercise);
  const [selected, setSelected] = useState<string[]>([]);
  const committed = useRef(false);
  const targetPlanWorkout = plan && workoutId ? findWorkout(plan, workoutId) : undefined;
  const swapping = swap && !draft ? active?.exercises.find((e) => e.id === swap) : undefined;
  const swappingDef = swapping && getExercise(swapping.exerciseId, custom);
  const excludedIds = targetPlanWorkout
    ? new Set(targetPlanWorkout.items.map((i) => i.exerciseId))
    : swappingDef ? new Set([swappingDef.id]) : undefined;
  const pickingForPlan = !!(draft || planId || workoutId);
  const context = useSuggestContext(active);
  // For a workout: what the week is missing, as it stands when the list opens. A plan gets no advice here.
  const [additions] = useState(() => (pick && !pickingForPlan ? currentWeekGaps().additions : []));
  const recommended = swappingDef
    ? swapList(swappingDef, context, swapping.pain ?? context.last.get(swappingDef.id)?.pain ?? null).slice(0, MAX_RECOMMENDED)
    : additions.map(additionSuggestion);
  const multi = !!pick || pickingForPlan;
  const title = swappingDef ? `Swap ${swappingDef.name}` : to ? 'Add an exercise' : multi ? 'Add exercises' : 'Exercises';

  function returnToWorkout() {
    if (draft && workoutId) router.dismissTo({ pathname: '/plans/editor/gym', params: { workoutId, day: day ?? '' } });
    else if (router.canGoBack()) router.back();
    else if (planId && workoutId) router.replace({ pathname: '/plans/[id]/[workoutId]', params: { id: planId, workoutId } });
    else router.replace('/workout');
  }

  function choose(ex: ExerciseDef) {
    if (to) {
      if (committed.current) return;
      committed.current = true;
      // The workout asks for the first set of it.
      router.dismissTo({ pathname: '/history/[id]', params: { id: to, add: ex.id } });
    } else if (swapping) {
      if (committed.current) return;
      committed.current = true;
      swapExercise(swapping.id, ex.id);
      returnToWorkout();
    } else if (multi) {
      setSelected((ids) => ids.includes(ex.id) ? ids.filter((id) => id !== ex.id) : [...ids, ex.id]);
    } else {
      router.push(`/exercise/${ex.id}`);
    }
  }

  function add() {
    if (!selected.length || committed.current) return;
    committed.current = true;
    if (draft && workoutId) {
      if (useStore.getState().planDraft?.id === draft) addDraftExercises(workoutId, selected);
    } else if (planId && workoutId) addPlanExercises(planId, workoutId, selected);
    else addExercises(selected, Object.fromEntries(additions.map((a) => [a.ex.id, { target: a.target, restSec: a.restSec }])));
    returnToWorkout();
  }

  const unavailable = pickingForPlan ? !targetPlanWorkout : swap ? !swapping : !!pick && !active;
  if (unavailable) return (
    <Screen edgesTop={false}>
      <Stack.Screen options={{ title: 'Exercises' }} />
      <Txt>{pickingForPlan ? 'This plan workout is unavailable.' : 'There is no open workout to change.'}</Txt>
      <Button title="Open Library" onPress={() => router.replace('/library')} />
    </Screen>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack.Screen options={{ title }} />
      <ExerciseList pick={multi || !!swap || !!to} recommended={recommended} excludedIds={excludedIds}
        selectedIds={multi ? selected : undefined} onChoose={choose} bottomPad={multi ? BOTTOM_BAR_SPACE : undefined}
        onCreate={(name) => router.push({ pathname: '/exercise/new', params: { name, from: 'list' } })} />
      {multi ? (
        <BottomBar>
          <Button title={draft ? 'Add selected' : selected.length ? `Add ${plural(selected.length, 'exercise')}` : 'Add exercises'}
            disabled={!selected.length} onPress={add} />
        </BottomBar>
      ) : null}
    </View>
  );
}
