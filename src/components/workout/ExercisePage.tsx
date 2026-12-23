import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { MovementPreview } from '@/components/MovementLoop';
import { Button, Chip, IconButton, Row, Sheet, Txt, fieldStyle, type SheetAction } from '@/components/ui';
import { PainPicker, painTone } from '@/components/workout/PainPicker';
import { CurrentSet, SetLine, WarmupLine } from '@/components/workout/SetRows';
import type { ExercisePlan } from '@/components/workout/useExercisePlan';
import { getMovementPair } from '@/lib/exerciseMedia';
import { formatClock, setLabels } from '@/lib/format';
import { confirm } from '@/lib/platform';
import { repsText } from '@/lib/program';
import { setsText } from '@/lib/progression';
import type { Workout, WorkoutExercise } from '@/lib/types';
import { currentSet } from '@/lib/workoutFlow';
import { planItemOf, planWorkoutOf } from '@/lib/workoutPlan';
import { useExerciseLookup } from '@/store/useExerciseLookup';
import { useStore } from '@/store/useStore';
import { C, R, S, SIZE, T } from '@/theme';

/** One exercise of the workout in progress: what to aim for, and its sets with the current one open. */
export function ExercisePage({
  we,
  index,
  workout,
  plan,
  groupNote,
  next,
}: {
  we: WorkoutExercise;
  index: number;
  workout: Workout;
  plan: ExercisePlan;
  /** Instructions of the superset it is in. */
  groupNote?: string | null;
  /** What comes after it, and how to go there. */
  next: { name: string; onPress: () => void } | null;
}) {
  const { ex, last, targets, planned, warmups } = plan;
  const lookup = useExerciseLookup();
  const plans = useStore((s) => s.plans);
  const remembered = useStore((s) => s.settings.restByExercise[we.exerciseId]);
  const updateSet = useStore((s) => s.updateSet);
  const setWeightFrom = useStore((s) => s.setWeightFrom);
  const uncompleteSet = useStore((s) => s.uncompleteSet);
  const toggleSetType = useStore((s) => s.toggleSetType);
  const removeSet = useStore((s) => s.removeSet);
  const addSet = useStore((s) => s.addSet);
  const insertWarmups = useStore((s) => s.insertWarmups);
  const setPain = useStore((s) => s.setPain);
  const setNote = useStore((s) => s.setNote);
  const removeExercise = useStore((s) => s.removeExercise);
  const swapExercise = useStore((s) => s.swapExercise);

  const [menu, setMenu] = useState(false);
  const [swapMenu, setSwapMenu] = useState(false);
  const [setMenuFor, setSetMenuFor] = useState<string | null>(null);
  const [painOpen, setPainOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(we.note.length > 0);
  const [warmupsOpen, setWarmupsOpen] = useState(false);

  const target = we.target;
  const pair = getMovementPair(ex.id);
  const cue = planItemOf(planWorkoutOf(plans, workout), we)?.cue;
  const current = currentSet(we);
  const labels = setLabels(we.sets);
  const workingCount = we.sets.filter((s) => s.type === 'normal').length;
  const warmupCount = we.sets.length - workingCount;
  const warmupDone = warmupCount > 0 && we.sets.every((s) => s.type !== 'warmup' || s.done);
  const foldWarmups = warmupDone && !warmupsOpen;
  const rest = formatClock(remembered ?? we.restSec);
  const pain = we.pain;

  // The plan's goals for today stay as they were when the workout started, whatever is logged.
  const todayText = !targets || !target
    ? null
    : targets.kind === 'start'
      ? `${target.sets} × ${repsText(target, ex.perSide)}`
      : setsText(ex, targets.sets);

  const swaps = ex.swaps.filter(lookup.available).map(lookup.get);
  // A sheet has to close before another one opens.
  const later = (open: () => void) => () => setTimeout(open, 250);
  const actions: SheetAction[] = [
    { label: 'How to do it', icon: 'book-outline', onPress: () => router.push(`/exercise/${ex.id}`) },
    { label: 'Swap exercise', icon: 'swap-horizontal', onPress: later(() => setSwapMenu(true)) },
    { label: painOpen ? 'Hide pain rating' : 'Rate pain (0–10)', icon: 'medkit-outline', onPress: () => setPainOpen(!painOpen) },
    { label: noteOpen ? 'Hide note' : 'Add a note', icon: 'create-outline', onPress: () => setNoteOpen(!noteOpen) },
    { label: 'Add set', icon: 'add', onPress: () => addSet(we.id) },
    {
      label: 'Remove exercise',
      icon: 'trash-outline',
      destructive: true,
      onPress: later(async () => {
        const logged = we.sets.some((s) => s.done);
        if (!logged || (await confirm('Remove exercise?', 'The sets you logged for it will be deleted.', 'Remove', true))) removeExercise(we.id);
      }),
    },
  ];
  const swapActions: SheetAction[] = [
    ...swaps.map((s) => ({ label: s.name, hint: s.muscles, icon: 'swap-horizontal' as const, onPress: () => swapExercise(we.id, s.id) })),
    { label: 'Browse all exercises', icon: 'search-outline', onPress: () => router.push(`/exercises?swap=${we.id}`) },
  ];

  const menuSet = we.sets.find((s) => s.id === setMenuFor);
  const setActions: SheetAction[] = menuSet
    ? [
        ...(menuSet.done ? [{ label: 'Change this set', icon: 'create-outline' as const, onPress: () => uncompleteSet(we.id, menuSet.id) }] : []),
        {
          label: menuSet.type === 'warmup' ? 'Make it a working set' : 'Make it a warm-up set',
          icon: 'flame-outline',
          onPress: () => toggleSetType(we.id, menuSet.id),
        },
        { label: 'Add set', icon: 'add', onPress: () => addSet(we.id) },
        { label: 'Remove set', icon: 'trash-outline', destructive: true, onPress: () => removeSet(we.id, menuSet.id) },
      ]
    : [];

  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 2 }}>
        <Row style={{ marginTop: -10 }}>
          <Txt v="label" style={{ flex: 1 }}>
            Exercise {index + 1} of {workout.exercises.length}
            {we.group && we.itemKey ? ` · ${we.itemKey}` : ''}
          </Txt>
          <IconButton plain icon="ellipsis-horizontal" label={`Options for ${ex.name}`} onPress={() => setMenu(true)} style={{ marginRight: -10 }} />
        </Row>
        <Row gap={S.md} align="flex-start">
          <View style={{ flex: 1, gap: S.xs }}>
            <Txt v="h1" accessibilityRole="header">
              {ex.name}
            </Txt>
            <Txt v="small">
              {target ? `${target.sets} × ${repsText(target, ex.perSide)} · RIR ${target.rir} · rest ${rest}` : `Rest ${rest}`}
            </Txt>
          </View>
          {pair ? <MovementPreview exercise={ex} pair={pair} large /> : null}
        </Row>
      </View>

      {groupNote ? <Txt v="small" color={C.text}>{groupNote}</Txt> : null}
      {ex.kind === 'standard' && ex.dose ? <Txt v="small">{ex.dose}</Txt> : null}
      {cue ? (
        <Txt v="small">
          <Text style={styles.cueLabel}>Key: </Text>
          {cue}
        </Txt>
      ) : null}

      {last || todayText ? (
        <View style={styles.compare}>
          <Row gap={S.md} align="flex-start">
            <View style={styles.compareSide}>
              <Text style={styles.compareLabel}>Last time</Text>
              <Text style={[styles.compareText, { color: C.textMuted }]}>{last ? setsText(ex, last.sets) : '–'}</Text>
            </View>
            {todayText ? (
              <View style={[styles.compareSide, styles.compareToday]}>
                <Text style={styles.compareLabel}>Today</Text>
                <Text style={styles.compareText}>{todayText}</Text>
              </View>
            ) : null}
          </Row>
          {targets ? <Txt v="small">{targets.reason}</Txt> : null}
        </View>
      ) : null}

      {pain != null && !painOpen ? (
        <Chip
          icon="medkit-outline"
          label={`Pain: ${pain}/10`}
          tone={painTone(pain)}
          accessibilityLabel={`Pain ${pain} of 10. Tap to change.`}
          onPress={() => setPainOpen(true)}
        />
      ) : null}
      {painOpen ? (
        <View style={{ gap: S.sm }}>
          <PainPicker value={pain} onChange={(v) => setPain(we.id, v)} />
          <Txt v="caption">0–2 train as planned · 3 dull ache: OK, don’t add weight · 4+ or sharp: stop and swap</Txt>
        </View>
      ) : null}
      {pain != null && pain >= 4 ? (
        <View style={styles.alert}>
          <Txt v="h2" color={C.danger}>
            Stop this exercise today
          </Txt>
          <Txt v="small" color={C.text}>
            Pain 4+ or sharp means stop. Next time use less weight, a shorter range, or a swap. If it keeps happening for 2–3
            sessions, see a physio.
          </Txt>
          <Row gap={S.sm} style={{ flexWrap: 'wrap' }}>
            {swaps.slice(0, 3).map((s) => (
              <Chip key={s.id} icon="swap-horizontal" label={s.name} style={{ flexShrink: 1 }} onPress={() => swapExercise(we.id, s.id)} />
            ))}
            <Chip label="Pain rules" onPress={() => router.push('/guide/pain')} />
          </Row>
        </View>
      ) : null}

      <View style={{ gap: 6 }}>
        {warmups.length > 0 ? <WarmupLine ex={ex} sets={warmups} done={false} onPress={() => insertWarmups(we.id, warmups)} /> : null}
        {foldWarmups ? (
          <WarmupLine ex={ex} sets={planned.filter((_, i) => we.sets[i].type === 'warmup')} done onPress={() => setWarmupsOpen(true)} />
        ) : null}
        {we.sets.map((s, i) => {
          if (foldWarmups && s.type === 'warmup') return null;
          if (s.id === current?.id) {
            const title = s.type === 'warmup'
              ? `Warm-up ${we.sets.slice(0, i + 1).filter((x) => x.type === 'warmup').length} of ${warmupCount}`
              : `Set ${labels[i]} of ${workingCount}`;
            return (
              <CurrentSet
                key={s.id}
                ex={ex}
                set={s}
                title={title}
                planned={planned[i]}
                onWeight={(v) => (s.type === 'normal' ? setWeightFrom(we.id, s.id, v) : updateSet(we.id, s.id, { weight: v }))}
                onReps={(v) => updateSet(we.id, s.id, { reps: v })}
                onRir={(v) => updateSet(we.id, s.id, { rir: v })}
                onMenu={() => setSetMenuFor(s.id)}
              />
            );
          }
          return (
            <SetLine
              key={s.id}
              ex={ex}
              set={s}
              label={labels[i]}
              planned={planned[i]}
              onOpen={() => uncompleteSet(we.id, s.id)}
              onMenu={() => setSetMenuFor(s.id)}
            />
          );
        })}
        {!current ? <Button small variant="secondary" icon="add" title="Add set" onPress={() => addSet(we.id)} /> : null}
      </View>

      {noteOpen ? (
        <TextInput
          value={we.note}
          onChangeText={(t) => setNote(we.id, t)}
          placeholder="Note (seat height, grip, how it felt…)"
          placeholderTextColor={C.textFaint}
          accessibilityLabel={`Note for ${ex.name}`}
          multiline
          style={fieldStyle}
        />
      ) : null}

      {next ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Next: ${next.name}`}
          onPress={next.onPress}
          style={({ pressed }) => [styles.next, pressed && { opacity: 0.7 }]}>
          <Text style={styles.compareLabel}>Next</Text>
          <Text style={styles.nextText} numberOfLines={1}>
            {next.name}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={C.textFaint} />
        </Pressable>
      ) : null}

      <Sheet visible={menu} title={ex.name} actions={actions} onClose={() => setMenu(false)} />
      <Sheet visible={swapMenu} title={`Swap ${ex.name}`} actions={swapActions} onClose={() => setSwapMenu(false)} />
      <Sheet visible={!!menuSet} title="Set options" actions={setActions} onClose={() => setSetMenuFor(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  cueLabel: { fontWeight: '600', color: C.text },
  compare: { backgroundColor: C.surface, borderRadius: R.button, paddingVertical: S.md, paddingHorizontal: 14, gap: S.sm },
  compareSide: { flex: 1, gap: S.xs },
  // Four sets with two-digit reps fit on one line.
  compareToday: { flex: 1.3 },
  compareLabel: { ...T.smallest, fontWeight: '600', letterSpacing: 0.88, textTransform: 'uppercase', color: C.textFaint },
  compareText: { ...T.body, fontWeight: '600', color: C.text },
  // Pain 4+ is the one place besides delete where the app uses red.
  alert: { borderWidth: 1, borderColor: C.danger, borderRadius: R.control, padding: S.md, gap: S.sm },
  next: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.md,
    minHeight: SIZE.touch,
    paddingHorizontal: S.xs,
    borderTopWidth: 1,
    borderTopColor: C.control,
  },
  nextText: { ...T.pill, fontWeight: '400', flex: 1, color: C.textMuted },
});
