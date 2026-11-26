import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';

import { EditorHeading, EditorMissing, EditorPage, EditorSelect, useDraft } from '@/components/plan/Editor';
import { Txt } from '@/components/ui';
import { DAY_LONG } from '@/data/schedule';
import { copyDay } from '@/lib/planEdit';
import { editorDay } from '@/lib/planEditorView';

export default function CopyDayScreen() {
  const { day: rawDay } = useLocalSearchParams<{ day?: string }>();
  const day = editorDay(rawDay);
  const [target, setTarget] = useState((day + 1) % 7);
  const committed = useRef(false);
  const { draft, edit } = useDraft();
  if (!draft) return <EditorMissing />;
  if (!draft.week[day]?.sessions.length) return <EditorMissing title="Choose a day with sessions to copy." />;
  return (
    <EditorPage primary={{ title: 'Copy sessions', onPress: () => {
      if (committed.current) return;
      committed.current = true;
      edit((plan) => copyDay(plan, day, target));
      router.dismissTo('/plans/editor/week');
    } }}>
      <EditorHeading label={DAY_LONG[day]} title="Copy day" />
      <EditorSelect label="Add sessions to" value={target} onChange={setTarget}
        options={DAY_LONG.map((label, value) => ({ value, label })).filter(({ value }) => value !== day)} />
      <Txt v="caption">Copied sessions follow any already scheduled on that day.</Txt>
    </EditorPage>
  );
}
