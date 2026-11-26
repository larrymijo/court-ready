import { router, useLocalSearchParams } from 'expo-router';
import { Pressable } from 'react-native';

import { EditorHeading, EditorMissing, EditorPage, SessionMark, useDraft } from '@/components/plan/Editor';
import { Button, Card, Check, ListRow, Row, Txt } from '@/components/ui';
import { moveSession, removeSessionFromDay } from '@/lib/planEdit';
import { editorDay, editorWeek, setEditorSessionOptional } from '@/lib/planEditorView';
import { resolveSession } from '@/lib/plans';
import { S, SIZE } from '@/theme';

export default function EditDayScreen() {
  const { day: rawDay } = useLocalSearchParams<{ day?: string }>();
  const { draft, edit } = useDraft();
  const day = editorDay(rawDay);
  if (!draft) return <EditorMissing />;
  const row = editorWeek(draft)[day];
  if (!row) return <EditorMissing title="Choose a day from the week." />;

  return (
    <EditorPage primary={{ title: 'Add session', onPress: () => router.push({ pathname: '/plans/editor/add-session', params: { day } }) }}>
      <EditorHeading label={draft.name} title={row.name}
        subtitle={row.sessions.length ? 'Sessions run in the order shown.' : 'Leave this day empty for rest.'} />
      {row.sessions.map(({ ref, name, minutes, optional }, index) => {
        const resolved = resolveSession(draft, ref);
        const open = () => {
          if (ref.kind === 'gym') router.push({ pathname: '/plans/editor/gym', params: { day, workoutId: ref.workoutId } });
          else router.push({ pathname: '/plans/editor/sport', params: { day, sessionId: ref.sessionId } });
        };
        return (
          <Card variant="list" key={index}>
            <ListRow title={name} subtitle={`${ref.kind === 'gym' ? 'Gym' : 'Sport'} · ${minutes ? `${minutes} min` : 'Unscheduled time'}`}
              leading={<SessionMark kind={ref.kind} />} chevron={!!resolved} onPress={resolved ? open : undefined} divider />
            <Row gap={S.xs} style={{ flexWrap: 'wrap', paddingVertical: S.xs }}>
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: optional }} accessibilityLabel="Optional"
                onPress={() => edit((plan) => setEditorSessionOptional(plan, day, index, !optional))}
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: S.xs, minHeight: SIZE.touch, minWidth: 82 }}>
                <Check done={optional} size={18} />
                <Txt v="small">Optional</Txt>
              </Pressable>
              <Button title="↑" variant="secondary" size="small" accessibilityLabel="Move session up"
                disabled={index === 0} style={{ minWidth: SIZE.touch, paddingHorizontal: 0 }}
                onPress={() => edit((plan) => moveSession(plan, day, index, index - 1))} />
              <Button title="↓" variant="secondary" size="small" accessibilityLabel="Move session down"
                disabled={index === row.sessions.length - 1} style={{ minWidth: SIZE.touch, paddingHorizontal: 0 }}
                onPress={() => edit((plan) => moveSession(plan, day, index, index + 1))} />
              <Button title="Remove" variant="danger" onPress={() => edit((plan) => removeSessionFromDay(plan, day, index))} />
            </Row>
          </Card>
        );
      })}
      {row.sessions.length ? <Button title="Copy day to…" variant="secondary"
        onPress={() => router.push({ pathname: '/plans/editor/copy-day', params: { day } })} /> : null}
    </EditorPage>
  );
}
