import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import Ionicons from '@/components/Icon';
import { IconButton, Txt } from '@/components/ui';
import { EXERCISES } from '@/data/exercises';
import { USUAL } from '@/data/searchWords';
import { oftenDone } from '@/lib/browseExercises';
import { isLoggableExercise } from '@/lib/exerciseCatalog';
import { lastPerformance, setsText } from '@/lib/progression';
import type { ExerciseDef, Workout } from '@/lib/types';
import { historyOf, useStore } from '@/store/useStore';
import { C, R, S } from '@/theme';

const SHOWN = 6;

/** An empty workout: the search, and what the owner does often. One tap adds it, with its sets and weight. */
export function QuickAdd({ workout }: { workout: Workout }) {
  const workouts = useStore((s) => s.workouts);
  const custom = useStore((s) => s.customExercises);
  const addExercises = useStore((s) => s.addExercises);
  const { startedAt, loggedLater } = workout;

  const { history, often, total } = useMemo(() => {
    const byId = new Map<string, ExerciseDef>([...EXERCISES, ...custom].filter(isLoggableExercise).map((e) => [e.id, e]));
    const history = historyOf({ startedAt, loggedLater }, workouts);
    return { history, often: oftenDone(history, byId, startedAt), total: byId.size, byId };
  }, [custom, loggedLater, startedAt, workouts]);
  const inWorkout = new Set(workout.exercises.map((e) => e.exerciseId));
  const known = often.filter((ex) => !inWorkout.has(ex.id)).slice(0, SHOWN);
  const usual = often.length > 0 ? [] : USUAL.flatMap((id) => EXERCISES.find((e) => e.id === id && !inWorkout.has(id)) ?? []).slice(0, SHOWN);
  const list = known.length > 0 ? known : usual;

  return (
    <View>
      {workout.exercises.length === 0 ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/exercises?pick=1')} style={({ pressed }) => [styles.search, pressed && { opacity: 0.7 }]}>
          <Ionicons name="search-outline" size={20} color={C.textMuted} />
          <Txt v="h2" color={C.textMuted} style={{ fontWeight: '400' }}>
            Search {total} exercises
          </Txt>
        </Pressable>
      ) : null}
      {list.length > 0 ? (
        <Txt v="label" accessibilityRole="header" style={styles.title}>
          {often.length > 0 ? 'You do these often' : 'Good to start with'}
        </Txt>
      ) : null}
      {list.map((ex, i) => {
        const last = lastPerformance(ex.id, history);
        return (
          <View key={ex.id} style={[styles.row, i < list.length - 1 && styles.divider]}>
            <View style={{ flex: 1 }}>
              <Txt v="h2">{ex.name}</Txt>
              {last ? <Txt v="small" numberOfLines={1}>{setsText(ex, last.sets)}</Txt> : null}
            </View>
            <IconButton icon="add" label={`Add ${ex.name}`} onPress={() => addExercises([ex.id])} />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  search: { minHeight: 52, borderRadius: R.control, backgroundColor: C.control, paddingHorizontal: S.lg, flexDirection: 'row', alignItems: 'center', gap: S.md },
  title: { paddingTop: 22, paddingBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 62 },
  divider: { borderBottomWidth: 1, borderBottomColor: C.control },
});
