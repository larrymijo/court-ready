import { router, useLocalSearchParams } from 'expo-router';

import { EditorField, EditorHeading, EditorMissing, EditorNumber, EditorPage, EditorSelect, useDraft } from '@/components/plan/Editor';
import { SectionTitle } from '@/components/ui';
import { DAY_LONG } from '@/data/schedule';
import { SPORTS, sportDef } from '@/data/sports';
import { updateSportSession } from '@/lib/planEdit';
import { checklistChoices, editorDay } from '@/lib/planEditorView';
import { findSportSession } from '@/lib/plans';

export default function EditSportScreen() {
  const { day: rawDay, sessionId } = useLocalSearchParams<{ day?: string; sessionId?: string }>();
  const day = editorDay(rawDay);
  const { draft, edit } = useDraft();
  if (!draft) return <EditorMissing />;
  const session = sessionId && findSportSession(draft, sessionId);
  const def = session ? sportDef(session.sport) : undefined;
  if (!session || !def) return <EditorMissing title="This draft sport session is unavailable." />;
  const patch = (value: Parameters<typeof updateSportSession>[2]) =>
    edit((plan) => updateSportSession(plan, session.id, value));
  const done = () => {
    if (day >= 0) router.dismissTo({ pathname: '/plans/editor/day', params: { day } });
    else router.dismissTo('/plans/editor/week');
  };
  return (
    <EditorPage primary={{ title: 'Done', onPress: done }}>
      <EditorHeading label={DAY_LONG[day]} title={session.name || 'Sport session'} />
      <EditorSelect label="Sport" value={session.sport} options={SPORTS.map(({ id, name }) => ({ value: id, label: name }))}
        onChange={(sport) => patch({ sport })} />
      <EditorField label="Session name" value={session.name} maxLength={80} onChangeText={(name) => patch({ name })} />
      <EditorNumber label="Planned minutes" value={session.minutes} min={1} max={1440} optional
        onChange={(minutes) => patch({ minutes: minutes ?? null })} />
      <SectionTitle title="Checklists" />
      <EditorSelect label="Warm-up" value={session.warmup ?? ''}
        options={checklistChoices('sport', 'warmup', def.warmup)} onChange={(warmup) => patch({ warmup })} />
      <EditorSelect label="Cool-down" value={session.cooldown ?? ''}
        options={checklistChoices('sport', 'cooldown', def.cooldown)} onChange={(cooldown) => patch({ cooldown })} />
    </EditorPage>
  );
}
