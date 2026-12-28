import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ChecklistCard } from '@/components/ChecklistCard';
import Ionicons from '@/components/Icon';
import { Check, Txt, type IconName } from '@/components/ui';
import type { Checklist } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { C, S, SIZE } from '@/theme';

/** The warm-up or the cool-down as one line of the workout. Its circle ticks all of it; the line shows the steps. */
export function ChecklistRow({ list, checklist }: { list: 'warmup' | 'cooldown'; checklist: Checklist }) {
  const checked = useStore((s) => (list === 'warmup' ? s.warmupChecked : s.cooldownChecked));
  const toggle = useStore((s) => (list === 'warmup' ? s.toggleWarmup : s.toggleCooldownStep));
  const tickChecklist = useStore((s) => s.tickChecklist);
  const [open, setOpen] = useState(false);
  const steps = checklist.steps.map((_, i) => i);
  const done = steps.every((i) => checked.includes(i));
  // "Upper warm-up · 8 min": the minutes stand in small letters.
  const [name] = checklist.title.split(' · ');
  const icon: IconName = list === 'warmup' ? 'flame-outline' : 'water-outline';
  return (
    <View>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          aria-expanded={open}
          accessibilityLabel={`${name}, ${checklist.minutes} minutes. ${open ? 'Hide' : 'Show'} the steps.`}
          onPress={() => setOpen(!open)}
          style={({ pressed }) => [styles.main, pressed && { opacity: 0.7 }]}>
          <View style={styles.icon}>
            <Ionicons name={icon} size={20} color={C.textMuted} />
          </View>
          <Txt v="h2" color={done ? C.textMuted : undefined}>
            {name}
          </Txt>
          <Txt v="small">
            {checklist.minutes} min{checked.length > 0 && !done ? ` · ${steps.filter((i) => checked.includes(i)).length} of ${steps.length}` : ''}
          </Txt>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={C.textFaint} />
        </Pressable>
        <Pressable
          accessibilityRole="checkbox"
          aria-checked={done}
          accessibilityLabel={`${name} done`}
          onPress={() => tickChecklist(list, done ? [] : steps)}
          style={({ pressed }) => [styles.tick, pressed && { opacity: 0.7 }]}>
          <Check done={done} size={26} />
        </Pressable>
      </View>
      {open ? <ChecklistCard checklist={checklist} checked={checked} onToggle={toggle} bare /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: S.sm, minHeight: SIZE.button },
  icon: { width: 30, marginRight: S.xs, alignItems: 'center' },
  tick: { width: SIZE.touch, height: 48, marginRight: -9, alignItems: 'center', justifyContent: 'center' },
});
