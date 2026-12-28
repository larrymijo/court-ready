import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CorrectSetSheet } from '@/components/history/CorrectSetSheet';
import { SportSessionView } from '@/components/history/SportSessionView';
import { ItemBadge } from '@/components/ItemBadge';
import { BOTTOM_BAR_SPACE, BottomBar, Button, Card, Divider, Row, Screen, SectionTitle, StatTile, Tag, Txt } from '@/components/ui';
import { painTone } from '@/components/workout/PainPicker';
import { useExerciseLookup } from '@/store/useExerciseLookup';
import { formatClock, formatDateLong, formatDuration, formatKg, formatSet, formatTime, formatVolume, plural, setLabels } from '@/lib/format';
import { recordKind } from '@/lib/plans';
import { confirm } from '@/lib/platform';
import { exerciseTargets, recentSessions, setsText } from '@/lib/progression';
import { workoutDurationMs, workoutSetCount, workoutVolume } from '@/lib/stats';
import type { PR } from '@/lib/types';
import { planOfWorkout, workoutPhaseText } from '@/lib/workoutPlan';
import { useStore } from '@/store/useStore';
import { C, S, T } from '@/theme';

const PR_LABEL: Record<PR['kind'], string> = {
  weight: 'Heaviest weight',
  e1rm: 'Best estimated 1RM',
  volume: 'Best set volume',
  reps: 'Most reps',
};

function prValue(pr: PR): string {
  if (pr.kind === 'reps') return plural(pr.reps, 'rep');
  if (pr.kind === 'e1rm') return `${formatKg(Math.round(pr.value * 10) / 10)} kg (${formatKg(pr.weight)} × ${pr.reps})`;
  if (pr.kind === 'volume') return `${formatKg(pr.weight)} kg × ${pr.reps}`;
  return `${formatKg(pr.weight)} kg × ${pr.reps}`;
}

export default function WorkoutDetailScreen() {
  const { id, new: isNew } = useLocalSearchParams<{ id: string; new?: string }>();
  const workout = useStore((s) => s.workouts.find((w) => w.id === id));
  const deleteWorkout = useStore((s) => s.deleteWorkout);
  const plans = useStore((s) => s.plans);
  const workouts = useStore((s) => s.workouts);
  const correctSet = useStore((s) => s.correctSet);
  const lookup = useExerciseLookup();
  const [editing, setEditing] = useState(false);
  const [chosen, setChosen] = useState<{ exercise: string; set: string } | null>(null);
  if (!workout) {
    return (
      <Screen edgesTop={false}>
        <Txt>Workout not found.</Txt>
      </Screen>
    );
  }

  if (recordKind(workout) === 'sport') return <SportSessionView workout={workout} />;

  // Right after finishing: what each lift aims for next time, from the sets just logged.
  const nextTime = isNew
    ? workout.exercises.flatMap((e) => {
        const ex = lookup.get(e.exerciseId);
        if (!e.target || ex.kind !== 'standard') return [];
        const targets = exerciseTargets(ex, e.target, recentSessions(e.exerciseId, workouts), {
          now: workout.finishedAt ?? workout.startedAt,
          progression: planOfWorkout(plans, workout)?.progression,
        });
        return [{ id: e.id, name: ex.name, goal: setsText(ex, targets.sets), reason: targets.reason }];
      })
    : [];

  const phaseTag = workoutPhaseText(plans, workout).tag;

  const onDelete = async () => {
    if (await confirm('Delete this workout?', 'It leaves your history, records and charts.', 'Delete workout', true, 'Keep it')) {
      deleteWorkout(workout.id);
      router.back();
    }
  };

  const chosenExercise = workout.exercises.find((e) => e.id === chosen?.exercise);
  const chosenSet = chosenExercise?.sets.find((s) => s.id === chosen?.set);
  const onDeleteSet = async () => {
    if (!chosen) return;
    setChosen(null);
    // A workout needs a set: taking out the last one is deleting the workout.
    if (workout.exercises.length === 1 && workout.exercises[0].sets.length === 1) return onDelete();
    correctSet(workout.id, chosen.exercise, chosen.set, null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack.Screen options={{ title: isNew ? 'Workout complete' : workout.name }} />
      <Screen edgesTop={false} bottomPad={isNew ? BOTTOM_BAR_SPACE : S.xl}>
        {isNew ? (
          <Card variant="hero" style={{ alignItems: 'center' }}>
            <Ionicons name="trophy-outline" size={36} color={C.text} />
            <View style={{ gap: 4, alignItems: 'center' }}>
              <Txt v="hero">Nice work</Txt>
              <Txt color={C.textMuted} style={{ textAlign: 'center' }}>
                {workout.prs?.length
                  ? `You set ${plural(workout.prs.length, 'personal record')}.`
                  : 'Logged. Beat these numbers next time.'}
              </Txt>
            </View>
          </Card>
        ) : null}

        <View style={{ gap: S.sm }}>
          <View style={{ gap: 2 }}>
            <Txt v="title">{workout.name}</Txt>
            <Txt color={C.textMuted}>
              {formatDateLong(workout.startedAt)} · {formatTime(workout.startedAt)}
            </Txt>
            {workout.planName ? <Txt v="small">{workout.planName}</Txt> : null}
          </View>
          {phaseTag || workout.gameMode ? (
            <Row gap={6} style={{ flexWrap: 'wrap' }}>
              {phaseTag ? <Tag label={phaseTag} /> : null}
              {workout.gameMode ? <Tag label="Game mode" /> : null}
            </Row>
          ) : null}
        </View>

        <Row gap={S.sm} align="stretch">
          <StatTile label="Duration" value={formatDuration(workoutDurationMs(workout))} />
          <StatTile label="Volume" value={formatVolume(workoutVolume(workout))} />
          <StatTile label="Sets" value={String(workoutSetCount(workout))} />
        </Row>

        {workout.prs?.length ? (
          <>
            <SectionTitle title="Personal records" />
            <Card>
              {workout.prs.map((pr, i) => (
                <Row key={i} gap={S.md} align="flex-start">
                  <Tag label="PR" style={{ marginTop: 1 }} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt v="h2">{lookup.get(pr.exerciseId).name}</Txt>
                    <Txt v="small">
                      {PR_LABEL[pr.kind]}: {prValue(pr)}
                    </Txt>
                  </View>
                </Row>
              ))}
            </Card>
          </>
        ) : null}

        {nextTime.length ? (
          <>
            <SectionTitle title="Next time" />
            <Card>
              {nextTime.map((n) => (
                <View key={n.id} style={{ gap: 2 }}>
                  <Txt v="h2">{n.name}</Txt>
                  <Txt>{n.goal}</Txt>
                  <Txt v="small">{n.reason}</Txt>
                </View>
              ))}
            </Card>
          </>
        ) : null}

        <SectionTitle
          title={editing ? 'Tap a set to change it' : 'Exercises'}
          right={<Button variant="ghost" title={editing ? 'Done' : 'Correct a set'} onPress={() => setEditing(!editing)} style={styles.edit} />}
        />
        {workout.exercises.map((e) => {
          const ex = lookup.get(e.exerciseId);
          const labels = setLabels(e.sets);
          return (
            <Card key={e.id}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${ex.name}: open the exercise`}
                onPress={() => router.push(`/exercise/${e.exerciseId}`)}
                style={styles.exercise}>
                {e.itemKey ? <ItemBadge label={e.itemKey} superset={!!e.group} /> : null}
                <Txt v="h2" style={{ flex: 1 }}>
                  {ex.name}
                </Txt>
                {e.pain != null ? <Tag label={`Pain ${e.pain}/10`} tone={painTone(e.pain)} /> : null}
                <Ionicons name="chevron-forward" size={18} color={C.textFaint} />
              </Pressable>
              <Divider />
              <View style={{ gap: editing ? 0 : S.sm }}>
                {e.sets.map((s, i) => {
                  const row = (
                    <>
                      <View style={styles.setBadge}>
                        <Text style={styles.setBadgeText}>{labels[i]}</Text>
                      </View>
                      <Txt style={{ flex: 1 }}>{formatSet(ex, s.weight, s.reps)}</Txt>
                      {s.restSec != null && !editing ? <Txt v="caption">rest {formatClock(s.restSec)}</Txt> : null}
                      {s.rir != null ? <Txt v="small">RIR {s.rir}</Txt> : null}
                      {editing ? <Ionicons name="create-outline" size={18} color={C.text} /> : null}
                    </>
                  );
                  return editing ? (
                    <Pressable
                      key={s.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Change ${labels[i] === 'W' ? 'warm-up set' : `set ${labels[i]}`} of ${ex.name}: ${formatSet(ex, s.weight, s.reps)}`}
                      onPress={() => setChosen({ exercise: e.id, set: s.id })}
                      style={({ pressed }) => [styles.setRow, pressed && { opacity: 0.6 }]}>
                      {row}
                    </Pressable>
                  ) : (
                    <Row key={s.id} gap={S.md}>
                      {row}
                    </Row>
                  );
                })}
              </View>
              {e.note ? (
                <Txt v="small" style={{ fontStyle: 'italic' }}>
                  “{e.note}”
                </Txt>
              ) : null}
            </Card>
          );
        })}

        <Button title="Delete workout" variant="danger" icon="trash-outline" onPress={onDelete} />
      </Screen>
      {chosenExercise && chosenSet ? (
        <CorrectSetSheet
          key={chosenSet.id}
          ex={lookup.get(chosenExercise.exerciseId)}
          set={chosenSet}
          title={`${lookup.get(chosenExercise.exerciseId).name}, ${chosenSet.type === 'warmup' ? 'warm-up' : `set ${setLabels(chosenExercise.sets)[chosenExercise.sets.indexOf(chosenSet)]}`}`}
          onSave={(correction) => {
            correctSet(workout.id, chosenExercise.id, chosenSet.id, correction);
            setChosen(null);
          }}
          onDelete={onDeleteSet}
          onClose={() => setChosen(null)}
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

const styles = StyleSheet.create({
  // Pulled into the card's padding so the tap target is 44 px without making the card taller.
  exercise: { flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 44, marginVertical: -6 },
  // A 44 px target that doesn't make the title row taller.
  edit: { marginVertical: -14, marginRight: -14 },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 44 },
  setBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setBadgeText: { ...T.secondary, fontSize: 12, lineHeight: 16, fontWeight: '600', color: C.textMuted },
});
