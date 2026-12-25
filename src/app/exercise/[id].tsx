import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { View, type ScrollViewProps } from 'react-native';

import { MovementLoop } from '@/components/MovementLoop';
import { LiftProgress } from '@/components/progress/LiftProgress';
import { PeriodButton } from '@/components/progress/PeriodButton';
import { Bullet, Button, Card, Chip, ListRow, Row, Screen, Segmented, Tag, Txt } from '@/components/ui';
import { useSuggestContext } from '@/components/workout/useSuggestions';
import { exerciseLabel, findExercise, getExercise } from '@/lib/exerciseCatalog';
import { getMovementPair } from '@/lib/exerciseMedia';
import { formatKg } from '@/lib/format';
import { exerciseUsage } from '@/lib/planView';
import { confirm } from '@/lib/platform';
import { repsText } from '@/lib/program';
import { swapsFor } from '@/lib/suggest';
import type { ExerciseDef } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { C, S } from '@/theme';

type Tab = 'how' | 'progress';

/** How many swaps the page lists. */
const MAX_SWAPS = 4;

function exerciseCategory(exercise: ExerciseDef, custom: boolean, inPlan: boolean): string {
  if (custom) return exercise.archived ? 'Removed from Library' : 'Your exercise';
  if (exercise.kind === 'care') return 'Shoulder care';
  if (exercise.kind === 'drill') return 'Warm-up drill';
  if (exercise.kind === 'stretch') return 'Stretch';
  if (exercise.swapOption) return 'Swap option';
  return inPlan ? 'In your plan' : 'Exercise';
}

export default function ExerciseScreen() {
  const { id, tab: tabParam } = useLocalSearchParams<{ id: string; tab?: string }>();
  const customExercises = useStore((s) => s.customExercises);
  const removeCustomExercise = useStore((s) => s.removeCustomExercise);
  const custom = customExercises.find((exercise) => exercise.id === id);
  const ex = useMemo(() => getExercise(id, customExercises), [id, customExercises]);
  const missing = !findExercise(id, customExercises);
  const plan = useStore((s) => s.plans.find((p) => p.id === s.activePlanId));
  const [tab, setTab] = useState<Tab>(tabParam === 'progress' ? 'progress' : 'how');
  const pair = getMovementPair(id);
  const photoBounds = useRef({ top: 0, bottom: 0 });
  const viewport = useRef({ top: 0, height: 0 });
  const [photoVisible, setPhotoVisible] = useState(false);
  const updatePhotoVisibility = () => {
    const { top, bottom } = photoBounds.current;
    setPhotoVisible(bottom > viewport.current.top && top < viewport.current.top + viewport.current.height);
  };
  const onViewportLayout: ScrollViewProps['onLayout'] = ({ nativeEvent }) => {
    viewport.current.height = nativeEvent.layout.height;
    updatePhotoVisibility();
  };
  const onScroll: ScrollViewProps['onScroll'] = ({ nativeEvent }) => {
    viewport.current = { top: nativeEvent.contentOffset.y, height: nativeEvent.layoutMeasurement.height };
    updatePhotoVisibility();
  };

  const usedIn = exerciseUsage(plan, ex.id);
  const weight = ex.tracking === 'weight_reps';
  // A drill or a stretch is read, never lifted or logged: how-to only, no lift tag, tabs or tempo line.
  const readOnly = ex.kind === 'drill' || ex.kind === 'stretch';
  // Your own exercises have little to read, and a removed one nothing: everything on one page.
  const onePage = !!custom || missing;
  const showHowTo = readOnly || onePage || tab === 'how';
  const showProgress = !readOnly && (onePage || tab === 'progress');
  const context = useSuggestContext(null);
  const swaps = readOnly || missing || ex.archived ? [] : swapsFor(ex, context).slice(0, MAX_SWAPS);
  const remove = async () => {
    const ok = await confirm(
      `Remove ${ex.name}?`,
      'This removes the exercise from the Library and future plan workouts. Your current workout, history and records are kept.',
      'Remove',
      true,
    );
    if (ok && removeCustomExercise(id)) {
      if (router.canGoBack()) router.back();
      else router.replace('/library');
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: '', headerRight: showProgress ? HeaderPeriod : undefined }} />
      <Screen edgesTop={false} onViewportLayout={pair ? onViewportLayout : undefined} onScroll={pair ? onScroll : undefined}>
        <View style={{ gap: 2 }}>
          <Txt v="label">{exerciseCategory(ex, !!custom, usedIn.length > 0)}</Txt>
          <Txt v="title" accessibilityRole="header">{ex.name}</Txt>
        </View>

        {readOnly || onePage ? null : (
          <Segmented<Tab>
            value={tab}
            onChange={setTab}
            options={[
              { value: 'how', label: 'How to' },
              { value: 'progress', label: 'Progress' },
            ]}
          />
        )}

        {showHowTo && !missing ? (
          <View style={{ gap: S.sm }}>
            <Txt color={C.textMuted}>{custom ? exerciseLabel(ex.primary) : ex.muscles}</Txt>
            {custom && ex.secondary?.length ? (
              <Txt v="small">Also works {ex.secondary.map(exerciseLabel).join(', ').toLowerCase()}</Txt>
            ) : null}
            <Row gap={6} style={{ flexWrap: 'wrap' }}>
              <Tag label={exerciseLabel(ex.equipment)} />
              {custom ? <Tag label={weight ? `Weight and reps · ${formatKg(ex.increment)} kg steps` : 'Reps only'} /> : null}
              {!custom && !readOnly ? <Tag label={ex.isolation ? 'Isolation' : 'Big lift'} /> : null}
              {ex.dose ? <Tag label={ex.dose} /> : null}
            </Row>
          </View>
        ) : null}

        {showHowTo && usedIn.length > 0 ? (
          <Row gap={S.sm} style={{ flexWrap: 'wrap' }}>
            {usedIn.map(({ workout, item }) => (
              <Chip
                key={workout.id + item.key}
                label={`${workout.name} · ${item.sets} × ${repsText(item, item.perSide)}`}
                accessibilityLabel={`Open ${workout.name}`}
                style={{ flexShrink: 1 }}
                onPress={() => router.push(`/plans/${plan?.id}/${workout.id}`)}
              />
            ))}
          </Row>
        ) : null}

        {showHowTo ? (
          <>
            {pair ? (
              <View onLayout={({ nativeEvent: { layout } }) => {
                photoBounds.current = { top: layout.y, bottom: layout.y + layout.height };
                updatePhotoVisibility();
              }}>
                <MovementLoop key={id} name={ex.name} pair={pair} visible={photoVisible} />
              </View>
            ) : null}
            {ex.warning ? (
              <Card>
                <Row gap={S.md} align="flex-start">
                  <Ionicons name="alert-circle-outline" size={22} color={C.text} style={{ marginTop: 1 }} />
                  <Txt style={{ flex: 1, fontWeight: '600' }}>{ex.warning}</Txt>
                </Row>
              </Card>
            ) : null}
            {ex.sections.map((sec) => (
              <Card key={sec.label}>
                <Txt v="label">{sec.label}</Txt>
                <View style={{ gap: S.sm }}>
                  {sec.items.map((it, i) => (
                    <Bullet key={i}>
                      <Txt>{it}</Txt>
                    </Bullet>
                  ))}
                </View>
              </Card>
            ))}
            {swaps.length ? (
              <Card style={{ gap: S.xs, paddingBottom: 6 }}>
                <Txt v="label">Swaps</Txt>
                <View>
                  {swaps.map((s, i) => (
                    <ListRow
                      key={s.ex.id}
                      title={s.ex.name}
                      subtitle={s.reason}
                      subtitleLines={2}
                      caption={s.note}
                      chevron
                      divider={i < swaps.length - 1}
                      onPress={() => router.push(`/exercise/${s.ex.id}`)}
                    />
                  ))}
                </View>
              </Card>
            ) : null}
            {readOnly || onePage ? null : (
              <Button
                variant="ghost"
                title="Technique guide"
                iconRight="chevron-forward"
                onPress={() => router.push('/guide/technique')}
              />
            )}
          </>
        ) : null}

        {showProgress ? <LiftProgress key={id} def={ex} missing={missing} /> : null}
        {custom && !custom.archived ? <Button title="Remove exercise" variant="danger" onPress={remove} /> : null}
      </Screen>
    </>
  );
}

/** The period of the Progress tab, in the title bar. */
function HeaderPeriod() {
  return (
    <View style={{ paddingRight: S.md }}>
      <PeriodButton />
    </View>
  );
}
