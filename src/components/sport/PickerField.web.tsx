// The web app's date and time fields: the browser's own pickers (an iPhone shows its wheel),
// dressed with the control tokens. A 52 px field with 17 px text, so iOS does not zoom in on focus.
import type { CSSProperties } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { PickerBoxProps, PickerFieldProps } from '@/components/sport/PickerField';
import { C, R, S, SIZE, T } from '@/theme';

const style: CSSProperties = {
  width: 160,
  height: SIZE.control,
  boxSizing: 'border-box',
  padding: '0 12px',
  border: 0,
  borderRadius: R.control,
  background: C.control,
  color: C.text,
  colorScheme: 'dark',
  fontFamily: 'system-ui, sans-serif',
  fontSize: 17,
  fontWeight: 600,
  fontVariantNumeric: 'tabular-nums',
  textAlign: 'center',
  outline: 'none',
  appearance: 'none',
  WebkitAppearance: 'none',
};

export function PickerField({ kind, value, onChange, accessibilityLabel }: PickerFieldProps) {
  return (
    <input
      type={kind}
      value={value}
      aria-label={accessibilityLabel}
      onChange={(e) => onChange(e.target.value)}
      style={style}
    />
  );
}

/** Covers the box: a tap anywhere on it opens the browser's picker. 16 px, so iOS does not zoom in on focus. */
const over: CSSProperties = {
  position: 'absolute', inset: 0, width: '100%', height: '100%', margin: 0, border: 0, opacity: 0, fontSize: 16, colorScheme: 'dark', cursor: 'pointer',
};

/** The same as a box with its name in it, for several next to each other. */
export function PickerBox({ kind, label, text, value, max, onChange, style: box }: PickerBoxProps) {
  return (
    <View style={[styles.box, box]}>
      <Text style={styles.label} aria-hidden>{label}</Text>
      <Text style={styles.value} numberOfLines={1} aria-hidden>{text}</Text>
      <input
        type={kind}
        value={value}
        max={max}
        aria-label={label}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        onClick={(e) => {
          // On a computer only the small icon opens the picker by itself.
          try {
            e.currentTarget.showPicker();
          } catch {
            // The browser opens it in its own way.
          }
        }}
        style={over}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { minHeight: 58, borderRadius: R.control, backgroundColor: C.control, paddingHorizontal: S.md, justifyContent: 'center' },
  label: { fontSize: 12, lineHeight: 16, color: C.textMuted },
  value: { ...T.rowTitle, color: C.text },
});
