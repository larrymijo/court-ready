import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { usePeriod } from '@/components/progress/useProgressData';
import { Button, Check, Sheet, Txt } from '@/components/ui';
import { R, S } from '@/theme';

/** The period all Progress views and exercise pages share, and the sheet to change it. */
export function PeriodButton() {
  const { period, options, choose } = usePeriod();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size="pill"
        variant="secondary"
        title={period.label}
        iconRight="chevron-down"
        accessibilityLabel={`Period: ${period.label}. Change it`}
        onPress={() => setOpen(true)}
        style={styles.pill}
      />
      <Sheet visible={open} title="Period" onClose={() => setOpen(false)}>
        <View accessibilityRole="radiogroup">
          {options.map((p) => {
            const selected = p.id === period.id;
            return (
              <Pressable
                key={p.id}
                accessibilityRole="radio"
                aria-checked={selected}
                accessibilityLabel={`${p.label}, ${p.range}`}
                onPress={() => {
                  choose(p.id);
                  setOpen(false);
                }}
                style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
                <View style={styles.text}>
                  <Txt v="h2">{p.label}</Txt>
                  <Txt v="small" numberOfLines={1}>
                    {p.range}
                  </Txt>
                </View>
                <Check done={selected} />
              </Pressable>
            );
          })}
        </View>
        <Txt v="caption" style={styles.note}>
          For every Progress view. 4 and 12 weeks are compared with the same time before.
        </Txt>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  pill: { paddingRight: S.md, gap: 6 },
  option: { minHeight: 60, padding: S.sm, borderRadius: R.control, flexDirection: 'row', alignItems: 'center', gap: S.md },
  pressed: { opacity: 0.7 },
  text: { flex: 1, gap: 2 },
  note: { paddingHorizontal: S.sm, paddingTop: S.sm, paddingBottom: S.xs },
});
