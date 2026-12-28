import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';

import Ionicons from '@/components/Icon';
import { useBackToPlans, useOpenDraft } from '@/components/plan/Editor';
import { usePlanActivation } from '@/components/plan/PlanActivation';
import { PlanTags } from '@/components/plan/PlanTags';
import {
  BOTTOM_BAR_SPACE,
  BottomBar,
  Button,
  Card,
  Divider,
  fieldStyle,
  Row,
  Screen,
  SectionTitle,
  Sheet,
  Stepper,
  Txt,
  type SheetAction,
} from '@/components/ui';
import { useExerciseLookup } from '@/store/useExerciseLookup';
import { DAY_SHORT } from '@/data/schedule';
import { addDaysISO, isISODate, mondayOfISO, parseISODate, todayISO } from '@/lib/dates';
import { formatDateLong, plural } from '@/lib/format';
import { daySessions, planPosition } from '@/lib/plans';
import { lighterWeekTile, planDescription, planFacts, positionText } from '@/lib/planView';
import { confirm } from '@/lib/platform';
import { repsText } from '@/lib/program';
import { useStore } from '@/store/useStore';
import { C, S } from '@/theme';

export default function PlanPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const backToPlans = useBackToPlans();
  const plans = useStore((s) => s.plans);
  const lookup = useExerciseLookup();
  const activePlanId = useStore((s) => s.activePlanId);
  const draftId = useStore((s) => s.planDraft?.id);
  const deletePlan = useStore((s) => s.deletePlan);
  const resetExamplePlan = useStore((s) => s.resetExamplePlan);
  const [ask, setAsk] = useState<'delete' | 'reset' | null>(null);
  const plan = plans.find((p) => p.id === id);
  const { useThisPlan, activation } = usePlanActivation(plan);
  const { openDraft, confirmation } = useOpenDraft();
  if (!plan) return null;

  const inUse = plan.id === activePlanId;
  const facts = planFacts(plan);
  const lighter = lighterWeekTile(plan);
  const others = plans.filter((p) => p.id !== plan.id);
  const draftLossWarning = draftId === plan.id ? ' Your unsaved changes to this plan will be discarded.' : '';

  const del = async () => {
    if (others.length === 0) return;
    if (inUse) {
      setAsk('delete');
      return;
    }
    const ok = await confirm(
      `Delete “${plan.name}”?`,
      'Your workout history stays.' + draftLossWarning,
      'Delete plan',
      true,
      'Keep it',
    );
    if (ok && deletePlan(plan.id)) router.replace('/plans');
  };

  const deleteActions: SheetAction[] = others.map((p) => ({
    label: p.name,
    hint: 'Delete this plan and use that one instead',
    onPress: () => {
      if (deletePlan(plan.id, p.id)) router.replace('/plans');
    },
  }));

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack.Screen options={{ title: 'Plan' }} />
      <Screen edgesTop={false} bottomPad={inUse ? S.xl : BOTTOM_BAR_SPACE}>
        <View style={{ gap: 6 }}>
          <Row gap={10} style={{ flexWrap: 'wrap' }}>
            <Txt v="title" accessibilityRole="header">
              {plan.name}
            </Txt>
            <PlanTags plan={plan} inUse={inUse} />
          </Row>
          <Txt color={C.textMuted}>{planDescription(plan)}</Txt>
        </View>

        <Row gap={S.sm} align="stretch">
          <FactTile label="Gym sessions" value={String(facts.gymPerWeek)} caption="a week" />
          <FactTile label="Weights" value={facts.progressionTitle} caption={facts.progressionText} />
          <FactTile label="Lighter week" value={lighter.value} caption={lighter.caption} />
        </Row>

        {inUse && facts.hasRhythm ? <PositionCard planId={plan.id} /> : null}

        <SectionTitle title="The week" />
        <Card variant="list" style={{ paddingHorizontal: S.lg }}>
          {DAY_SHORT.map((name, d) => {
            const sessions = daySessions(plan, d);
            return (
              <View
                key={name}
                style={{
                  minHeight: 44,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: S.md,
                  paddingVertical: sessions.length > 1 ? 6 : 0,
                  borderBottomWidth: d < 6 ? 1 : 0,
                  borderBottomColor: C.hairline,
                }}>
                <Txt v="tiny" style={{ width: 36, fontWeight: '600', letterSpacing: 0.66 }}>
                  {name}
                </Txt>
                <View style={{ flex: 1, gap: 2 }}>
                  {sessions.length === 0 ? (
                    <Txt color={C.textFaint} style={{ paddingLeft: 14 }}>
                      Rest
                    </Txt>
                  ) : (
                    sessions.map((s, index) => {
                      const sessionName = s.kind === 'gym' ? s.workout.name : s.session.name;
                      const minutes = s.kind === 'gym' ? s.workout.minutes : s.session.minutes;
                      return (
                        <View
                          key={`${s.kind}-${index}`}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: 32 }}>
                          <View
                            style={
                              s.kind === 'gym'
                                ? { width: 6, height: 6, borderRadius: 3, backgroundColor: C.text }
                                : { width: 6, height: 6, borderRadius: 3, borderWidth: 1.5, borderColor: C.textMuted }
                            }
                          />
                          <Txt style={{ flex: 1, fontWeight: '600' }} numberOfLines={1}>
                            {sessionName}
                            {s.optional ? ' (optional)' : ''}
                          </Txt>
                          {minutes ? <Txt v="small">{minutes} min</Txt> : null}
                        </View>
                      );
                    })
                  )}
                </View>
              </View>
            );
          })}
        </Card>

        {plan.workouts.length > 0 ? <SectionTitle title="Workouts" /> : null}
        {plan.workouts.map((w) => {
          const items = w.items.filter((i) => lookup.available(i.exerciseId));
          return (
            <Card
              key={w.id}
              onPress={() => router.push(`/plans/${plan.id}/${w.id}`)}
              accessibilityLabel={`${w.name}: see the workout`}
              style={{ gap: 10 }}>
              <Row gap={S.md} align="baseline" style={{ justifyContent: 'space-between' }}>
                <Txt v="h2" style={{ flexShrink: 1 }}>
                  {w.name}
                </Txt>
                <Row gap={S.xs}>
                  <Txt v="small">
                    {plural(items.length, 'exercise')} · about {w.minutes} min
                  </Txt>
                  <Ionicons name="chevron-forward" size={16} color={C.textFaint} />
                </Row>
              </Row>
              <View>
                {items.map((item) => (
                  <View
                    key={item.key}
                    style={{ minHeight: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S.md }}>
                    <Txt style={{ flexShrink: 1 }}>{lookup.get(item.exerciseId).name}</Txt>
                    <Txt color={C.textMuted}>
                      {item.sets} × {repsText(item, item.perSide)}
                    </Txt>
                  </View>
                ))}
              </View>
            </Card>
          );
        })}

        <Button variant="secondary" title="Edit plan" onPress={() => openDraft(plan.id)} />
        <Button variant="secondary" title="Make a copy" onPress={() => openDraft(plan.id, true)} />
        {plan.example ? <Button variant="outline" title="Reset to original" onPress={() => setAsk('reset')} /> : null}
        {draftId !== undefined ? <Txt v="caption">Starting another edit replaces the current draft.</Txt> : null}
        {others.length > 0 ? (
          <Button variant="danger" title="Delete plan" style={{ alignSelf: 'center' }} onPress={del} />
        ) : (
          <Txt v="caption" style={{ textAlign: 'center' }}>
            This is your only plan, so it can’t be deleted. Restore an example from the plan list to have another.
          </Txt>
        )}
      </Screen>

      {inUse ? null : (
        <BottomBar>
          <Button title="Use this plan" onPress={useThisPlan} />
        </BottomBar>
      )}

      {activation}
      {confirmation}
      <Sheet
        visible={ask === 'reset'}
        title="Reset to original?"
        subtitle={'The saved example will use its original week and workout settings.' + draftLossWarning}
        actions={[{ label: 'Reset example', destructive: true, onPress: () => {
          if (resetExamplePlan(plan.id)) backToPlans();
        } }]}
        onClose={() => setAsk(null)}
      />
      <Sheet
        visible={ask === 'delete'}
        title={`Delete “${plan.name}”?`}
        subtitle={'Your workout history stays. Pick the plan to use instead.' + draftLossWarning}
        actions={deleteActions}
        onClose={() => setAsk(null)}
      />
    </View>
  );
}

function FactTile({ label, value, caption }: { label: string; value: string; caption: string }) {
  return (
    <Card style={{ flex: 1, padding: S.md, gap: 4, borderRadius: 14 }}>
      <Txt v="caption" style={{ fontWeight: '500' }}>
        {label}
      </Txt>
      <Txt v="bar">{value}</Txt>
      <Txt v="tiny">{caption}</Txt>
    </Card>
  );
}

/** Where the plan in use stands, and moving its start date by a week. */
function PositionCard({ planId }: { planId: string }) {
  const plan = useStore((s) => s.plans.find((p) => p.id === planId))!;
  const state = useStore((s) => s.planState[planId]);
  const setPlanStart = useStore((s) => s.setPlanStart);
  const [dateText, setDateText] = useState(state?.start ?? '');
  if (!state) return null;
  const today = todayISO();
  const pos = planPosition(plan, state, today);
  const text = positionText(plan, pos);
  const setStart = (iso: string) => {
    const monday = mondayOfISO(iso);
    setPlanStart(planId, monday);
    setDateText(monday);
  };
  return (
    <Card>
      <View style={{ gap: 2 }}>
        <Txt v="h2">
          {pos.started
            ? `${text.week}${text.phase ? ` · ${text.phase}` : ''}${pos.cycle > 1 ? ` · cycle ${pos.cycle}` : ''}`
            : `Starts in ${plural(pos.daysUntilStart, 'day')}`}
        </Txt>
        {pos.started && text.rule ? <Txt v="small">{text.rule}</Txt> : null}
        <Txt v="small">Week 1 started on {formatDateLong(parseISODate(state.start).getTime())}.</Txt>
      </View>
      {/* One week back in the plan means week 1 began a week later, and the other way round. */}
      <Stepper
        value={pos.started ? `Week ${pos.week}` : 'Not started'}
        decrementLabel="One week back in the plan"
        incrementLabel="One week forward in the plan"
        onDecrement={() => setStart(addDaysISO(state.start, 7))}
        onIncrement={() => setStart(addDaysISO(state.start, -7))}
      />
      <Button variant="secondary" title="Start week 1 this Monday" onPress={() => setStart(today)} />
      <Divider />
      <Txt v="caption">Or type the date week 1 began (YYYY-MM-DD). It snaps to that week’s Monday.</Txt>
      <Row gap={S.sm}>
        <TextInput
          value={dateText}
          onChangeText={setDateText}
          // Browsers give a text field a width of its own, which would push the button out of the card.
          style={[fieldStyle, { flex: 1, minWidth: 0 }]}
          placeholder="2026-10-05"
          placeholderTextColor={C.textFaint}
          accessibilityLabel="Date week 1 began"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Button variant="secondary" title="Set" disabled={!isISODate(dateText)} onPress={() => setStart(dateText)} />
      </Row>
    </Card>
  );
}
