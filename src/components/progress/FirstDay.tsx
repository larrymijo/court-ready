import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';

import { TrainingRows } from '@/components/charts/TrainingDays';
import { CardHead, Note } from '@/components/progress/parts';
import { usePeriod } from '@/components/progress/useProgressData';
import { Button, Card, Txt } from '@/components/ui';
import { todayISO, weekdayIndex } from '@/lib/dates';
import { planWeekView } from '@/lib/planView';
import { startPlanWorkoutFlow, startSportFlow } from '@/lib/startWorkout';
import { sessionTotals, trainingWeeks } from '@/lib/statsWeeks';
import { useStore } from '@/store/useStore';
import { C, S } from '@/theme';

/** Progress before the first session: what will show up here, today's session to start, and the week ahead. */
export function FirstDay() {
  const workouts = useStore((s) => s.workouts);
  const plan = useStore((s) => s.plans.find((p) => p.id === s.activePlanId));
  const state = useStore((s) => s.planState[s.activePlanId]);
  const { options } = usePeriod();
  const today = todayISO();
  const period = options.find((p) => p.id === 'week');
  // Nothing was missed yet: the days before you started are just empty.
  const week = (period ? trainingWeeks({ period, workouts, plan, state }) : []).map((w) => ({
    ...w,
    days: w.days.map((d) => ({ ...d, missed: false })),
  }));
  const sessions = plan ? planWeekView(plan, state, workouts, today).days[weekdayIndex(new Date())].sessions : [];
  const next = sessions.find((s) => !s.optional);
  const planned = sessionTotals(week).planned;
  const total = planned.gym + planned.sport;

  const start = () => {
    if (!plan || !next) router.navigate('/');
    else if (next.kind === 'gym') void startPlanWorkoutFlow(plan.id, next.id);
    else if (next.sport) void startSportFlow({ sport: next.sport, planId: plan.id, sessionId: next.id });
  };

  return (
    <>
      <Card style={{ alignItems: 'center', paddingTop: S.xl, gap: S.sm }}>
        <Ionicons name="stats-chart-outline" size={28} color={C.textFaint} />
        <Txt v="h2" style={{ textAlign: 'center' }}>Your first workout starts this page</Txt>
        <Txt v="small" style={{ textAlign: 'center' }}>
          What you train most and how regular you are show up right away. How strong you get needs a second session of a lift.
        </Txt>
        <Button title={next ? `Start ${next.name}` : 'Choose a workout'} onPress={start} style={{ alignSelf: 'stretch', marginTop: S.sm }} />
      </Card>
      {total > 0 ? (
        <Card>
          <CardHead title="This week" right={`0 of ${total} planned`} />
          <TrainingRows weeks={week} plain />
          <Note>Each day fills in when you finish what is planned: a dot for gym, a ring for sport.</Note>
        </Card>
      ) : null}
    </>
  );
}
