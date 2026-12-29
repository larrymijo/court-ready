import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import Ionicons from '@/components/Icon';
import { MovementPreview } from '@/components/MovementLoop';
import { Button, Chip, IconButton, Row, Sheet, Txt, fieldStyle, type SheetAction } from '@/components/ui';
import { CorrectSetSheet } from '@/components/workout/CorrectSetSheet';
import { NumberBadge } from '@/components/workout/ExerciseRows';
import { PainPicker, painTone } from '@/components/workout/PainPicker';
import { SetEditor, SetRow, WarmupChips, type WarmupChip } from '@/components/workout/SetRows';
import { EasierSwaps, SwapRow } from '@/components/workout/Swaps';
import { useExercisePlan, type ExercisePlan } from '@/components/workout/useExercisePlan';
import { useSuggestContext } from '@/components/workout/useSuggestions';
import { getMovementPair } from '@/lib/exerciseMedia';
import { formatClock, setLabels } from '@/lib/format';
import { confirm } from '@/lib/platform';
import { repsText } from '@/lib/program';
import { rirAim, setsText, type SetGoal } from '@/lib/progression';
import { isWorkingSet } from '@/lib/stats';
import { easierSwaps, swapsFor, TOP_SWAPS } from '@/lib/suggest';
import type { Workout, WorkoutExercise, WorkoutSet } from '@/lib/types';
import type { WarmupSet } from '@/lib/warmup';
import { isStopped, missingFrom, PAIN_CAREFUL, PAIN_STOP } from '@/lib/workoutFlow';
import { planItemOf, planWorkoutOf } from '@/lib/workoutPlan';
import { useStore, type SetCorrection } from '@/store/useStore';
import { C, R, S, T } from '@/theme';

/** What can be done with an open exercise. */
export interface BlockActions {
  /** Makes it the exercise that the button at the bottom logs, with this set or its first open one. */
  onActivate: (setId?: string) => void;
  onLog: (plan: ExercisePlan, set: WorkoutSet, planned: SetGoal) => void;
  onWarmup: (plan: ExercisePlan, set: WarmupSet) => void;
  /** In a past workout a tap on the name closes it again. */
  onClose?: () => void;
  /** Null at the top of the list. */
  onMoveUp: (() => void) | null;
  /** Null at the end of the list. */
  onMoveDown: (() => void) | null;
}

/**
 * One exercise of the open card: what was done last time, its warm-up and its sets, with the set to do
 * now open. Tap its name for how to do it.
 */
export function ExerciseBlock({
  we,
  workout,
  number,
  superset,
  active,
  current,
  note,
  ...actions
}: {
  we: WorkoutExercise;
  workout: Workout;
  /** "2", or "5a" in a superset. */
  number: string;
  superset: boolean;
  /** The one to do now. In a superset the partners take turns. */
  active: boolean;
  /** Its set to log now. */
  current: WorkoutSet | undefined;
  /** How its superset goes, for the first partner. */
  note?: string | null;
  /** Takes the view of the set to do now, to keep it on the screen. */
  attachSet: (view: View | null) => void;
} & BlockActions) {
  const plan = useExercisePlan(workout, we);
  if (!plan) return null;
  return <Block we={we} workout={workout} number={number} superset={superset} active={active} current={current} note={note} plan={plan} {...actions} />;
}

function Block({
  we,
  workout,
  number,
  superset,
  active,
  current,
  note,
  plan,
  attachSet,
  onActivate,
  onLog,
  onWarmup,
  onClose,
  onMoveUp,
  onMoveDown,
}: Parameters<typeof ExerciseBlock>[0] & { plan: ExercisePlan }) {
  const { ex, last, otherRangeSince, targets, planned, ladder, warmups } = plan;
  const ctx = useSuggestContext(workout);
  const plans = useStore((s) => s.plans);
  const remembered = useStore((s) => s.settings.restByExercise[we.exerciseId]);
  const updateSet = useStore((s) => s.updateSet);
  const setWeightFrom = useStore((s) => s.setWeightFrom);
  const uncompleteSet = useStore((s) => s.uncompleteSet);
  const toggleSetType = useStore((s) => s.toggleSetType);
  const removeSet = useStore((s) => s.removeSet);
  const addSet = useStore((s) => s.addSet);
  const skipWarmup = useStore((s) => s.skipWarmup);
  const setPain = useStore((s) => s.setPain);
  const setNote = useStore((s) => s.setNote);
  const removeExercise = useStore((s) => s.removeExercise);
  const swapExercise = useStore((s) => s.swapExercise);

  const [menu, setMenu] = useState(false);
  const [swapMenu, setSwapMenu] = useState(false);
  const [setMenuFor, setSetMenuFor] = useState<string | null>(null);
  const [changing, setChanging] = useState<string | null>(null);
  const [painOpen, setPainOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(we.note.length > 0);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [logAnyway, setLogAnyway] = useState(false);

  const past = !!workout.loggedLater;
  const target = we.target;
  const pair = getMovementPair(ex.id);
  const cue = planItemOf(planWorkoutOf(plans, workout), we)?.cue;
  const labels = setLabels(we.sets);
  const working = we.sets.filter((s) => s.type === 'normal');
  const pain = we.pain;
  const stopped = isStopped(we);
  // The sets of the other partners stay closed until it is their turn. A past workout has no set to do now.
  const open = active && !past && (!stopped || logAnyway) ? current : undefined;

  // Today's rating counts; until there is one, last time's does.
  const lastPain = ctx.last.get(ex.id)?.pain ?? null;
  const careful = (pain ?? lastPain ?? 0) >= PAIN_CAREFUL;
  const easier = careful ? easierSwaps(ex, ctx) : [];
  const easierIds = new Set(easier.flatMap((g) => g.suggestions.map((x) => x.ex.id)));
  // The usual swaps fill up what is left, except when it hurts too much right now.
  const others = stopped ? [] : swapsFor(ex, ctx).filter((x) => !easierIds.has(x.ex.id)).slice(0, TOP_SWAPS - easierIds.size);
  const started = we.sets.some(isWorkingSet);
  const offerEasier = easierIds.size > 0 && pain == null && (lastPain ?? 0) >= PAIN_STOP && !started;
  const swapTo = (exerciseId: string) => {
    setSwapMenu(false);
    swapExercise(we.id, exerciseId);
  };
  const ratePain = (value: number | null) => {
    // It stays open when it is stopped: what is easier on the joint stands here.
    onActivate();
    setPain(we.id, value);
    if ((value ?? 0) >= PAIN_STOP) setPainOpen(false);
  };

  // Why today's numbers are what they are: said when the weight changes. A rep more speaks for itself.
  const reason = targets && !started && targets.kind !== 'repeat' ? targets.reason : null;
  const lastText = last ? `Last time${otherRangeSince && target ? ` at ${repsText(target)}` : ''} ${setsText(ex, last.sets)}` : null;

  // A sheet has to close before another one opens.
  const later = (then: () => void) => () => setTimeout(then, 250);
  const actions: SheetAction[] = [
    { label: 'How to do it', icon: 'book-outline', onPress: () => router.push(`/exercise/${ex.id}`) },
    { label: 'Swap', icon: 'swap-horizontal', onPress: later(() => setSwapMenu(true)) },
    ...(past ? [] : [{ label: painOpen ? 'Hide pain rating' : 'It hurts', icon: 'medkit-outline' as const, onPress: () => setPainOpen(!painOpen) }]),
    { label: noteOpen ? 'Hide note' : 'Add a note', icon: 'create-outline', onPress: () => setNoteOpen(!noteOpen) },
    { label: 'Add a set', icon: 'add', onPress: () => addSet(we.id) },
    ...(we.skipWarmup && ladder.length > 0 && !started ? [{ label: 'Suggest warm-up sets', icon: 'flame-outline' as const, onPress: () => skipWarmup(we.id, false) }] : []),
    ...(onMoveUp ? [{ label: 'Move up', icon: 'arrow-up' as const, onPress: onMoveUp }] : []),
    ...(onMoveDown ? [{ label: 'Move down', icon: 'arrow-down' as const, onPress: onMoveDown }] : []),
    {
      label: 'Remove from this workout',
      icon: 'trash-outline',
      destructive: true,
      onPress: later(async () => {
        const logged = we.sets.some((s) => s.done);
        if (!logged || (await confirm(`Remove ${ex.name}?`, 'Its logged sets are deleted.', 'Remove exercise', true, 'Keep it'))) removeExercise(we.id);
      }),
    },
  ];

  const menuSet = we.sets.find((s) => s.id === setMenuFor);
  const setActions: SheetAction[] = menuSet
    ? [
        {
          label: menuSet.type === 'warmup' ? 'Make it a working set' : 'Make it a warm-up set',
          icon: 'flame-outline',
          onPress: () => toggleSetType(we.id, menuSet.id),
        },
        { label: 'Add a set', icon: 'add', onPress: () => addSet(we.id) },
        // The only one goes with the exercise, from the menu above.
        ...(we.sets.length > 1 ? [{ label: 'Remove this set', icon: 'trash-outline' as const, destructive: true, onPress: () => removeSet(we.id, menuSet.id) }] : []),
      ]
    : [];

  // The warm-up: sets that are in the workout, then the suggested ones that are left.
  const chips: WarmupChip[] = [
    ...we.sets.flatMap((s, i) =>
      s.type === 'warmup'
        ? [{
            key: s.id,
            weight: planned[i].weight ?? 0,
            reps: planned[i].reps ?? 0,
            done: s.done,
            // Unticked, a suggested one is a suggestion again.
            onPress: () => (!s.done ? onLog(plan, s, planned[i]) : ladder.length > 0 ? removeSet(we.id, s.id) : uncompleteSet(we.id, s.id)),
          }]
        : [],
    ),
    ...warmups.map((w, i) => ({ ...w, key: `next-${i}`, done: false, onPress: () => onWarmup(plan, w) })),
  ];
  const openWarmup = open?.type === 'warmup' ? open : undefined;

  const tick = (set: WorkoutSet, goal: SetGoal) => {
    // A past workout has no set that is open, so the sheet asks for what is missing.
    if (!set.done && past && missingFrom(ex, goal)) return setChanging(set.id);
    if (!set.done) return onLog(plan, set, goal);
    onActivate();
    uncompleteSet(we.id, set.id);
  };
  const changed = we.sets.find((s) => s.id === changing);
  const saveChange = (set: WorkoutSet, values: SetCorrection) => {
    setChanging(null);
    // The sets after it are lifted with the same weight, as far as they aren't done.
    if (!set.done) setWeightFrom(we.id, set.id, values.weight);
    updateSet(we.id, set.id, { ...values, done: true });
  };

  const painPicker = (
    <View style={{ gap: S.sm }}>
      <PainPicker value={pain} onChange={ratePain} />
      <Txt v="caption">0–2 go on · 3 dull ache, don’t add weight · 4+ or sharp: stop and swap</Txt>
    </View>
  );

  return (
    <>
      <View style={styles.head}>
        <View style={{ paddingTop: 1 }}>
          <NumberBadge label={number} superset={superset} now={active} />
        </View>
        <Pressable
          accessibilityRole="button"
          aria-expanded={onClose ? true : detailsOpen}
          accessibilityLabel={`${ex.name}. ${onClose ? 'Close' : detailsOpen ? 'Hide the details' : 'Show the details'}.`}
          onPress={onClose ?? (() => setDetailsOpen(!detailsOpen))}
          style={({ pressed }) => [styles.title, pressed && { opacity: 0.7 }]}>
          <Text role="heading" aria-level={2} style={styles.name}>
            {ex.name}
          </Text>
          {lastText ? <Txt v="small">{lastText}</Txt> : null}
          {reason ? (
            <Txt v="small" color={C.text}>
              {reason}
            </Txt>
          ) : null}
        </Pressable>
        <IconButton plain icon="ellipsis-horizontal" color={C.textMuted} label={`More for ${ex.name}`} onPress={() => setMenu(true)} style={styles.more} />
      </View>

      {detailsOpen ? (
        <View style={styles.details}>
          {pair ? <MovementPreview exercise={ex} pair={pair} large /> : null}
          <View style={{ flex: 1, gap: S.xs }}>
            {target ? (
              <Txt v="small">
                {target.sets} × {repsText(target, ex.perSide)} · RIR {target.rir} · rest {formatClock(remembered ?? we.restSec)}
              </Txt>
            ) : null}
            {cue ? (
              <Txt v="small" color={C.text}>
                {cue}
              </Txt>
            ) : null}
            {ex.kind === 'standard' && ex.dose ? <Txt v="small">{ex.dose}</Txt> : null}
            {note ? <Txt v="small">{note}</Txt> : null}
            {targets && !reason ? <Txt v="small">{targets.reason}</Txt> : null}
            <Button variant="ghost" title="How to do it" iconRight="chevron-forward" onPress={() => router.push(`/exercise/${ex.id}`)} style={styles.howTo} />
          </View>
        </View>
      ) : null}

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
          <EasierSwaps groups={easier} stop onSwap={swapTo} />
          <View>
            <Txt v="small">If it keeps happening for 2–3 sessions, see a physio.</Txt>
            <Button variant="ghost" title="Pain rules" iconRight="chevron-forward" onPress={() => router.push('/guide/pain')} style={styles.howTo} />
          </View>
        </View>
      ) : null}
      {pain != null && !painOpen && !stopped ? (
        <Chip icon="medkit-outline" label={`Pain ${pain}/10`} tone={painTone(pain)} accessibilityLabel={`Pain ${pain} of 10. Tap to change.`} onPress={() => setPainOpen(true)} style={{ marginVertical: S.xs }} />
      ) : null}
      {painOpen && !stopped ? <View style={{ paddingVertical: S.sm }}>{painPicker}</View> : null}
      {offerEasier ? (
        <Pressable accessibilityRole="button" onPress={() => setSwapMenu(true)} style={({ pressed }) => [styles.easier, pressed && { opacity: 0.7 }]}>
          <Ionicons name="swap-horizontal" size={20} color={C.text} />
          <Text style={styles.easierText}>{reason ? 'See easier swaps' : 'It hurt last time: see easier swaps'}</Text>
          <Ionicons name="chevron-forward" size={18} color={C.textFaint} />
        </Pressable>
      ) : null}

      {chips.length > 0 && !stopped ? <WarmupChips ex={ex} chips={chips} onSkip={() => skipWarmup(we.id)} /> : null}
      {openWarmup ? (
        <SetEditor
          ex={ex}
          set={openWarmup}
          label="W"
          planned={planned[we.sets.indexOf(openWarmup)]}
          aim={null}
          onWeight={(weight) => updateSet(we.id, openWarmup.id, { weight })}
          onReps={(reps) => updateSet(we.id, openWarmup.id, { reps })}
          onRir={() => {}}
          onMenu={() => setSetMenuFor(openWarmup.id)}
        />
      ) : null}

      {we.sets.map((s, i) => {
        if (s.type === 'warmup') return null;
        if (s.id === open?.id) {
          return (
            <View key={s.id} ref={attachSet}>
              <SetEditor
                ex={ex}
                set={s}
                label={labels[i]}
                planned={planned[i]}
                aim={target ? rirAim(target.rir, s === working[working.length - 1]) : null}
                onWeight={(weight) => setWeightFrom(we.id, s.id, weight)}
                onReps={(reps) => updateSet(we.id, s.id, { reps })}
                onRir={(rir) => updateSet(we.id, s.id, { rir })}
                onMenu={() => setSetMenuFor(s.id)}
              />
              {stopped ? <Button small variant="secondary" title={`Log set ${labels[i]}`} onPress={() => onLog(plan, s, planned[i])} /> : null}
            </View>
          );
        }
        return (
          <SetRow
            key={s.id}
            ex={ex}
            set={s}
            label={labels[i]}
            planned={planned[i]}
            onTick={() => tick(s, planned[i])}
            onOpen={() => (s.done || past ? setChanging(s.id) : onActivate(s.id))}
            onMenu={() => setSetMenuFor(s.id)}
          />
        );
      })}
      {/* The set that hurt may still have to be logged. */}
      {stopped && current && !logAnyway ? (
        <Button small variant="ghost" title={`Log ${current.type === 'warmup' ? 'the warm-up set' : `set ${labels[we.sets.indexOf(current)]}`} too`} onPress={() => { onActivate(); setLogAnyway(true); }} />
      ) : null}
      {!current && !stopped ? (
        <Button variant="ghost" icon="add" title="Add a set" onPress={() => { addSet(we.id); onActivate(); }} style={styles.addSet} />
      ) : null}

      {noteOpen ? (
        <TextInput
          value={we.note}
          onChangeText={(t) => setNote(we.id, t)}
          placeholder="Seat height, grip, how it felt…"
          placeholderTextColor={C.textFaint}
          accessibilityLabel={`Note for ${ex.name}`}
          multiline
          style={[fieldStyle, { marginVertical: S.sm }]}
        />
      ) : null}

      <Sheet visible={menu} title={ex.name} actions={actions} onClose={() => setMenu(false)} />
      <Sheet
        visible={swapMenu}
        title={`Swap ${ex.name}`}
        subtitle={easier.length > 0 ? undefined : others.length > 0 ? 'Best match first' : 'No close match in the Library'}
        actions={[{ label: 'Browse all exercises', icon: 'search-outline', onPress: () => router.push(`/exercises?swap=${we.id}`) }]}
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
      {changed ? (
        <CorrectSetSheet
          key={changed.id}
          ex={ex}
          set={{ ...changed, ...planned[we.sets.indexOf(changed)] }}
          usual={plan.usual}
          title={`${ex.name}, ${changed.type === 'warmup' ? 'warm-up' : `set ${labels[we.sets.indexOf(changed)]}`}`}
          onSave={(values) => saveChange(changed, values)}
          onDelete={we.sets.length > 1 ? () => {
            setChanging(null);
            removeSet(we.id, changed.id);
          } : undefined}
          onClose={() => setChanging(null)}
        />
      ) : null}
      <Sheet visible={!!menuSet} title={menuSet ? (menuSet.type === 'warmup' ? 'Warm-up set' : `Set ${labels[we.sets.indexOf(menuSet)]}`) : ''} actions={setActions} onClose={() => setSetMenuFor(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  title: { flex: 1, minHeight: 44, gap: 2 },
  name: { fontSize: 17, lineHeight: 24, fontWeight: '700', letterSpacing: -0.17, color: C.text },
  // The dots stand level with the name.
  more: { marginTop: -9, marginRight: -S.sm },
  details: { flexDirection: 'row', alignItems: 'flex-start', gap: S.md, paddingTop: 6 },
  howTo: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  // Pain 4+ is the one place besides delete where the app uses red.
  alert: { borderWidth: 1, borderColor: C.danger, borderRadius: R.button, paddingTop: S.sm, paddingBottom: 6, paddingHorizontal: 14, gap: S.md, marginVertical: S.sm },
  easier: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  easierText: { ...T.secondary, fontWeight: '600', flex: 1, color: C.text },
  addSet: { alignSelf: 'flex-start', paddingHorizontal: 6 },
  swaps: { gap: S.md, padding: S.sm, paddingTop: S.xs },
});
