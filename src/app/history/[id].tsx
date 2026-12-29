import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import Ionicons from '@/components/Icon';
import { SportSessionView } from '@/components/history/SportSessionView';
import { BOTTOM_BAR_SPACE, BottomBar, Button, Row, Screen, Tag, Txt } from '@/components/ui';
import { CorrectSetSheet } from '@/components/workout/CorrectSetSheet';
import { ExerciseRow, NumberBadge } from '@/components/workout/ExerciseRows';
import { painTone } from '@/components/workout/PainPicker';
import { SetRow } from '@/components/workout/SetRows';
import { formatDateLong, formatDuration, formatKg, formatTime, formatVolume, plural, setLabels } from '@/lib/format';
import { nextTime } from '@/lib/nextTime';
import { recordKind } from '@/lib/plans';
import { confirm } from '@/lib/platform';
import { lastPerformance } from '@/lib/progression';
import { isWorkingSet, workoutDurationMs, workoutSetCount, workoutVolume } from '@/lib/stats';
import type { PR, Workout, WorkoutExercise, WorkoutSet } from '@/lib/types';
import { exerciseNumbers, usualWeight } from '@/lib/workoutFlow';
import { workoutPhaseText } from '@/lib/workoutPlan';
import { useExerciseLookup } from '@/store/useExerciseLookup';
import { useStore } from '@/store/useStore';
import { C, R, S, T } from '@/theme';

const PR_LABEL: Record<PR['kind'], string> = {
  weight: 'Heaviest weight',
  e1rm: 'Best estimated 1RM',
  volume: 'Best set volume',
  reps: 'Most reps',
};

function prText(pr: PR): string {
  if (pr.kind === 'reps') return `${PR_LABEL.reps}: ${plural(pr.reps, 'rep')}`;
  const set = `${formatKg(pr.weight)} kg × ${pr.reps}`;
  return `${PR_LABEL[pr.kind]}: ${pr.kind === 'e1rm' ? `${formatKg(Math.round(pr.value * 10) / 10)} kg (${set})` : set}`;
}

/** A set that is being changed, or one to add: to an exercise of the workout, or as the first of another one. */
type Editing = { exercise: string; set: string } | { exercise: string; set?: undefined };

export default function WorkoutDetailScreen() {
  const { id, new: isNew, add } = useLocalSearchParams<{ id: string; new?: string; add?: string }>();
  const workout = useStore((s) => s.workouts.find((w) => w.id === id));
  if (!workout) {
    return (
      <Screen edgesTop={false}>
        <Txt>Workout not found.</Txt>
      </Screen>
    );
  }
  if (recordKind(workout) === 'sport') return <SportSessionView workout={workout} />;
  return <GymWorkoutView workout={workout} isNew={!!isNew} add={add} />;
}

/** A finished gym workout, in the same list it was done in. An exercise opens to correct it. */
function GymWorkoutView({ workout, isNew, add }: { workout: Workout; isNew: boolean; add?: string }) {
  const deleteWorkout = useStore((s) => s.deleteWorkout);
  const plans = useStore((s) => s.plans);
  const planState = useStore((s) => s.planState);
  const activePlanId = useStore((s) => s.activePlanId);
  const workouts = useStore((s) => s.workouts);
  const correctSet = useStore((s) => s.correctSet);
  const addSetTo = useStore((s) => s.addSetTo);
  const addExerciseTo = useStore((s) => s.addExerciseTo);
  const lookup = useExerciseLookup();
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);

  // Right after finishing: what each lift aims for next time, from the sets just logged.
  const next = isNew
    ? nextTime({
        workout,
        workouts,
        plan: plans.find((p) => p.id === workout.planId),
        state: planState[workout.planId ?? ''],
        isActive: workout.planId === activePlanId,
        find: lookup.find,
      })
    : null;
  const numbers = exerciseNumbers(workout.exercises);
  const records = workout.prs ?? [];
  const setCount = workoutSetCount(workout);
  const { tag } = workoutPhaseText(plans, workout);
  const about = [workout.planName, tag, workout.gameMode ? 'Game mode' : '', workout.loggedLater ? 'Added later' : ''].filter(Boolean).join(' · ');

  const onDelete = async () => {
    if (await confirm('Delete this workout?', 'It leaves your history, records and charts.', 'Delete workout', true, 'Keep it')) {
      deleteWorkout(workout.id);
      router.back();
    }
  };

  const chosen = workout.exercises.find((e) => e.id === editing?.exercise);
  const chosenSet = chosen?.sets.find((s) => s.id === editing?.set);
  const added = add ? lookup.find(add) : undefined;
  /** What a corrected or added set is compared with: the workout before, and the other sets of this one. */
  const usualOf = (exerciseId: string, others: readonly WorkoutSet[]) =>
    usualWeight([...(lastPerformance(exerciseId, workouts.filter((w) => w.startedAt < workout.startedAt))?.sets ?? []), ...others.filter(isWorkingSet)]);
  const close = () => {
    setEditing(null);
    if (add) router.setParams({ add: undefined });
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack.Screen options={{ title: isNew ? 'Workout complete' : formatDateLong(workout.startedAt) }} />
      <Screen edgesTop={false} bottomPad={isNew ? BOTTOM_BAR_SPACE : S.xl} contentStyle={{ gap: 14 }}>
        <View style={{ gap: 2 }}>
          <Txt v="title">{workout.name}</Txt>
          {isNew ? <Txt>{records.length ? `Nice work: ${plural(records.length, 'new record')}.` : 'Nice work.'}</Txt> : null}
          {about ? <Txt v="small">{about}</Txt> : null}
        </View>

        <Row align="flex-start">
          <Figure wide value={formatDuration(workoutDurationMs(workout))} sub={`${formatTime(workout.startedAt)}–${formatTime(workout.startedAt + workoutDurationMs(workout))}`} />
          <Figure value={String(setCount)} sub={setCount === 1 ? 'set' : 'sets'} />
          <Figure value={formatVolume(workoutVolume(workout)).split(' ')[0]} sub={`${formatVolume(workoutVolume(workout)).split(' ')[1]} lifted`} />
          {records.length ? <Figure value={String(records.length)} sub={records.length === 1 ? 'record' : 'records'} /> : null}
        </Row>

        <View>
          {next?.phase === 'deload' ? <Txt v="small" style={{ paddingBottom: S.xs }}>Next time is a lighter week.</Txt> : null}
          {workout.exercises.map((e, i) =>
            e.id === open ? (
              <OpenExercise
                key={e.id}
                we={e}
                number={numbers[i]}
                records={records.filter((pr) => pr.exerciseId === e.exerciseId)}
                onClose={() => setOpen(null)}
                onSet={(set) => setEditing({ exercise: e.id, set })}
                onAdd={() => setEditing({ exercise: e.id })}
              />
            ) : (
              <ExerciseRow
                key={e.id}
                number={numbers[i]}
                superset={!!e.group}
                ex={lookup.get(e.exerciseId)}
                sets={e.sets}
                planned={e.sets}
                tag={records.some((pr) => pr.exerciseId === e.exerciseId) ? <Tag label="Record" /> : undefined}
                note={next?.exercises.filter((n) => n.id === e.id).map((n) => `Next time ${n.goal}`)[0]}
                onPress={() => setOpen(e.id)}
              />
            ),
          )}
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/exercises', params: { to: workout.id } })} style={({ pressed }) => [styles.add, pressed && { opacity: 0.7 }]}>
            <Ionicons name="add" size={22} color={C.text} style={styles.addIcon} />
            <Txt v="h2">Add exercise</Txt>
          </Pressable>
        </View>

        <Button title="Delete workout" variant="danger" icon="trash-outline" onPress={onDelete} />
      </Screen>

      {chosen ? (
        <CorrectSetSheet
          key={editing?.set ?? 'new'}
          ex={lookup.get(chosen.exerciseId)}
          set={chosenSet ?? { ...chosen.sets[chosen.sets.length - 1], type: 'normal', rir: null }}
          usual={usualOf(chosen.exerciseId, chosen.sets.filter((s) => s !== chosenSet))}
          title={`${lookup.get(chosen.exerciseId).name}, ${!chosenSet ? 'new set' : chosenSet.type === 'warmup' ? 'warm-up' : `set ${setLabels(chosen.sets)[chosen.sets.indexOf(chosenSet)]}`}`}
          onSave={(values) => {
            if (chosenSet) correctSet(workout.id, chosen.id, chosenSet.id, values);
            else addSetTo(workout.id, chosen.id, values);
            close();
          }}
          onDelete={
            chosenSet
              ? () => {
                  close();
                  // A workout needs a set: taking out the last one is deleting the workout.
                  if (workout.exercises.length === 1 && chosen.sets.length === 1) void onDelete();
                  else correctSet(workout.id, chosen.id, chosenSet.id, null);
                }
              : undefined
          }
          onClose={close}
        />
      ) : added ? (
        <CorrectSetSheet
          key={added.id}
          ex={added}
          set={{ type: 'normal', weight: null, reps: null, rir: null }}
          usual={usualOf(added.id, [])}
          title={`${added.name}, set 1`}
          onSave={(values) => {
            addExerciseTo(workout.id, added.id, values);
            close();
          }}
          onClose={close}
        />
      ) : null}
      {isNew ? (
        <BottomBar>
          <Button title="Done" onPress={() => router.replace('/')} />
        </BottomBar>
      ) : null}
    </View>
  );
}

function Figure({ value, sub, wide }: { value: string; sub: string; wide?: boolean }) {
  return (
    <View style={{ flex: wide ? 1.4 : 1 }}>
      <Text style={styles.figure}>{value}</Text>
      <Txt v="small">{sub}</Txt>
    </View>
  );
}

function OpenExercise({ we, number, records, onClose, onSet, onAdd }: {
  we: WorkoutExercise;
  number: string;
  records: readonly PR[];
  onClose: () => void;
  onSet: (setId: string) => void;
  onAdd: () => void;
}) {
  const lookup = useExerciseLookup();
  const ex = lookup.get(we.exerciseId);
  const labels = setLabels(we.sets);
  return (
    <View style={styles.card}>
      <Row gap={10} align="flex-start">
        <View style={{ paddingTop: 1 }}>
          <NumberBadge label={number} superset={!!we.group} />
        </View>
        <Pressable accessibilityRole="button" aria-expanded accessibilityLabel={`${ex.name}. Close.`} onPress={onClose} style={{ flex: 1, minHeight: 44, gap: 2 }}>
          <Text role="heading" aria-level={2} style={styles.name}>{ex.name}</Text>
          {records.length ? records.map((pr) => <Txt key={pr.kind} v="small" color={C.text}>{prText(pr)}</Txt>) : <Txt v="small">Tap a set to change it</Txt>}
        </Pressable>
        {we.pain != null ? <Tag label={`Pain ${we.pain}/10`} tone={painTone(we.pain)} /> : null}
      </Row>
      {we.sets.map((s, i) => (
        <SetRow key={s.id} ex={ex} set={{ ...s, done: true }} label={labels[i]} planned={s} onOpen={() => onSet(s.id)} />
      ))}
      {we.note ? <Txt v="small" style={{ paddingVertical: S.xs }}>“{we.note}”</Txt> : null}
      <Row>
        <Button variant="ghost" icon="add" title="Add a set" onPress={onAdd} style={{ paddingHorizontal: 6 }} />
        <View style={{ flex: 1 }} />
        <Button variant="ghost" title="See the exercise" iconRight="chevron-forward" onPress={() => router.push(`/exercise/${we.exerciseId}`)} style={{ paddingHorizontal: 6 }} />
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  figure: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: C.text, fontVariant: ['tabular-nums'] },
  card: { marginHorizontal: -8, marginVertical: S.sm, paddingTop: S.md, paddingBottom: 6, paddingLeft: 14, paddingRight: S.md, borderRadius: R.card, backgroundColor: C.surface },
  name: { ...T.button, fontWeight: '700', color: C.text },
  add: { flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 56 },
  addIcon: { width: 30, textAlign: 'center' },
});
