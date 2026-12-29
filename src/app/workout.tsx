import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Ionicons from '@/components/Icon';
import { Button, Check, IconButton, Txt } from '@/components/ui';
import { Additions } from '@/components/workout/Additions';
import { ChecklistRow } from '@/components/workout/ChecklistRow';
import { ExerciseBlock } from '@/components/workout/ExerciseBlock';
import { DoneRow, ExerciseRow, goalText } from '@/components/workout/ExerciseRows';
import { KeepInView } from '@/components/workout/keepInView';
import { PastFields } from '@/components/workout/PastFields';
import { QuickAdd } from '@/components/workout/QuickAdd';
import { RestFullScreen, WorkoutBar, type UpNext } from '@/components/workout/RestTimer';
import { useExercisePlan, type ExercisePlan } from '@/components/workout/useExercisePlan';
import { currentWeekGaps } from '@/components/workout/useSuggestions';
import { WorkoutName } from '@/components/workout/WorkoutName';
import { checklist } from '@/data/checklists';
import { ask } from '@/lib/dialog';
import { formatElapsed, formatKg, plural, setLabels } from '@/lib/format';
import { DISMISS_KEYBOARD } from '@/lib/keyboard';
import { confirm, successFeedback, tapFeedback } from '@/lib/platform';
import type { SetGoal } from '@/lib/progression';
import { armSound } from '@/lib/sound';
import { isWorkingSet } from '@/lib/stats';
import type { Workout, WorkoutExercise, WorkoutSet } from '@/lib/types';
import { useNow } from '@/lib/useNow';
import { WARMUP_REST_SEC, type WarmupSet } from '@/lib/warmup';
import type { WeekGaps } from '@/lib/weekGaps';
import { currentSet, exerciseNumbers, groupsOf, hasSetsLeft, isStopped, isUnusualWeight, nextExercise, resumeAt, supersetOf } from '@/lib/workoutFlow';
import { cooldownOf, planWorkoutOf, warmupKindOf, warmupMark, workoutPhaseText } from '@/lib/workoutPlan';
import { useExerciseLookup } from '@/store/useExerciseLookup';
import { useStore } from '@/store/useStore';
import { C, R, S, T } from '@/theme';

/** The exercise a workout opens at: the one logged last if it goes on, or the first. */
function openingExercise(): string | null {
  const exercises = useStore.getState().active?.exercises ?? [];
  return exercises[resumeAt(exercises) ?? -1]?.id ?? null;
}

const workingSets = (exercises: readonly WorkoutExercise[]) => exercises.flatMap((e) => e.sets).filter((s) => s.type === 'normal');

/** The workout in progress on one page: every exercise with its sets, the one to do now open. Also a past workout being entered. */
export default function WorkoutScreen() {
  const active = useStore((s) => s.active);
  const settings = useStore((s) => s.settings);
  const finishWorkout = useStore((s) => s.finishWorkout);
  const discardWorkout = useStore((s) => s.discardWorkout);
  const completeSet = useStore((s) => s.completeSet);
  const logWarmup = useStore((s) => s.logWarmup);
  const moveExercise = useStore((s) => s.moveExercise);
  const startRest = useStore((s) => s.startRest);
  const rest = useStore((s) => s.rest);
  const warmupChecked = useStore((s) => s.warmupChecked);
  const cooldownChecked = useStore((s) => s.cooldownChecked);
  const plans = useStore((s) => s.plans);
  const lookup = useExerciseLookup();
  const insets = useSafeAreaInsets();
  const past = !!active?.loggedLater;

  // The exercise that is open. Null: the first one with sets left, or none when all are done.
  const [chosen, setChosen] = useState<string | null>(openingExercise);
  // The set that was tapped to do it before the ones above it.
  const [chosenSet, setChosenSet] = useState<string | null>(null);
  // Full screen or not, chosen for one rest; the next rest opens as the setting says.
  const [restView, setRestView] = useState<{ startedAt?: number; full: boolean } | null>(null);
  // What the week is missing, as it was when the last set was logged. Every exercise is offered once.
  const [gaps, setGaps] = useState<WeekGaps | null>(null);
  const [offered, setOffered] = useState<readonly string[]>([]);
  const [keep] = useState(() => new KeepInView());

  const keepAwake = settings.keepAwake && !!active && !past;
  useEffect(() => {
    if (!keepAwake) return;
    activateKeepAwakeAsync('workout').catch(() => {});
    return () => {
      deactivateKeepAwake('workout').catch(() => {});
    };
  }, [keepAwake]);

  const exercises = active?.exercises ?? [];
  const found = exercises.findIndex((e) => e.id === chosen);
  // A past workout starts with every exercise closed: most of them were done as planned.
  const index = found >= 0 ? found : past ? -1 : exercises.findIndex(hasSetsLeft);
  const we = exercises[index];
  const plan = useExercisePlan(active, we);
  /** The set to log now: the one that was tapped, or the first one that isn't done. */
  const currentOf = (e: WorkoutExercise | undefined) => e?.sets.find((s) => s.id === chosenSet && !s.done) ?? currentSet(e);
  const current = currentOf(we);

  // The list goes along with what is open: its first exercise stands for a superset.
  const openCard = we ? exercises[supersetOf(exercises, index)[0]].id : null;
  const openSet = current?.id;
  useEffect(() => {
    void keep.follow(openCard);
  }, [keep, openCard, openSet]);

  if (!active) {
    return (
      <View style={[styles.empty, { paddingTop: insets.top + S.xl }]}>
        <Txt v="h1" accessibilityRole="header">
          No workout in progress
        </Txt>
        <Button title="Back" variant="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>
    );
  }

  const gym = planWorkoutOf(plans, active);
  const warmupKind = past ? null : warmupKindOf(gym);
  const cooldown = past ? undefined : cooldownOf(gym);
  const groups = groupsOf(exercises);
  const numbers = exerciseNumbers(exercises);
  const sets = workingSets(exercises);
  const doneSets = sets.filter((s) => s.done).length;
  const nameOf = (e: { exerciseId: string }) => lookup.get(e.exerciseId).name;

  const open = (id: string | null, setId: string | null = null) => {
    setChosen(id);
    setChosenSet(setId);
  };

  const save = () => {
    const warm = past ? undefined : warmupMark(plans, active, warmupChecked);
    const id = finishWorkout({
      ...(warm === undefined ? {} : { warmupDone: warm }),
      ...(cooldown ? { cooldownDone: cooldown.steps.every((_, i) => cooldownChecked.includes(i)) } : {}),
    });
    if (!id) return;
    successFeedback();
    router.replace(past ? `/history/${id}` : `/history/${id}?new=1`);
  };

  const discard = () => {
    discardWorkout();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const onFinish = async () => {
    if (!sets.some((s) => s.done && (s.reps ?? 0) > 0)) {
      if (await confirm('Nothing logged yet', 'Log at least one set to save this workout.', 'Discard workout', true, 'Keep training')) discard();
      return;
    }
    // Sets of an exercise that was stopped for pain are left open on purpose.
    const left = workingSets(exercises.filter((e) => !isStopped(e))).filter((s) => !s.done).length;
    if (left > 0) {
      const ok = await confirm('Finish now?', `${plural(left, 'set')} ${left === 1 ? 'is' : 'are'} still open and won’t be saved.`, 'Finish workout', false, 'Keep training');
      if (!ok) return;
    }
    save();
  };

  const onDiscard = async () => {
    const text = doneSets > 0 ? `${plural(doneSets, past ? 'set' : 'logged set')} ${doneSets === 1 ? 'is' : 'are'} deleted.` : '';
    if (past && doneSets === 0) discard();
    else if (await confirm(past ? 'Leave without saving?' : 'Discard this workout?', text, past ? 'Leave' : 'Discard workout', true, past ? 'Go on' : 'Keep training')) discard();
  };

  const onAdd = () => router.push('/exercises?pick=1');

  const onMove = (e: WorkoutExercise, by: -1 | 1) => {
    moveExercise(e.id, by);
    // One that wasn't started is moved to do it later, or sooner: the first one that is left opens.
    if (!e.sets.some((s) => s.done)) open(null);
  };

  /** A slip of the finger would become a record and next time's goal: 220 kg instead of 22. */
  const isMeant = async (p: ExercisePlan, e: WorkoutExercise, weight: number | null, warmup: boolean) => {
    const lifted = [...(p.last?.sets ?? []), ...e.sets.filter(isWorkingSet)].map((s) => s.weight ?? 0);
    const usual = lifted.length ? Math.max(...lifted) : null;
    if (!isUnusualWeight(weight, usual, p.ex.increment, warmup)) return true;
    const text = `${formatKg(weight!)} kg`;
    return ask(`${text}?`, `You usually lift about ${formatKg(usual!)} kg.`, [{ label: `Log ${text}`, value: true }, { label: 'Change it', value: false, kind: 'main' }], false);
  };

  /** A weighted lift needs its weight; 0 is fine for an empty machine. */
  const missingFrom = (p: ExercisePlan, goal: SetGoal) =>
    p.ex.tracking === 'weight_reps' && p.ex.equipment !== 'bodyweight' && goal.weight == null ? 'Enter the weight' : !goal.reps ? 'Enter the reps' : null;

  const rested = (e: WorkoutExercise, p: ExercisePlan, setId: string, seconds: number, warmup: boolean) => {
    if (past || !settings.restTimer || seconds <= 0) return;
    // A rest after a warm-up set isn't remembered as the rest of the exercise.
    startRest(seconds, p.ex.name, { ...(warmup ? {} : { exerciseId: e.exerciseId }), workoutExerciseId: e.id, setId });
  };

  const onLog = async (e: WorkoutExercise, p: ExercisePlan, set: WorkoutSet, goal: SetGoal) => {
    const warmup = set.type === 'warmup';
    if (missingFrom(p, goal)) return open(e.id, set.id);
    // A browser only lets a tap switch the sound on, so not after the question.
    if (!past && settings.restTimer && settings.restSound) armSound();
    if (!(await isMeant(p, e, goal.weight, warmup))) return;
    tapFeedback();
    const seconds = completeSet(e.id, set.id, goal);
    const after = useStore.getState().active?.exercises ?? [];
    const at = after.findIndex((x) => x.id === e.id);
    if (past) return;
    const next = nextExercise(after, at);
    if (next !== null) {
      rested(e, p, set.id, seconds, warmup);
      open(after[next].id);
      return;
    }
    setChosen(null);
    const missing = currentWeekGaps();
    if (missing.additions.some((a) => !offered.includes(a.ex.id))) {
      setOffered([...offered, ...missing.additions.map((a) => a.ex.id)]);
      setGaps(missing);
    }
    keep.showEnd();
  };

  const onWarmup = (e: WorkoutExercise, p: ExercisePlan, step: WarmupSet) => {
    if (settings.restTimer && settings.restSound) armSound();
    tapFeedback();
    rested(e, p, logWarmup(e.id, step), WARMUP_REST_SEC, true);
    open(e.id);
  };

  // What the button at the bottom does: a warm-up set, then the sets, then the next exercise.
  const at = we && current ? we.sets.indexOf(current) : -1;
  const goal = plan && at >= 0 ? plan.planned[at] : undefined;
  const labels = we ? setLabels(we.sets) : [];
  const step = we && !isStopped(we) ? plan?.warmups[0] : undefined;
  const missing = plan && goal && !step ? missingFrom(plan, goal) : null;
  const firstOpen = exercises.find((e) => hasSetsLeft(e) && e.id !== we?.id);
  const countOf = we ? we.sets.filter((s) => s.type === 'normal').length : 0;

  const main: { title: string; disabled?: boolean; onPress: () => void } | null = past
    ? { title: doneSets > 0 ? `Save workout · ${plural(doneSets, 'set')}` : 'Tick what you did', disabled: doneSets === 0, onPress: save }
    : we && plan && step
      ? { title: `Log warm-up set · ${goalText(plan.ex, step)}`, onPress: () => onWarmup(we, plan, step) }
      : we && plan && current && goal && !isStopped(we)
        ? {
            title: missing ?? `Log ${current.type === 'warmup' ? 'warm-up set' : `set ${labels[at]}`} · ${goalText(plan.ex, goal)}`,
            disabled: !!missing,
            onPress: () => void onLog(we, plan, current, goal),
          }
        : firstOpen
          ? { title: `Next: ${nameOf(firstOpen)}`, onPress: () => open(firstOpen.id) }
          : sets.length > 0
            ? { title: 'Finish workout', onPress: onFinish }
            : null;

  const other = !!we && we.id !== rest?.workoutExerciseId;
  const upNext: UpNext | null =
    we && plan && (step || goal) && !isStopped(we)
      ? {
          title: `Next: ${other ? plan.ex.name : step || current?.type === 'warmup' ? 'warm-up set' : `set ${labels[at]} of ${countOf}`}`,
          goal: missing ?? goalText(plan.ex, step ?? goal!),
        }
      : firstOpen
        ? { title: 'Next', goal: nameOf(firstOpen) }
        : null;

  const full = !!rest && !past && (restView && restView.startedAt === rest.startedAt ? restView.full : settings.restFullScreen);

  const phase = active.phase === 'deload' || active.phase === 'learn' ? workoutPhaseText(plans, active).rule : null;
  const planned = !!active.sessionId;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* Behind the timer on the whole screen nothing is read out. */}
      <View style={{ flex: 1 }} aria-hidden={full || undefined}>
        <View style={[styles.header, { paddingTop: insets.top + 2 }]}>
          <View style={[styles.side, past && styles.sidePast]}>
            {past ? (
              <Button variant="ghost" size="medium" title="Cancel" onPress={onDiscard} style={{ paddingHorizontal: S.sm }} />
            ) : (
              <>
                <IconButton plain icon="chevron-down" size={24} label="Minimise workout" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
                <IconButton plain icon="add" size={26} label="Add exercise" onPress={onAdd} />
              </>
            )}
          </View>
          <View style={styles.middle}>
            {past ? <Text style={styles.time} accessibilityRole="header">Past workout</Text> : <Elapsed since={active.startedAt} />}
            {past ? null : (
              <Text style={styles.sub} numberOfLines={1} accessibilityRole="header">
                {sets.length > 0 ? `${doneSets} of ${plural(sets.length, 'set')} · ` : ''}
                {active.name}
              </Text>
            )}
          </View>
          <View style={[styles.side, { justifyContent: 'flex-end' }, past && styles.sidePast]}>
            {past ? null : <Button size="pill" variant="outline" title="Finish" onPress={onFinish} />}
          </View>
        </View>
        {past ? null : <Segments groups={groups} exercises={exercises} />}

        <View ref={(v) => keep.attachFrame(v)} style={{ flex: 1 }}>
          <ScrollView
            ref={(l) => keep.attachList(l)}
            style={{ flex: 1 }}
            contentContainerStyle={styles.list}
            automaticallyAdjustKeyboardInsets
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={DISMISS_KEYBOARD}>
            <View ref={(v) => keep.attachStart(v)} />
            {past ? <PastFields workout={active} /> : null}
            {phase || active.gameMode ? <Txt v="small" style={{ paddingVertical: S.sm }}>{phase ?? 'Game mode: fewer sets and an easy effort, so you are fresh to play.'}</Txt> : null}
            {!planned && !past ? <WorkoutName name={active.name} large /> : null}
            {warmupKind ? <ChecklistRow list="warmup" checklist={checklist(warmupKind)!} /> : null}

            {groups.map((group, g) =>
              group.includes(index) ? (
                <View key={exercises[group[0]].id} style={styles.card}>
                  {group.map((i, n) => {
                    const e = exercises[i];
                    return (
                      <View key={`${e.id}:${e.exerciseId}`} style={n > 0 && styles.partner}>
                        <ExerciseBlock
                          we={e}
                          workout={active}
                          number={numbers[i]}
                          superset={group.length > 1}
                          active={i === index}
                          current={currentOf(e)}
                          note={n === 0 && e.group ? gym?.groups[e.group] : null}
                          attachSet={(v) => keep.attachSet(v)}
                          onActivate={(setId) => open(e.id, setId)}
                          onLog={(p, s, to) => void onLog(e, p, s, to)}
                          onWarmup={(p, s) => onWarmup(e, p, s)}
                          onClose={past ? () => setChosen(null) : undefined}
                          onMoveUp={g > 0 ? () => onMove(e, -1) : null}
                          onMoveDown={g < groups.length - 1 ? () => onMove(e, 1) : null}
                        />
                      </View>
                    );
                  })}
                </View>
              ) : (
                group.map((i) => (
                  <View key={exercises[i].id} ref={openCard && exercises[i + 1]?.id === openCard ? (v) => keep.attachAbove(v) : undefined}>
                    <ClosedExercise
                      we={exercises[i]}
                      workout={active}
                      number={numbers[i]}
                      superset={group.length > 1}
                      past={past}
                      onPress={() => open(exercises[i].id)}
                    />
                  </View>
                ))
              ),
            )}

            {exercises.length > 0 ? (
              <Pressable accessibilityRole="button" onPress={onAdd} style={({ pressed }) => [styles.add, pressed && { opacity: 0.7 }]}>
                <Ionicons name="add" size={22} color={C.text} style={styles.addIcon} />
                <Txt v="h2">Add exercise</Txt>
              </Pressable>
            ) : null}
            {!planned && doneSets === 0 ? <QuickAdd workout={active} /> : null}
            {gaps ? <Additions gaps={gaps} inWorkout={new Set(exercises.map((e) => e.exerciseId))} /> : null}
            {cooldown && exercises.length > 0 ? <ChecklistRow list="cooldown" checklist={cooldown} /> : null}
            {planned || past ? <WorkoutName name={active.name} /> : null}
            {gym?.shortOnTime && !past && doneSets < sets.length ? <Txt v="caption" style={{ paddingVertical: S.sm }}>{gym.shortOnTime}</Txt> : null}
            {past ? null : <Button title="Discard workout" variant="danger" onPress={onDiscard} style={{ marginTop: S.md }} />}
          </ScrollView>
        </View>

        <WorkoutBar main={main} upNext={upNext} onExpand={() => setRestView({ startedAt: rest?.startedAt, full: true })} />
      </View>

      {full ? <RestFullScreen key={rest?.startedAt} upNext={upNext} onShrink={() => setRestView({ startedAt: rest?.startedAt, full: false })} /> : null}
    </View>
  );
}

/** How long the workout has been going on. On its own, so the page isn't drawn again every second. */
function Elapsed({ since }: { since: number }) {
  return <Text style={styles.time}>{formatElapsed(useNow(1000) - since)}</Text>;
}

/** An exercise of the list that isn't open. */
function ClosedExercise({ we, workout, number, superset, past, onPress }: {
  we: WorkoutExercise;
  workout: Workout;
  number: string;
  superset: boolean;
  past: boolean;
  onPress: () => void;
}) {
  const plan = useExercisePlan(workout, we);
  const tickExercise = useStore((s) => s.tickExercise);
  if (!plan) return null;
  const done = !currentSet(we);
  // In a past workout all keep their sets in view, to tick them.
  if (!past && (done || isStopped(we))) {
    return <DoneRow ex={plan.ex} sets={we.sets} stopped={isStopped(we) ? we.pain : null} onPress={onPress} />;
  }
  return (
    <ExerciseRow
      number={number}
      superset={superset}
      ex={plan.ex}
      sets={we.sets}
      planned={plan.planned}
      onPress={onPress}
      trailing={
        past ? (
          <Pressable
            accessibilityRole="checkbox"
            aria-checked={done}
            accessibilityLabel={`${plan.ex.name}, done as planned`}
            // Without a weight there is no plan to follow: it has to be entered.
            onPress={() => (plan.planned.some((p) => !p.reps || (p.weight == null && plan.ex.tracking === 'weight_reps' && plan.ex.equipment !== 'bodyweight')) ? onPress() : tickExercise(we.id, !done, plan.planned))}
            style={({ pressed }) => [styles.tick, pressed && { opacity: 0.7 }]}>
            <Check done={done} size={26} />
          </Pressable>
        ) : undefined
      }
    />
  );
}

/** How far the workout is: a bar for every exercise or superset, as long as it has sets. */
function Segments({ groups, exercises }: { groups: readonly number[][]; exercises: readonly WorkoutExercise[] }) {
  return (
    <View style={styles.segments} aria-hidden>
      {groups.map((group) => {
        const sets = workingSets(group.map((i) => exercises[i]));
        const done = sets.filter((s) => s.done).length;
        return (
          <View key={exercises[group[0]].id} style={[styles.segment, { flex: Math.max(1, sets.length) }]}>
            <View style={{ height: 4, width: `${(100 * done) / Math.max(1, sets.length)}%`, backgroundColor: C.text }} />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, backgroundColor: C.bg, alignItems: 'center', gap: S.lg, padding: S.xl },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: S.sm, paddingRight: S.md, paddingBottom: 2, gap: S.xs },
  // Equal sides keep the clock in the middle of the screen.
  side: { width: 92, flexDirection: 'row', alignItems: 'center' },
  sidePast: { width: 76 },
  middle: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', gap: 1 },
  time: { ...T.button, fontWeight: '700', color: C.text },
  sub: { fontSize: 12, lineHeight: 16, color: C.textMuted, fontVariant: ['tabular-nums'] },
  segments: { flexDirection: 'row', gap: 4, paddingHorizontal: S.gutter, paddingVertical: 6 },
  segment: { height: 4, borderRadius: 2, backgroundColor: C.track, overflow: 'hidden' },
  list: { paddingTop: 2, paddingHorizontal: S.gutter, paddingBottom: S.xl },
  card: { marginHorizontal: -8, marginVertical: S.sm, paddingTop: S.md, paddingBottom: 6, paddingLeft: 14, paddingRight: S.md, borderRadius: R.card, backgroundColor: C.surface },
  partner: { marginTop: S.sm, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.hairline },
  add: { flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 56 },
  addIcon: { width: 30, textAlign: 'center' },
  tick: { width: 44, height: 48, marginRight: -9, alignItems: 'center', justifyContent: 'center' },
});
