import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { EditorHeading, EditorMissing, EditorPage, EditorWeekDay, SessionMark } from '@/components/plan/Editor';
import { Button, Card, ProgressBar, Row, SectionTitle, Txt } from '@/components/ui';
import { pruneUnscheduledSports } from '@/lib/planEdit';
import { editorSaveProblem, editorTotals, editorWeek, pruneEmptyWorkouts, resolveDraftChecklists } from '@/lib/planEditorView';
import { useExerciseLookup } from '@/store/useExerciseLookup';
import { useStore } from '@/store/useStore';
import { C, S, SIZE } from '@/theme';

export default function EditWeekScreen() {
  const draft = useStore((s) => s.planDraft);
  const lookup = useExerciseLookup();
  const [showProblem, setShowProblem] = useState(false);
  const [showTotals, setShowTotals] = useState(false);
  const week = useMemo(() => draft ? editorWeek(draft) : [], [draft]);
  if (!draft) return <EditorMissing />;

  const problem = editorSaveProblem(draft);
  const totals = showTotals ? editorTotals(draft, lookup.find, week) : undefined;
  const openDay = (day: number) => router.push({ pathname: '/plans/editor/day', params: { day } });
  const save = () => {
    const { planDraft, savePlanDraft, setPlanDraft } = useStore.getState();
    if (!planDraft || planDraft.id !== draft.id) return;
    if (editorSaveProblem(planDraft)) {
      setShowProblem(true);
      return;
    }
    const prepared = resolveDraftChecklists(pruneUnscheduledSports(pruneEmptyWorkouts(planDraft)), lookup.find);
    if (prepared !== planDraft) setPlanDraft(prepared);
    if (savePlanDraft()) router.replace({ pathname: '/plans/editor/saved', params: { id: draft.id } });
  };

  return (
    <EditorPage primary={{ title: 'Save plan', onPress: save }} problem={showProblem ? problem : undefined}>
      <EditorHeading label="Edit plan" title={draft.name || 'Untitled plan'}
        subtitle="Changes are kept in your draft until you save." />
      <Card variant="hero" style={{ paddingHorizontal: S.md }}>
        <Row gap={S.sm} style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <Txt v="h2">Weekly split</Txt>
          <Row gap={S.sm}>
            <SessionMark kind="gym" /><Txt v="small">Gym</Txt>
            <SessionMark kind="sport" /><Txt v="small">Sport</Txt>
          </Row>
        </Row>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
          {week.map(({ day, name, sessions }) => (
            <EditorWeekDay key={day} label={`Edit ${name}`} onPress={() => openDay(day)}>
              <Txt v="h2">{name[0]}</Txt>
              <Row gap={S.xs}>
                {sessions.length ? sessions.slice(0, 3).map(({ ref }, index) => <SessionMark key={index} kind={ref.kind} />)
                  : <SessionMark kind="rest" />}
              </Row>
            </EditorWeekDay>
          ))}
        </ScrollView>
      </Card>
      <SectionTitle title="Schedule" right={<Button title="Plan options" variant="ghost"
        onPress={() => router.push('/plans/editor/options')} />} />
      <Card variant="list">
        {week.map(({ day, name, short, sessions }) => {
          const minutes = sessions.reduce((sum, session) => sum + session.minutes, 0);
          return (
            <Pressable key={day} accessibilityRole="button" onPress={() => openDay(day)}
              accessibilityLabel={`Edit ${name}: ${sessions.map((session) => session.name).join(', ') || 'Rest'}`}
              style={({ pressed }) => ({
                minHeight: 60, paddingVertical: S.md, gap: S.sm, flexDirection: 'row', alignItems: 'center',
                borderBottomColor: C.hairline, borderBottomWidth: day < 6 ? 1 : 0, opacity: pressed ? 0.6 : 1,
              })}>
              <Txt v="label" style={{ width: 38 }}>{short}</Txt>
              <View style={{ flex: 1, gap: S.xs }}>
                {sessions.length ? sessions.map((session, index) => (
                  <Row key={index} gap={S.xs}>
                    <SessionMark kind={session.ref.kind} />
                    <Txt v="h2" style={{ flex: 1 }}>{session.name}{session.optional ? ' (optional)' : ''}</Txt>
                  </Row>
                )) : <Txt v="h2">Rest</Txt>}
              </View>
              {minutes ? <Txt v="small">{minutes} min</Txt> : null}
              <Ionicons name="chevron-forward" size={14} color={C.textFaint} />
            </Pressable>
          );
        })}
      </Card>
      <Card variant="list">
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showTotals }}
          onPress={() => setShowTotals((open) => !open)}
          style={{ minHeight: SIZE.touch, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Txt v="h2">Week totals</Txt>
          <Ionicons name={showTotals ? 'chevron-up' : 'chevron-down'} size={16} color={C.textMuted} />
        </Pressable>
        {totals ? (
          <View style={{ gap: S.md, paddingVertical: S.md }}>
            {totals.lines.map(({ label, value }) => (
              <Row key={label} style={{ justifyContent: 'space-between' }}>
                <Txt>{label}</Txt><Txt v="num">{value}</Txt>
              </Row>
            ))}
            {totals.muscles.length ? <Txt v="h2">Hard sets by muscle</Txt> : null}
            {totals.muscles.map(({ label, sets }) => (
              <Row key={label} gap={S.sm}>
                <Txt style={{ flex: 1 }}>{label}</Txt>
                <View style={{ flex: 1 }}><ProgressBar value={sets / totals.muscles[0].sets} /></View>
                <Txt v="num" style={{ minWidth: 34, textAlign: 'right' }}>{sets}</Txt>
              </Row>
            ))}
            {totals.hasOptional ? <Txt v="caption">Totals exclude optional sessions.</Txt> : null}
            {totals.warnings.map((warning, index) => <Txt key={index} v="small">{warning}</Txt>)}
          </View>
        ) : null}
      </Card>
    </EditorPage>
  );
}
