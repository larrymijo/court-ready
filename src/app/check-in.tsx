import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { QuickAdd } from '@/components/checkin/QuickAdd';
import { RestedPicker } from '@/components/checkin/RestedPicker';
import { NumInput } from '@/components/NumInput';
import { FieldError } from '@/components/sport/SportLogFields';
import { NumberStepper } from '@/components/sport/NumberStepper';
import { BOTTOM_BAR_SPACE, BottomBar, Button, Card, Chip, Divider, IconButton, ProgressBar, Screen, Stepper, Txt } from '@/components/ui';
import { DAY_LONG } from '@/data/schedule';
import { addDaysISO, daysBetween, isISODate, parseISODate, todayISO, weekdayIndex } from '@/lib/dates';
import { averageOf, DAY_FIELDS, dayPatchError, formatCount, formatSleep, formatWeight, lastWith, mealText, withDay, type DayField, type DayPatch } from '@/lib/dayLog';
import { formatShortDate } from '@/lib/format';
import { confirm, successFeedback, tapFeedback } from '@/lib/platform';
import { dayTargets } from '@/lib/planView';
import type { DayLog, MealPreset } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { C, S, SIZE, T } from '@/theme';

/** Where the steppers start before anything was ever logged. */
const FIRST = { weight: 75, waist: 90, sleepMin: 7 * 60 + 30 };
const SLEEP_STEP = 10;
const WAIST_EVERY_DAYS = 14;

/** What a tap on a food button replaced, so it can be taken back. */
interface FoodUndo {
  date: string;
  label: string;
  before: Pick<DayPatch, 'kcal' | 'proteinG'>;
}

function dayTitle(date: string): string {
  const d = parseISODate(date);
  return `${DAY_LONG[weekdayIndex(d)]} ${formatShortDate(d.getTime())}`;
}

/** The daily check-in: weight, sleep, calories, protein and steps of one day. Nothing is saved until Save. */
export default function CheckInScreen() {
  const { date: param } = useLocalSearchParams<{ date?: string | string[] }>();
  const wanted = Array.isArray(param) ? param[0] : param;
  const dayLogs = useStore((s) => s.dayLogs);
  const workouts = useStore((s) => s.workouts);
  const plans = useStore((s) => s.plans);
  const activePlanId = useStore((s) => s.activePlanId);
  const meals = useStore((s) => s.settings.mealPresets);
  const logDay = useStore((s) => s.logDay);
  const deleteDay = useStore((s) => s.deleteDay);
  const insets = useSafeAreaInsets();

  // The day the sheet was opened stays "today", also when midnight passes while it is open.
  const [today] = useState(() => todayISO());
  const [date, setDate] = useState(() => (wanted && isISODate(wanted) && wanted <= today ? wanted : today));
  // Changes by date: another day can be looked at and changed before saving them all.
  const [edits, setEdits] = useState<Record<string, DayPatch>>({});
  const [undo, setUndo] = useState<FoodUndo[]>([]);
  const [waistOpen, setWaistOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const patch = edits[date] ?? {};
  const logs = withDay(dayLogs, date, patch);
  const day: DayLog = logs.find((d) => d.date === date) ?? { date };
  const saved = dayLogs.find((d) => d.date === date);
  const before = addDaysISO(date, -1);

  const plan = plans.find((p) => p.id === activePlanId);
  const targets = dayTargets(plan, workouts, date);

  const change = (next: DayPatch) => {
    setEdits((all) => ({ ...all, [date]: { ...all[date], ...next } }));
    setProblem(null);
  };
  const changed = (d: string, p: DayPatch) => {
    const was = dayLogs.find((x) => x.date === d);
    return DAY_FIELDS.some((f) => p[f] !== undefined && (p[f] ?? undefined) !== was?.[f]);
  };
  const dirty = Object.entries(edits).some(([d, p]) => changed(d, p));

  const eat = (label: string, next: Pick<DayPatch, 'kcal' | 'proteinG'>) => {
    tapFeedback();
    setUndo((all) => [...all, { date, label, before: { kcal: day.kcal ?? null, proteinG: day.proteinG ?? null } }]);
    change(next);
  };
  const eatMeal = (meal: MealPreset) =>
    eat(meal.name, {
      ...(meal.kcal !== undefined ? { kcal: (day.kcal ?? 0) + meal.kcal } : {}),
      ...(meal.proteinG !== undefined ? { proteinG: (day.proteinG ?? 0) + meal.proteinG } : {}),
    });
  const eaten = undo.filter((u) => u.date === date);
  const lastEaten = eaten[eaten.length - 1];
  const takeBack = () => {
    if (!lastEaten) return;
    setUndo((all) => all.filter((u) => u !== lastEaten));
    change(lastEaten.before);
  };

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const onClose = async () => {
    if (dirty && !(await confirm('Close without saving?', 'What you changed here is lost.', 'Discard changes', true, 'Keep editing'))) return;
    leave();
  };
  const onSave = () => {
    for (const [d, p] of Object.entries(edits)) {
      const error = changed(d, p) ? dayPatchError(p) : null;
      if (!error) continue;
      setDate(d);
      setProblem(error);
      return;
    }
    for (const [d, p] of Object.entries(edits)) if (changed(d, p)) logDay(d, p);
    successFeedback();
    leave();
  };
  const onDelete = async () => {
    if (!(await confirm('Delete this day?', `Everything logged for ${dayTitle(date)} is deleted.`, 'Delete day', true, 'Keep it'))) return;
    deleteDay(date);
    const others = Object.entries(edits).filter(([d]) => d !== date);
    // Nothing else to save: back to where the day was opened.
    if (!others.some(([d, p]) => changed(d, p))) return leave();
    setEdits(Object.fromEntries(others));
    setUndo((all) => all.filter((u) => u.date !== date));
  };

  /** The value a stepper starts from: the last one before this day, else the first one ever. */
  const start = (field: DayField & keyof typeof FIRST): number =>
    lastWith(dayLogs, field, before)?.[field] ?? dayLogs.find((d) => d[field] !== undefined)?.[field] ?? FIRST[field];
  const average = averageOf(logs, 'weight', date);
  const sleep = day.sleepMin ?? start('sleepMin');
  const lastWaist = lastWith(dayLogs, 'waist', before);
  const waistDue = lastWaist !== undefined && daysBetween(lastWaist.date, date) >= WAIST_EVERY_DAYS;
  const showWaist = waistOpen || waistDue || day.waist !== undefined;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <IconButton plain icon="close" size={24} label="Close without saving" onPress={onClose} />
        <View style={styles.headerMiddle}>
          <IconButton plain icon="chevron-back" size={18} color={C.textMuted} label="The day before" onPress={() => setDate(before)} />
          <View style={{ alignItems: 'center', gap: 1 }}>
            <Text style={styles.title} accessibilityRole="header">Daily check-in</Text>
            {/* Says why a target is lower on this day. */}
            <Text style={styles.subtitle}>
              {dayTitle(date)}
              {targets.restDay ? ' · rest day' : targets.sportDay ? ' · sport day' : ''}
            </Text>
          </View>
          {date < today ? (
            <IconButton plain icon="chevron-forward" size={18} color={C.textMuted} label="The day after" onPress={() => setDate(addDaysISO(date, 1))} />
          ) : (
            <View style={styles.side} />
          )}
        </View>
        <View style={styles.side} />
      </View>

      <Screen edgesTop={false} bottomPad={BOTTOM_BAR_SPACE + (problem ? 40 : 0)} contentStyle={styles.content}>
        {/* A new day starts with its fields closed and empty of half-typed text. */}
        <View key={date} style={styles.cards}>
          <Card>
            <View style={styles.line}>
              <View style={styles.lineText}>
                <Txt v="h2">Weight</Txt>
                <Txt v="caption">{average ? `7-day avg ${formatWeight(average.value)} kg` : 'Morning, before eating'}</Txt>
              </View>
              <NumberStepper
                value={day.weight}
                onChange={(v) => change({ weight: v ?? null })}
                suggestion={start('weight')}
                step={0.1}
                min={30}
                decimal
                decrementLabel="Lower weight"
                incrementLabel="Raise weight"
                accessibilityLabel="Weight in kg"
              />
            </View>
          </Card>

          <Card>
            <View style={styles.line}>
              <View style={styles.lineText}>
                <Txt v="h2">Sleep</Txt>
                <Txt v="caption">{date === today ? 'Last night' : 'The night before'}</Txt>
              </View>
              <Stepper
                repeat
                suggested={day.sleepMin === undefined}
                value={formatSleep(sleep)}
                onDecrement={() => change({ sleepMin: Math.max(0, sleep - SLEEP_STEP) })}
                onIncrement={() => change({ sleepMin: Math.min(24 * 60, sleep + SLEEP_STEP) })}
                decrementLabel="Less sleep"
                incrementLabel="More sleep"
                style={styles.stepper}
              />
            </View>
            <RestedPicker value={day.rested} onChange={(rested) => change({ rested })} />
          </Card>

          <Card style={{ gap: 14 }}>
            <QuickAdd
              title="Calories"
              unit="kcal"
              value={day.kcal}
              target={targets.kcal}
              amounts={[100, 250, 500]}
              // For the whole card, in a fixed place: a button that comes and goes must not move the others.
              action={lastEaten ? (
                <Button variant="ghost" icon="arrow-undo" title="Undo" accessibilityLabel={`Undo ${lastEaten.label}`} onPress={takeBack} style={styles.undo} />
              ) : null}
              onAdd={(n) => eat(`+${n} kcal`, { kcal: (day.kcal ?? 0) + n })}
              onSet={(kcal) => eat('calories', { kcal })}
            />
            <Divider />
            <QuickAdd
              title="Protein"
              unit="g"
              value={day.proteinG}
              target={targets.proteinG}
              amounts={[10, 25, 40]}
              amountUnit=" g"
              onAdd={(n) => eat(`+${n} g`, { proteinG: (day.proteinG ?? 0) + n })}
              onSet={(proteinG) => eat('protein', { proteinG })}
            />
            <Divider />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.meals} contentContainerStyle={styles.mealChips}>
              {meals.map((m) => (
                <Chip key={m.id} label={m.name} accessibilityLabel={`Add ${m.name}: ${mealText(m)}`} onPress={() => eatMeal(m)} />
              ))}
              <Chip
                icon={meals.length ? 'create-outline' : 'add'}
                label={meals.length ? 'Meals' : 'Add a meal'}
                accessibilityLabel={meals.length ? 'Change your meals' : 'Add a meal you eat often'}
                onPress={() => router.push('/meals')}
              />
              {plan?.articles?.includes('food') ? <Chip icon="book-outline" label="Food plan" onPress={() => router.push('/guide/food')} /> : null}
            </ScrollView>
          </Card>

          <Card style={{ gap: S.sm }}>
            <View style={styles.line}>
              <Txt v="h2" style={{ flex: 1 }}>Steps</Txt>
              <NumInput
                decimal={false}
                value={day.steps ?? null}
                onChange={(steps) => change({ steps })}
                placeholder="–"
                accessibilityLabel="Steps"
                style={styles.steps}
              />
              {targets.steps ? <Txt v="small">of {formatCount(targets.steps)}</Txt> : null}
            </View>
            {targets.steps ? <ProgressBar value={(day.steps ?? 0) / targets.steps} /> : null}
            <Txt v="caption">
              {targets.sportDay ? `Sport day: ${formatCount(targets.steps ?? 0)} is enough. ` : ''}Typed in for now. Apple Health sync is a later step.
            </Txt>
          </Card>

          {showWaist ? (
            <Card>
              <View style={styles.line}>
                <View style={styles.lineText}>
                  <Txt v="h2">Waist</Txt>
                  <Txt v="caption">Every 2 weeks, at belly-button height</Txt>
                </View>
                <NumberStepper
                  value={day.waist}
                  onChange={(v) => change({ waist: v ?? null })}
                  suggestion={start('waist')}
                  step={0.5}
                  min={40}
                  decimal
                  decrementLabel="Smaller waist"
                  incrementLabel="Larger waist"
                  accessibilityLabel="Waist in cm"
                />
              </View>
            </Card>
          ) : (
            <Button variant="ghost" icon="add" title="Log waist" onPress={() => setWaistOpen(true)} />
          )}

          {saved ? <Button variant="danger" title="Delete this day" onPress={onDelete} /> : null}
        </View>
      </Screen>

      <BottomBar>
        {problem ? <FieldError>{problem}</FieldError> : null}
        <Button title="Save check-in" onPress={onSave} disabled={!dirty} />
      </BottomBar>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: S.sm, minHeight: 48 },
  headerMiddle: { flexDirection: 'row', alignItems: 'center' },
  side: { width: SIZE.touch, height: SIZE.touch },
  title: { ...T.button, color: C.text },
  subtitle: { fontSize: 12, lineHeight: 16, color: C.textFaint, fontVariant: ['tabular-nums'] },
  content: { paddingTop: 14 },
  cards: { gap: 10 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S.md },
  lineText: { flex: 1, minWidth: 0, gap: 2 },
  stepper: { width: 176, flexShrink: 0 },
  // A 44 px target in a 22 px title row.
  undo: { marginVertical: -11, paddingHorizontal: 10 },
  // One line however many meals there are, scrolling to the edges of the card.
  meals: { flexGrow: 0, marginHorizontal: -S.lg },
  mealChips: { gap: S.sm, paddingHorizontal: S.lg },
  steps: { width: 92 },
});
