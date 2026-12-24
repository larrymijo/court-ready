import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { NumInput } from '@/components/NumInput';
import { FieldError } from '@/components/sport/SportLogFields';
import { Button, Card, fieldStyle, IconButton, ListRow, Row, Screen, SectionTitle, Txt } from '@/components/ui';
import { dayPatchError, mealText } from '@/lib/dayLog';
import { uid } from '@/lib/id';
import { confirm } from '@/lib/platform';
import type { MealPreset } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { C, S } from '@/theme';

const EMPTY = { name: '', kcal: null as number | null, proteinG: null as number | null };

/** The owner's own meals: each adds its calories and protein to the daily check-in with one tap. */
export default function MealsScreen() {
  const meals = useStore((s) => s.settings.mealPresets);
  const updateSettings = useStore((s) => s.updateSettings);
  const [form, setForm] = useState(EMPTY);
  /** The saved meal that is being changed; null for a new one. */
  const [editing, setEditing] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const change = (patch: Partial<typeof EMPTY>) => {
    setForm((f) => ({ ...f, ...patch }));
    setProblem(null);
  };
  const reset = () => {
    setForm(EMPTY);
    setEditing(null);
    setProblem(null);
  };
  const complete = form.name.trim() !== '' && (form.kcal !== null || form.proteinG !== null);

  const onSave = () => {
    const error = dayPatchError({ kcal: form.kcal, proteinG: form.proteinG });
    if (error) {
      setProblem(error);
      return;
    }
    const meal: MealPreset = {
      id: editing ?? uid(),
      name: form.name.trim(),
      ...(form.kcal !== null ? { kcal: form.kcal } : {}),
      ...(form.proteinG !== null ? { proteinG: form.proteinG } : {}),
    };
    updateSettings({ mealPresets: editing ? meals.map((m) => (m.id === editing ? meal : m)) : [...meals, meal] });
    reset();
  };
  const onDelete = async (meal: MealPreset) => {
    if (!(await confirm('Delete this meal?', `${meal.name} disappears from the check-in. Days you logged stay as they are.`, 'Delete', true))) return;
    updateSettings({ mealPresets: meals.filter((m) => m.id !== meal.id) });
    if (editing === meal.id) reset();
  };

  return (
    <Screen edgesTop={false}>
      <Txt v="small">Save what you eat often. One tap in the check-in then adds its calories and protein.</Txt>
      <Card>
        <Txt v="h2">{editing ? 'Change meal' : 'New meal'}</Txt>
        <TextInput
          value={form.name}
          onChangeText={(name) => change({ name })}
          placeholder="Name, e.g. Oats and yoghurt"
          placeholderTextColor={C.textFaint}
          accessibilityLabel="Name of the meal"
          maxLength={40}
          enterKeyHint="done"
          style={fieldStyle}
        />
        <Row gap={S.sm} align="flex-end">
          <View style={styles.field}>
            <Txt v="tiny">Calories (kcal)</Txt>
            <NumInput size="large" decimal={false} value={form.kcal} onChange={(kcal) => change({ kcal })} placeholder="–" accessibilityLabel="Calories in kcal" />
          </View>
          <View style={styles.field}>
            <Txt v="tiny">Protein (g)</Txt>
            <NumInput size="large" decimal={false} value={form.proteinG} onChange={(proteinG) => change({ proteinG })} placeholder="–" accessibilityLabel="Protein in grams" />
          </View>
        </Row>
        {problem ? <FieldError>{problem}</FieldError> : null}
        <Button size="medium" title={editing ? 'Save changes' : 'Save meal'} onPress={onSave} disabled={!complete} />
        {editing ? <Button variant="ghost" title="Cancel" onPress={reset} /> : null}
      </Card>

      {meals.length > 0 ? (
        <View style={{ gap: S.sm }}>
          <SectionTitle title="Your meals" />
          <Card variant="list" style={{ paddingRight: S.xs }}>
            {meals.map((m, i) => (
              <ListRow
                key={m.id}
                title={m.name}
                subtitle={mealText(m)}
                accessibilityLabel={`Change ${m.name}: ${mealText(m)}`}
                onPress={() => {
                  setForm({ name: m.name, kcal: m.kcal ?? null, proteinG: m.proteinG ?? null });
                  setEditing(m.id);
                  setProblem(null);
                }}
                trailing={<IconButton plain icon="trash-outline" size={18} color={C.textFaint} label={`Delete ${m.name}`} onPress={() => onDelete(m)} />}
                divider={i < meals.length - 1}
              />
            ))}
          </Card>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: { flex: 1, gap: 6 },
});
