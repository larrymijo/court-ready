import { router, useLocalSearchParams } from 'expo-router';
import { useRef } from 'react';

import { EditorHeading, EditorMissing, EditorPage, SessionMark, useDraft } from '@/components/plan/Editor';
import { Card, ListRow, RowBadge, SectionTitle } from '@/components/ui';
import { DAY_LONG } from '@/data/schedule';
import { SPORTS } from '@/data/sports';
import { addSessionToDay, createGymWorkout, createSportSession, newSportSessionId, newWorkoutId, updateGymWorkout } from '@/lib/planEdit';
import { editorDay } from '@/lib/planEditorView';
import type { SportId } from '@/lib/types';

export default function AddSessionScreen() {
  const { day: rawDay } = useLocalSearchParams<{ day?: string }>();
  const day = editorDay(rawDay);
  const { draft, edit } = useDraft();
  const committed = useRef(false);
  if (!draft) return <EditorMissing />;
  if (!draft.week[day]) return <EditorMissing title="Choose a day from the week." />;

  const addWorkout = (workoutId: string) => {
    if (committed.current) return;
    committed.current = true;
    edit((plan) => addSessionToDay(plan, day, { kind: 'gym', workoutId }));
    router.dismissTo({ pathname: '/plans/editor/day', params: { day } });
  };
  const newGym = () => {
    if (committed.current) return;
    committed.current = true;
    const workoutId = newWorkoutId();
    edit((plan) => {
      const workout = createGymWorkout(plan, workoutId);
      const suggested = updateGymWorkout(workout, workoutId, { warmup: '', cooldown: '' });
      return addSessionToDay(suggested, day, { kind: 'gym', workoutId });
    });
    router.replace({ pathname: '/plans/editor/gym', params: { day, workoutId } });
  };
  const newSport = (sport: SportId) => {
    if (committed.current) return;
    committed.current = true;
    const sessionId = newSportSessionId();
    edit((plan) => addSessionToDay(createSportSession(plan, sessionId, sport), day, { kind: 'sport', sessionId }));
    router.replace({ pathname: '/plans/editor/sport', params: { day, sessionId } });
  };
  return (
    <EditorPage>
      <EditorHeading label={DAY_LONG[day]} title="Add session" />
      <SectionTitle title="Gym workout" />
      <Card variant="list">
        {draft.workouts.map((workout) => (
          <ListRow key={workout.id} title={workout.name || 'Untitled session'} subtitle={workout.focus}
            leading={<SessionMark kind="gym" />} onPress={() => addWorkout(workout.id)} chevron divider />
        ))}
        <ListRow title="New gym workout" subtitle="Choose exercises from the Library" leading={<RowBadge icon="add" />}
          onPress={newGym} chevron />
      </Card>
      <SectionTitle title="Sport" />
      <Card variant="list">
        {SPORTS.map(({ id, name }, index) => (
          <ListRow key={id} title={name} leading={<SessionMark kind="sport" />} onPress={() => newSport(id)}
            chevron divider={index < SPORTS.length - 1} />
        ))}
      </Card>
    </EditorPage>
  );
}
