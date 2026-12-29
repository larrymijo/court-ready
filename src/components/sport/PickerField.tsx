// A date or a time of day as a field. On the phone apps (and anywhere without the browser's own
// pickers) it is a plain text field: "2026-11-10" and "18:30". The web app uses PickerField.web.tsx,
// which shows the browser's own date and time inputs.
import { StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { C, R, S, SIZE, T } from '@/theme';

export interface PickerFieldProps {
  kind: 'date' | 'time';
  /** "YYYY-MM-DD" or "HH:MM"; may be half typed, or empty. */
  value: string;
  onChange: (value: string) => void;
  accessibilityLabel: string;
}

export interface PickerBoxProps extends Omit<PickerFieldProps, 'accessibilityLabel'> {
  /** Small, above the value: "Day". */
  label: string;
  /** The value in words: "Sat 26 Dec". */
  text: string;
  /** The latest date that can be picked. */
  max?: string;
  style?: StyleProp<ViewStyle>;
}

export function PickerField({ kind, value, onChange, accessibilityLabel }: PickerFieldProps) {
  return (
    <TextInput
      accessibilityLabel={accessibilityLabel}
      value={value}
      onChangeText={onChange}
      placeholder={kind === 'date' ? 'YYYY-MM-DD' : 'HH:MM'}
      placeholderTextColor={C.textFaint}
      autoCapitalize="none"
      autoCorrect={false}
      maxLength={kind === 'date' ? 10 : 5}
      enterKeyHint="done"
      style={styles.input}
    />
  );
}

/** The same as a box with its name in it, for several next to each other. */
export function PickerBox({ kind, label, value, onChange, style }: PickerBoxProps) {
  return (
    <View style={[pickerBoxStyles.box, style]}>
      <Text style={pickerBoxStyles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} maxLength={kind === 'date' ? 10 : 5} autoCorrect={false} enterKeyHint="done" style={[pickerBoxStyles.value, { padding: 0 }]} />
    </View>
  );
}

const pickerBoxStyles = StyleSheet.create({
  box: { minHeight: 58, borderRadius: R.control, backgroundColor: C.control, paddingHorizontal: S.md, justifyContent: 'center' },
  label: { fontSize: 12, lineHeight: 16, color: C.textMuted },
  value: { ...T.rowTitle, color: C.text },
});

const styles = StyleSheet.create({
  input: {
    ...T.button,
    width: 160,
    height: SIZE.control,
    borderRadius: R.control,
    backgroundColor: C.control,
    color: C.text,
    textAlign: 'center',
    paddingHorizontal: 12,
  },
});
