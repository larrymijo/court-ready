import { router, useNavigation } from 'expo-router';
import { CommonActions } from 'expo-router/react-navigation';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';

import { BOTTOM_BAR_SPACE, BottomBar, Button, fieldStyle, ListRow, Screen, Sheet, Txt } from '@/components/ui';
import { renamePlan } from '@/lib/planEdit';
import { editorNumberBlur, editorNumberChange, plansExitRoutes } from '@/lib/planEditorView';
import type { Plan } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { C, S, SIZE } from '@/theme';

export function EditorPage({ children, primary, problem }: {
  children: ReactNode;
  primary?: { title: string; onPress: () => void };
  problem?: string;
}) {
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Screen edgesTop={false} bottomPad={primary ? BOTTOM_BAR_SPACE + S.lg : undefined}>
        {children}
      </Screen>
      {primary && (
        <BottomBar>
          {problem ? <Txt v="small" accessibilityLiveRegion="polite" role="alert" style={{ marginBottom: S.sm }}>{problem}</Txt> : null}
          <Button {...primary} />
        </BottomBar>
      )}
    </View>
  );
}

export function EditorHeading({ label, title, subtitle }: { label?: string; title: string; subtitle?: string }) {
  return (
    <View style={{ gap: S.xs, paddingVertical: S.sm }}>
      {label ? <Txt v="label">{label}</Txt> : null}
      <Txt v="title" accessibilityRole="header">{title}</Txt>
      {subtitle ? <Txt v="small">{subtitle}</Txt> : null}
    </View>
  );
}

export function useBackToPlans() {
  const navigation = useNavigation();
  return () => navigation.dispatch((state) => {
    const routes = plansExitRoutes(state.routes);
    return CommonActions.reset({ ...state, routes, index: routes.length - 1 });
  });
}

export function EditorMissing({ title = 'There is no open draft.' }: { title?: string }) {
  const backToPlans = useBackToPlans();
  return (
    <EditorPage primary={{ title: 'Back to plans', onPress: backToPlans }}>
      <EditorHeading title={title} />
    </EditorPage>
  );
}

export function useDraft() {
  const draft = useStore((s) => s.planDraft);
  const edit = (update: (plan: Plan) => Plan) => {
    const { planDraft, setPlanDraft } = useStore.getState();
    if (!planDraft || planDraft.id !== draft?.id) return;
    const next = update(planDraft);
    if (next !== planDraft) setPlanDraft(next);
  };
  return { draft, edit };
}

export function useOpenDraft() {
  const [pending, setPending] = useState<(() => void) | null>(null);
  function openDraft(sourceId?: string, copy = false, name?: string) {
    const { planDraft } = useStore.getState();
    if (planDraft && sourceId === planDraft.id && !copy) {
      router.replace('/plans/editor/week');
      return;
    }
    const begin = () => {
      const { beginPlanDraft, setPlanDraft } = useStore.getState();
      if (!beginPlanDraft(sourceId, copy)) return;
      const draft = useStore.getState().planDraft;
      if (draft && name !== undefined) setPlanDraft(renamePlan(draft, name));
      router.replace('/plans/editor/week');
    };
    if (planDraft) {
      setPending(() => () => {
        if (useStore.getState().planDraft?.id === planDraft.id) useStore.getState().discardPlanDraft();
        begin();
      });
    } else {
      begin();
    }
  }
  const confirmation = (
    <Sheet visible={!!pending} title="Replace current draft?" subtitle="Your unfinished draft will be removed."
      closeLabel="Keep draft" onClose={() => setPending(null)}
      actions={pending ? [{ label: 'Replace draft', destructive: true, onPress: pending }] : []} />
  );
  return { openDraft, confirmation };
}

export function EditorField({ label, value, onChangeText, onBlur, hint, ...props }: {
  label: string; value: string; onChangeText: (value: string) => void; hint?: string;
} & Pick<TextInputProps, 'inputMode' | 'placeholder' | 'maxLength' | 'onFocus' | 'onBlur'>) {
  // Keep partial input (like a minus sign or a trailing space) visible while the field has focus.
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <View style={{ gap: S.xs, flex: 1, minWidth: 0 }}>
      <Txt v="caption">{label}</Txt>
      <TextInput {...props} value={typed ?? value} onBlur={(event) => { setTyped(null); onBlur?.(event); }}
        onChangeText={(text) => { setTyped(text); onChangeText(text); }}
        style={[fieldStyle, { width: '100%', minWidth: 0 }]} accessibilityLabel={label}
        accessibilityHint={hint} placeholderTextColor={C.textFaint} />
      {hint ? <Txt v="caption">{hint}</Txt> : null}
    </View>
  );
}

export function EditorNumber({ label, value, onChange, min = 0, max, optional, decimal }: {
  label: string; value?: number; onChange: (value?: number) => void;
  min?: number; max: number; optional?: boolean; decimal?: boolean;
}) {
  const editValues = useRef<{ initial?: number; applied?: number; text?: string }>({ initial: value, applied: value });
  const range = { min, max, optional, decimal };
  const apply = (nextValue: number | undefined) => {
    const edit = editValues.current;
    if (Object.is(nextValue, edit.applied)) return;
    edit.applied = nextValue;
    onChange(nextValue);
  };
  return <EditorField label={label} value={value == null ? '' : String(value)} hint={`${min} to ${max}`}
    onFocus={() => { editValues.current = { initial: value, applied: value }; }}
    onChangeText={(text) => {
      const edit = editValues.current;
      edit.text = text;
      const change = editorNumberChange(text, { ...range, initialValue: edit.initial });
      if (change) apply(change.value);
    }}
    onBlur={() => {
      const { text, initial } = editValues.current;
      if (text !== undefined) apply(editorNumberBlur(text, { ...range, initialValue: initial }));
    }}
    inputMode={min < 0 ? 'text' : decimal ? 'decimal' : 'numeric'} />;
}

export function EditorSelect<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value)?.label ?? String(value);
  return (
    <View style={{ gap: S.xs }}>
      <Txt v="caption">{label}</Txt>
      <Button title={selected} variant="secondary" iconRight="chevron-down"
        accessibilityLabel={`${label}, ${selected}`} onPress={() => setOpen(true)} />
      <Sheet visible={open} title={label} onClose={() => setOpen(false)}>
        {options.map((option) => (
          <ListRow key={option.value} title={option.label} endIcon={option.value === value ? 'checkmark' : undefined}
            onPress={() => { setOpen(false); onChange(option.value); }} />
        ))}
      </Sheet>
    </View>
  );
}

export function SessionMark({ kind }: { kind: 'gym' | 'sport' | 'rest' }) {
  return <View style={kind === 'rest'
    ? { width: 8, height: 2, backgroundColor: C.textFaint }
    : { width: 8, height: 8, borderRadius: 4, borderColor: C.text, borderWidth: 1,
      backgroundColor: kind === 'gym' ? C.text : 'transparent' }} />;
}

export function EditorWeekDay({ label, children, onPress }: { label: string; children: ReactNode; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [{ flex: 1, minWidth: SIZE.touch, minHeight: SIZE.touch, alignItems: 'center', justifyContent: 'center', gap: S.xs },
        pressed && { opacity: 0.6 }]}>
      {children}
    </Pressable>
  );
}
