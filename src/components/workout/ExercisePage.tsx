import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { MovementPreview } from '@/components/MovementLoop';
import { Button, Chip, IconButton, Row, Sheet, Txt, fieldStyle, type SheetAction } from '@/components/ui';
import { PainPicker, painTone } from '@/components/workout/PainPicker';
import { CurrentSet, SetLine, WarmupLine } from '@/components/workout/SetRows';
import { EasierSwaps, SwapRow } from '@/components/workout/Swaps';
import type { ExercisePlan } from '@/components/workout/useExercisePlan';
import { useSuggestContext } from '@/components/workout/useSuggestions';
import { getMovementPair } from '@/lib/exerciseMedia';
import { formatClock, setLabels } from '@/lib/format';
import { confirm } from '@/lib/platform';
import { repsText } from '@/lib/program';
import { setsText } from '@/lib/progression';
import { isWorkingSet } from '@/lib/stats';
import { easierSwaps, swapsFor, TOP_SWAPS } from '@/lib/suggest';
import type { Workout, WorkoutExercise } from '@/lib/types';
import { currentSet, isStopped, PAIN_CAREFUL, PAIN_STOP } from '@/lib/workoutFlow';
import { planItemOf, planWorkoutOf } from '@/lib/workoutPlan';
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
  log,
  onLog,
  onStop,
  onAdd,
}: {
  we: WorkoutExercise;
  index: number;
  workout: Workout;
  plan: ExercisePlan;
  /** Instructions of the superset it is in. */
  groupNote?: string | null;
  /** What comes after it, and how to go there. */
  next: { name: string; onPress: () => void } | null;
  /** What the button that logs the current set says. It is at the bottom of the screen until the exercise is stopped. */
  log: { title: string; disabled: boolean } | null;
  onLog: () => void;
  /** The pain rating has just stopped the exercise. */
  onStop: () => void;
  /** Opens the list to add exercises to the workout. */
  onAdd: () => void;
}) {
  const { ex, last, targets, planned, warmups } = plan;
  const ctx = useSuggestContext(workout);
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
  const [logAnyway, setLogAnyway] = useState(false);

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
  const stopped = isStopped(we);

  // The plan's goals for today stay as they were when the workout started, whatever is logged.
  const todayText = !targets || !target
    ? null
    : targets.kind === 'start'
      ? `${target.sets} × ${repsText(target, ex.perSide)}`
      : setsText(ex, targets.sets);

  // Today's rating counts; until there is one, last time's does.
  const lastPain = ctx.last.get(ex.id)?.pain ?? null;
  const careful = (pain ?? lastPain ?? 0) >= PAIN_CAREFUL;
  const easier = careful ? easierSwaps(ex, ctx) : [];
  const swaps = swapsFor(ex, ctx);
  const easierIds = new Set(easier.flatMap((g) => g.suggestions.map((x) => x.ex.id)));
  // The usual swaps fill up what is left, except when it hurts too much right now.
  const others = stopped ? [] : swaps.filter((x) => !easierIds.has(x.ex.id)).slice(0, TOP_SWAPS - easierIds.size);
  const offerEasier = easierIds.size > 0 && pain == null && (lastPain ?? 0) >= PAIN_STOP && !we.sets.some(isWorkingSet);
  const swapTo = (exerciseId: string) => {
    setSwapMenu(false);
    swapExercise(we.id, exerciseId);
  };
  const ratePain = (value: number | null) => {
    setPain(we.id, value);
    if ((value ?? 0) < PAIN_STOP) return;
    setPainOpen(false);
    if (!stopped) onStop();
  };
  // A sheet has to close before another one opens.
  const later = (open: () => void) => () => setTimeout(open, 250);
  const actions: SheetAction[] = [
    { label: 'How to do it', icon: 'book-outline', onPress: () => router.push(`/exercise/${ex.id}`) },
    { label: 'Swap exercise', icon: 'swap-horizontal', onPress: later(() => setSwapMenu(true)) },
    { label: painOpen ? 'Hide pain rating' : 'Rate pain (0–10)', icon: 'medkit-outline', onPress: () => setPainOpen(!painOpen) },
    { label: noteOpen ? 'Hide note' : 'Add a note', icon: 'create-outline', onPress: () => setNoteOpen(!noteOpen) },
    { label: 'Add set', icon: 'add', onPress: () => addSet(we.id) },
    { label: 'Add another exercise', icon: 'barbell-outline', onPress: onAdd },
    {
      label: 'Remove exercise',
      icon: 'trash-outline',
      destructive: true,
      onPress: later(async () => {
        const logged = we.sets.some((s) => s.done);
        if (!logged || (await confirm(`Remove ${ex.name}?`, 'Its logged sets are deleted.', 'Remove exercise', true, 'Keep it'))) removeExercise(we.id);
      }),
    },
  ];
  const swapActions: SheetAction[] = [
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

  const painPicker = (
    <View style={{ gap: S.sm }}>
      <PainPicker value={pain} onChange={ratePain} />
      <Txt v="caption">0–2 train as planned · 3 dull ache: OK, don’t add weight · 4+ or sharp: stop and swap</Txt>
    </View>
  );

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

      {stopped ? (
        <View style={styles.alert}>
          <Row gap={S.md}>
            <Txt v="h2" color={C.danger} accessibilityRole="header" style={{ flex: 1 }}>
              Stop this exercise today
            </Txt>
            <Button
              size="pill"
              variant="secondary"
              title={`Pain ${pain}/10`}
              iconRight={painOpen ? 'chevron-up' : 'chevron-down'}
              accessibilityLabel={`Pain ${pain} of 10. Tap to change.`}
              onPress={() => setPainOpen(!painOpen)}
            />
          </Row>
          {painOpen ? painPicker : null}
          <Txt v="small" color={C.text}>
            Pain 4+ or sharp means stop.
            {easierIds.size > 0 ? ' Swap to something easier on the joint that hurts.' : ''}
            {easierIds.size > 0 && we.sets.some((s) => s.done) ? ' Logged sets stay.' : ''}
          </Txt>
          <EasierSwaps groups={easier} stop onSwap={swapTo} />
          <View>
            <Txt v="small">If it keeps happening for 2–3 sessions, see a physio.</Txt>
            <Button variant="ghost" title="Pain rules" iconRight="chevron-forward" onPress={() => router.push('/guide/pain')} style={styles.painRules} />
          </View>
        </View>
      ) : null}

      {groupNote && !stopped ? <Txt v="small" color={C.text}>{groupNote}</Txt> : null}
      {ex.kind === 'standard' && ex.dose && !stopped ? <Txt v="small">{ex.dose}</Txt> : null}
      {cue && !stopped ? (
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
          {offerEasier ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setSwapMenu(true)}
              style={({ pressed }) => [styles.easier, pressed && { opacity: 0.7 }]}>
              <Ionicons name="swap-horizontal" size={20} color={C.text} />
              <Text style={styles.easierText}>See easier swaps</Text>
              <Ionicons name="chevron-forward" size={18} color={C.textFaint} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {pain != null && !painOpen && !stopped ? (
        <Chip
          icon="medkit-outline"
          label={`Pain: ${pain}/10`}
          tone={painTone(pain)}
          accessibilityLabel={`Pain ${pain} of 10. Tap to change.`}
          onPress={() => setPainOpen(true)}
        />
      ) : null}
      {painOpen && !stopped ? painPicker : null}

      <View style={{ gap: 6 }}>
        {warmups.length > 0 && !stopped ? <WarmupLine ex={ex} sets={warmups} done={false} onPress={() => insertWarmups(we.id, warmups)} /> : null}
        {foldWarmups ? (
          <WarmupLine ex={ex} sets={planned.filter((_, i) => we.sets[i].type === 'warmup')} done onPress={() => setWarmupsOpen(true)} />
        ) : null}
        {we.sets.map((s, i) => {
          if (foldWarmups && s.type === 'warmup') return null;
          if (s.id === current?.id && (!stopped || logAnyway)) {
            const title = s.type === 'warmup'
              ? `Warm-up ${we.sets.slice(0, i + 1).filter((x) => x.type === 'warmup').length} of ${warmupCount}`
              : `Set ${labels[i]} of ${workingCount}`;
            return (
              <View key={s.id} style={{ gap: 6 }}>
                <CurrentSet
                  ex={ex}
                  set={s}
                  title={title}
                  planned={planned[i]}
                  onWeight={(v) => (s.type === 'normal' ? setWeightFrom(we.id, s.id, v) : updateSet(we.id, s.id, { weight: v }))}
                  onReps={(v) => updateSet(we.id, s.id, { reps: v })}
                  onRir={(v) => updateSet(we.id, s.id, { rir: v })}
                  onMenu={() => setSetMenuFor(s.id)}
                />
                {stopped && log ? <Button small variant="secondary" {...log} onPress={onLog} /> : null}
              </View>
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
        {/* The set that hurt may still have to be logged. */}
        {stopped && current && !logAnyway ? (
          <Button
            small
            variant="ghost"
            title={`Log ${current.type === 'warmup' ? 'the warm-up set' : `set ${labels[we.sets.indexOf(current)]}`} too`}
            onPress={() => setLogAnyway(true)}
          />
        ) : null}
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

      {next && !stopped ? (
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

      <Button variant="ghost" icon="add" title="Add exercise" onPress={onAdd} style={{ alignSelf: 'center' }} />

      <Sheet visible={menu} title={ex.name} actions={actions} onClose={() => setMenu(false)} />
      <Sheet
        visible={swapMenu}
        title={`Swap ${ex.name}`}
        subtitle={easier.length > 0 ? undefined : others.length > 0 ? 'Best match first' : 'No close match in the Library'}
        actions={swapActions}
        onClose={() => setSwapMenu(false)}>
        <View style={styles.swaps}>
          {easier.length > 0 ? <EasierSwaps groups={easier} stop={stopped} onSwap={swapTo} /> : null}
          {others.length > 0 ? (
            <View style={{ gap: easier.length > 0 ? 2 : S.sm }}>
              {easier.length > 0 ? (
                <Txt v="label" accessibilityRole="header">
                  Other swaps
                </Txt>
              ) : null}
              {others.map((x) => (
                <SwapRow key={x.ex.id} suggestion={x} onPress={() => swapTo(x.ex.id)} />
              ))}
            </View>
          ) : null}
        </View>
      </Sheet>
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
  alert: { borderWidth: 1, borderColor: C.danger, borderRadius: R.button, paddingTop: S.sm, paddingBottom: 6, paddingHorizontal: 14, gap: S.md },
  painRules: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  easier: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: SIZE.touch,
    marginHorizontal: -14,
    marginBottom: -S.md,
    paddingHorizontal: 14,
    borderTopWidth: 1,
    borderTopColor: C.hairline,
  },
  easierText: { ...T.body, fontWeight: '600', flex: 1, color: C.text },
  swaps: { gap: S.md, padding: S.sm, paddingTop: S.xs },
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
