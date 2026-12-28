import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GymCooldown } from '@/components/sport/GymCooldown';
import { SessionBar } from '@/components/sport/SessionBar';
import { Button, IconButton, ProgressBar, Txt } from '@/components/ui';
import { EndPage } from '@/components/workout/EndPage';
import { ExercisePage } from '@/components/workout/ExercisePage';
import { RestBar, RestFullScreen, type UpNext } from '@/components/workout/RestTimer';
import { StartPage } from '@/components/workout/StartPage';
import { useExercisePlan } from '@/components/workout/useExercisePlan';
import { currentWeekGaps } from '@/components/workout/useSuggestions';
import { ask } from '@/lib/dialog';
import { formatElapsed, formatKg, formatSet, plural, setLabels } from '@/lib/format';
import { DISMISS_KEYBOARD } from '@/lib/keyboard';
import { confirm, successFeedback, tapFeedback } from '@/lib/platform';
import { pressOnce } from '@/lib/pressOnce';
import { goalNote } from '@/lib/progression';
import { isWorkingSet } from '@/lib/stats';
import { restClock } from '@/lib/rest';
import { armSound } from '@/lib/sound';
import { useNow } from '@/lib/useNow';
import type { WeekGaps } from '@/lib/weekGaps';
import { currentSet, hasSetsLeft, isStopped, isUnusualWeight, nextExercise, resumeAt, supersetOf } from '@/lib/workoutFlow';
import { cooldownOf, planWorkoutOf, warmupKindOf, warmupMark } from '@/lib/workoutPlan';
import { useExerciseLookup } from '@/store/useExerciseLookup';
import { useStore } from '@/store/useStore';
import { C, S, T } from '@/theme';

/** The page after the last set, when there is something to add for the week. */
const END = 'end';

/** The page on screen: the start page (null), an exercise by its id in the workout, or the end page. */
type Page = string | null;

function openingPage(): Page {
  const exercises = useStore.getState().active?.exercises ?? [];
  const at = resumeAt(exercises);
  return at === null ? null : exercises[at].id;
}

export default function WorkoutScreen() {
  const active = useStore((s) => s.active);
  const settings = useStore((s) => s.settings);
  const finishWorkout = useStore((s) => s.finishWorkout);
  const discardWorkout = useStore((s) => s.discardWorkout);
  const completeSet = useStore((s) => s.completeSet);
  const startRest = useStore((s) => s.startRest);
  const rest = useStore((s) => s.rest);
  const warmupChecked = useStore((s) => s.warmupChecked);
  const plans = useStore((s) => s.plans);
  const lookup = useExerciseLookup();
  const insets = useSafeAreaInsets();
  const now = useNow(1000, !!active);
  const scroll = useRef<ScrollView>(null);
  const [page, setPage] = useState<Page>(openingPage);
  // Full screen or bar, chosen for one rest; the next rest opens as the setting says.
  const [restView, setRestView] = useState<{ startedAt?: number; full: boolean } | null>(null);
  // After Finish, a workout with a cool-down shows it before the workout is saved.
  const [cooling, setCooling] = useState(false);
  // What the end page offers, as it was when the last set was logged.
  const [gaps, setGaps] = useState<WeekGaps | null>(null);
  // Every exercise is offered once: what was passed over stays passed over.
  const offered = useRef(new Set<string>());
  const keepAwake = settings.keepAwake && !!active;

  useEffect(() => {
    if (!keepAwake) return;
    activateKeepAwakeAsync('workout').catch(() => {});
    return () => {
      deactivateKeepAwake('workout').catch(() => {});
    };
  }, [keepAwake]);

  const index = active?.exercises.findIndex((e) => e.id === page) ?? -1;
  const we = index >= 0 ? active?.exercises[index] : undefined;
  const plan = useExercisePlan(active, we);

  if (!active) {
    return (
      <View style={[styles.empty, { paddingTop: insets.top + S.xl }]}>
        <Txt v="h1">No workout in progress</Txt>
        <Button title="Back" variant="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>
    );
  }

  const exercises = active.exercises;
  const gym = planWorkoutOf(plans, active);
  const warmupKind = warmupKindOf(gym);
  const cooldown = cooldownOf(gym);
  const sets = exercises.flatMap((e) => e.sets);
  const doneSets = sets.filter((s) => s.done).length;
  const elapsed = formatElapsed(now - active.startedAt);
  const setCount = `${doneSets} of ${plural(sets.length, 'set')}`;

  const goTo = (to: Page) => {
    setPage(to);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  const onFinish = async () => {
    const logged = active.exercises.some((e) => e.sets.some((s) => s.done && (s.reps ?? 0) > 0));
    if (!logged) {
      const discard = await confirm(
        'Nothing logged yet',
        'Log at least one set to save this workout.',
        'Discard workout',
        true,
        'Keep training',
      );
      if (discard) {
        discardWorkout();
        router.back();
      }
      return;
    }
    // Sets of an exercise that was stopped for pain are left open on purpose.
    const open = exercises.filter((e) => !isStopped(e)).flatMap((e) => e.sets).filter((s) => !s.done).length;
    if (open > 0) {
      const ok = await confirm(
        'Finish now?',
        `${plural(open, 'set')} ${open === 1 ? 'is' : 'are'} still open and won’t be saved.`,
        'Finish workout',
        false,
        'Keep training',
      );
      if (!ok) return;
    }
    if (cooldown) {
      setCooling(true);
      return;
    }
    save(undefined);
  };

  /**
   * Saves the workout with its marks: the warm-up is done when every step of it is ticked (left out
   * for a workout without a warm-up checklist), and the cool-down when the workout was finished
   * through it (left out for a workout without one).
   */
  const save = (cooldownDone: boolean | undefined) => {
    const warm = warmupMark(plans, active, warmupChecked);
    const id = finishWorkout({
      ...(warm === undefined ? {} : { warmupDone: warm }),
      ...(cooldownDone !== undefined ? { cooldownDone } : {}),
    });
    if (id) {
      successFeedback();
      router.replace(`/history/${id}?new=1`);
    }
  };

  const onDiscard = async () => {
    if (await confirm('Discard this workout?', doneSets > 0 ? `${plural(doneSets, 'logged set')} ${doneSets === 1 ? 'is' : 'are'} deleted.` : '', 'Discard workout', true, 'Keep training')) {
      discardWorkout();
      router.back();
    }
  };

  if (cooling && cooldown) {
    return <GymCooldown workout={active} cooldown={cooldown} onFinish={save} onBack={() => setCooling(false)} />;
  }

  const current = currentSet(we);
  const at = we && current ? we.sets.indexOf(current) : -1;
  const planned = plan && at >= 0 ? plan.planned[at] : undefined;
  const labels = we ? setLabels(we.sets) : [];
  const setName = !we || !current
    ? ''
    : current.type === 'warmup'
      ? `Warm-up ${we.sets.slice(0, at + 1).filter((s) => s.type === 'warmup').length} of ${we.sets.filter((s) => s.type === 'warmup').length}`
      : `Set ${labels[at]} of ${we.sets.filter((s) => s.type === 'normal').length}`;
  // A weighted lift needs its weight; 0 is fine for an empty machine.
  const needsWeight = !!plan && plan.ex.tracking === 'weight_reps' && plan.ex.equipment !== 'bodyweight' && planned?.weight == null;
  const missing = !planned ? null : needsWeight ? 'Enter the weight' : !planned.reps ? 'Enter the reps' : null;

  const onAdd = () => router.push('/exercises?pick=1');

  const onLog = async () => {
    if (!we || !plan || !current || !planned || missing) return;
    // A slip of the finger would become a record and next time's goal: 220 kg instead of 22.
    const lifted = [...(plan.last?.sets ?? []), ...we.sets.filter(isWorkingSet)].map((s) => s.weight ?? 0);
    const usual = lifted.length ? Math.max(...lifted) : null;
    if (isUnusualWeight(planned.weight, usual, plan.ex.increment, current.type === 'warmup')) {
      const text = `${formatKg(planned.weight!)} kg`;
      const sure = await ask(`${text}?`, `You usually lift about ${formatKg(usual!)} kg.`, [{ label: `Log ${text}`, value: true }, { label: 'Change it', value: false, kind: 'main' }], false);
      if (!sure) return;
    }
    if (settings.restTimer && settings.restSound) armSound();
    tapFeedback();
    const seconds = completeSet(we.id, current.id, planned);
    const after = useStore.getState().active?.exercises ?? [];
    const next = nextExercise(after, index);
    if (settings.restTimer && current.type === 'normal' && seconds > 0 && next !== null) {
      startRest(seconds, plan.ex.name, { exerciseId: we.exerciseId, workoutExerciseId: we.id, setId: current.id });
    }
    if (next === null) {
      const found = currentWeekGaps();
      if (found.additions.some((a) => !offered.current.has(a.ex.id))) {
        for (const a of found.additions) offered.current.add(a.ex.id);
        setGaps(found);
        goTo(END);
      }
    } else if (next !== index) goTo(after[next].id);
  };

  // Next in the list for a straight exercise; a superset goes on after its last partner.
  const group = index >= 0 ? supersetOf(exercises, index) : [];
  const following = index >= 0 ? exercises[index + 1] : undefined;
  const upcoming = index >= 0 ? nextExercise(exercises, index) : null;
  const firstOpen = exercises.find(hasSetsLeft);
  const stopped = !!we && isStopped(we);
  const atEnd = page === END && gaps !== null;
  const nameOf = (e: { exerciseId: string }) => lookup.get(e.exerciseId).name;

  const log = current && plan && planned
    ? {
        title: missing ?? `Log ${current.type === 'warmup' ? 'warm-up' : `set ${labels[at]}`} · ${formatSet(plan.ex, planned.weight, planned.reps)}`,
        disabled: !!missing,
      }
    : null;
  const finish = { title: 'Finish workout', onPress: onFinish };
  const main = !we
    ? firstOpen
      ? { title: `${atEnd ? 'Next' : doneSets > 0 ? 'Continue' : 'Start'}: ${nameOf(firstOpen)}`, onPress: () => goTo(firstOpen.id) }
      : sets.length > 0 ? finish : { title: 'Add exercise', onPress: onAdd }
    : log && !stopped
      ? { ...log, onPress: onLog }
      : upcoming !== null ? { title: `Next: ${nameOf(exercises[upcoming])}`, onPress: () => goTo(exercises[upcoming].id) } : finish;

  // The rest timer: what was just logged, and what comes after it.
  const resting = restClock(rest, now) !== null;
  const full = resting && (restView && restView.startedAt === rest?.startedAt ? restView.full : settings.restFullScreen);
  const restedOn = exercises.find((e) => e.id === rest?.workoutExerciseId);
  const restedAt = restedOn?.sets.findIndex((s) => s.id === rest?.setId) ?? -1;
  const restedSet = restedOn?.sets[restedAt];
  const logged = restedOn && restedSet
    ? {
        title: `Set ${setLabels(restedOn.sets)[restedAt]} logged`,
        text: `${formatSet(lookup.get(restedOn.exerciseId), restedSet.weight, restedSet.reps)}${
          restedSet.rir == null ? '' : ` · RIR ${restedSet.rir >= 3 ? '3+' : restedSet.rir}`
        }`,
        name: lookup.get(restedOn.exerciseId).name,
      }
    : null;
  const upNext: UpNext | null = we && plan && current && planned
    ? {
        title: setName,
        goal: missing ? plan.ex.name : formatSet(plan.ex, planned.weight, planned.reps),
        note: missing
          ? missing
          : we.id !== restedOn?.id
            ? plan.ex.name
            : current.type === 'normal'
              ? goalNote(planned, plan.last?.sets[Number(labels[at]) - 1])
              : '',
      }
    : null;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 2 }]}>
        <View style={[styles.headerSide, { flexDirection: 'row' }]}>
          <IconButton plain icon="chevron-down" size={24} label="Minimise workout" onPress={() => router.back()} />
          <IconButton plain icon="add" size={26} label="Add exercise" onPress={onAdd} />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${elapsed}, ${setCount}. Show all exercises.`}
          onPress={() => goTo(null)}
          style={styles.headerMiddle}>
          <Text style={styles.timer}>{elapsed}</Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            {setCount}
          </Text>
        </Pressable>
        <View style={[styles.headerSide, { alignItems: 'flex-end' }]}>
          <Button size="pill" variant="outline" title="Finish" onPress={onFinish} />
        </View>
      </View>
      <View style={styles.progress}>
        <ProgressBar value={sets.length ? doneSets / sets.length : 0} height={3} />
      </View>

      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: S.gutter, paddingHorizontal: S.gutter, paddingBottom: S.xl }}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={DISMISS_KEYBOARD}>
        {we && plan ? (
          <ExercisePage
            // A swapped exercise starts with its menus and notes closed, like any other.
            key={`${we.id}:${we.exerciseId}`}
            we={we}
            index={index}
            workout={active}
            plan={plan}
            groupNote={we.group && gym ? gym.groups[we.group] : null}
            next={following && current
              ? { name: nameOf(following) + (group.includes(index + 1) ? ' (superset)' : ''), onPress: () => goTo(following.id) }
              : null}
            log={log}
            onLog={() => pressOnce(onLog)}
            onStop={() => scroll.current?.scrollTo({ y: 0, animated: true })}
            onAdd={onAdd}
          />
        ) : atEnd ? (
          <EndPage workout={active} gaps={gaps} />
        ) : (
          <StartPage
            workout={active}
            warmupKind={warmupKind}
            shortOnTime={gym?.shortOnTime}
            onOpen={goTo}
            onAdd={onAdd}
            onDiscard={onDiscard}
          />
        )}
      </ScrollView>

      {resting && !full ? <RestBar onExpand={() => setRestView({ startedAt: rest?.startedAt, full: true })} /> : null}
      <SessionBar>
        <Button {...main} onPress={() => pressOnce(main.onPress)} />
      </SessionBar>

      {full ? (
        <RestFullScreen
          key={rest?.startedAt}
          header={elapsed}
          headerSub={setCount}
          logged={logged}
          upNext={upNext}
          onShrink={() => setRestView({ startedAt: rest?.startedAt, full: false })}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: S.sm,
    paddingRight: S.md,
    paddingBottom: 2,
    gap: S.sm,
    backgroundColor: C.bg,
  },
  // Equal sides keep the timer in the middle of the screen.
  headerSide: { flex: 1 },
  headerMiddle: { alignItems: 'center', justifyContent: 'center', gap: 1, minHeight: 44, paddingHorizontal: S.sm },
  timer: { ...T.button, color: C.text },
  headerSub: { fontSize: 12, lineHeight: 16, color: C.textFaint, fontVariant: ['tabular-nums'] },
  progress: { paddingHorizontal: S.gutter, paddingTop: S.sm },
  empty: { flex: 1, backgroundColor: C.bg, alignItems: 'center', gap: S.lg, padding: S.xl },
});
