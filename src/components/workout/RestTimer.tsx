import { useEffect, useState } from 'react';
import { Animated, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { Button, IconButton, ProgressBar, Txt } from '@/components/ui';
import { formatClock } from '@/lib/format';
import { restDoneFeedback } from '@/lib/platform';
import { pressOnce } from '@/lib/pressOnce';
import { restClock, restJustEnded } from '@/lib/rest';
import { armSound, playRestDone } from '@/lib/sound';
import { useNow } from '@/lib/useNow';
import { useStore } from '@/store/useStore';
import { C, R, S, SIZE, T } from '@/theme';

/** Sounds and buzzes once when a rest ends, on whatever screen the app is. Mounted in the root layout. */
export function RestSignal() {
  const rest = useStore((s) => s.rest);
  const sound = useStore((s) => s.settings.restSound);
  const vibrate = useStore((s) => s.settings.vibrate);
  const now = useNow(250, !!rest);
  const ended = restJustEnded(rest, now);
  useEffect(() => {
    if (!ended) return;
    if (sound) playRestDone();
    restDoneFeedback(vibrate);
    // Only the moment the rest ends counts, not a setting changed just after it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended]);
  return null;
}

export interface UpNext {
  /** "Set 3 of 3", "Warm-up 1 of 3". */
  title: string;
  /** "22 kg × 9". */
  goal: string;
  /** "One more rep than last time", or the next exercise's name. */
  note: string;
}

const RING = 280;
const STROKE = 8;
const RADIUS = (RING - STROKE) / 2 - 10;
const LENGTH = 2 * Math.PI * RADIUS;

/** The rest at full size: readable from the floor. Swipe down or tap the arrow for the small bar. */
export function RestFullScreen({
  header,
  headerSub,
  logged,
  upNext,
  onShrink,
}: {
  header: string;
  headerSub: string;
  /** The set just done: "Set 2 logged", "22 kg × 10 · RIR 1", exercise name. */
  logged: { title: string; text: string; name: string } | null;
  upNext: UpNext | null;
  onShrink: () => void;
}) {
  const rest = useStore((s) => s.rest);
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const adjustRest = useStore((s) => s.adjustRest);
  const clearRest = useStore((s) => s.clearRest);
  const insets = useSafeAreaInsets();
  const now = useNow(250, !!rest);
  const clock = restClock(rest, now);
  const ended = restJustEnded(rest, now);
  const [flash] = useState(() => new Animated.Value(0));

  // One soft flash when the rest ends, for when the sound is off or not heard.
  useEffect(() => {
    if (!ended) return;
    flash.setValue(0.8);
    const fade = Animated.timing(flash, { toValue: 0, duration: 900, useNativeDriver: Platform.OS !== 'web' });
    fade.start();
    return () => fade.stop();
  }, [ended, flash]);

  // Made once: a new one on every tick would lose a swipe halfway. The screen gives each rest its own key.
  const [pan] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 12 && g.dy > Math.abs(g.dx) * 1.5,
    onPanResponderRelease: (_, g) => {
      if (g.dy > 60) onShrink();
    },
  }));

  if (!rest || !clock) return null;
  const over = clock.left <= 0;
  const time = formatClock(over ? Math.floor(clock.over) : Math.ceil(clock.left));

  return (
    <View style={[StyleSheet.absoluteFill, styles.screen, { paddingTop: insets.top + 2 }]} {...pan.panHandlers}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <IconButton plain icon="chevron-down" size={24} label="Back to the workout" onPress={onShrink} />
        </View>
        <View style={{ alignItems: 'center', gap: 1 }}>
          <Text style={styles.headerTime}>{header}</Text>
          <Text style={styles.headerSub}>{headerSub}</Text>
        </View>
        <View style={{ flex: 1, alignItems: 'flex-end' }}>
          {Platform.OS === 'web' ? (
            <IconButton
              plain
              icon={settings.restSound ? 'notifications-outline' : 'notifications-off-outline'}
              label={settings.restSound ? 'Sound is on. Turn it off.' : 'Sound is off. Turn it on.'}
              onPress={() => {
                // The set that started this rest may have been logged with the sound off.
                if (!settings.restSound) armSound();
                updateSettings({ restSound: !settings.restSound });
              }}
            />
          ) : null}
        </View>
      </View>

      <View style={styles.body}>
        {logged ? (
          <View style={{ alignItems: 'center', gap: S.xs }}>
            <Txt v="label">{logged.title}</Txt>
            <Text style={styles.loggedText}>{logged.text}</Text>
            <Txt v="small" style={{ textAlign: 'center' }}>{logged.name}</Txt>
          </View>
        ) : null}

        <View style={styles.ring}>
          <Svg width={RING} height={RING} viewBox={`0 0 ${RING} ${RING}`} style={StyleSheet.absoluteFill}>
            <Circle cx={RING / 2} cy={RING / 2} r={RADIUS} fill="none" stroke={over ? C.text : C.control} strokeWidth={STROKE} />
            {!over ? (
              <Circle
                cx={RING / 2}
                cy={RING / 2}
                r={RADIUS}
                fill="none"
                stroke={C.text}
                strokeWidth={STROKE}
                strokeLinecap="round"
                strokeDasharray={`${LENGTH * clock.share} ${LENGTH}`}
                transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
              />
            ) : null}
          </Svg>
          <Txt v="label">{over ? 'Over by' : 'Rest'}</Txt>
          <Text style={styles.time} accessibilityLabel={over ? `Rest over by ${time}` : `${time} of rest left`}>
            {time}
          </Text>
          <Txt color={C.textFaint}>of {formatClock(rest.duration)}</Txt>
        </View>

        <View style={styles.adjust}>
          <Button flex variant="secondary" title="− 15 s" accessibilityLabel="15 seconds less rest" onPress={() => adjustRest(-15)} />
          <Button flex variant="secondary" title="+ 15 s" accessibilityLabel="15 seconds more rest" onPress={() => adjustRest(15)} />
        </View>

        {upNext ? (
          <View style={styles.next}>
            <View style={{ flexShrink: 0, maxWidth: '62%', gap: S.xs }}>
              <Text style={styles.nextLabel}>Up next · {upNext.title}</Text>
              <Txt v="h1">{upNext.goal}</Txt>
            </View>
            <Txt v="small" style={{ flex: 1, textAlign: 'right' }} numberOfLines={3}>
              {upNext.note}
            </Txt>
          </View>
        ) : null}
      </View>

      <View style={{ paddingTop: 10, paddingHorizontal: S.gutter, paddingBottom: Math.max(insets.bottom, S.lg) }}>
        <Button title={over ? 'Start the next set' : 'Skip rest'} onPress={() => pressOnce(clearRest)} />
      </View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: C.text, opacity: flash }]} />
    </View>
  );
}

/** The rest as a small bar above the Log button. Tap the time for the full screen. */
export function RestBar({ onExpand }: { onExpand: () => void }) {
  const rest = useStore((s) => s.rest);
  const adjustRest = useStore((s) => s.adjustRest);
  const clearRest = useStore((s) => s.clearRest);
  const now = useNow(250, !!rest);
  const clock = restClock(rest, now);
  if (!rest || !clock) return null;
  const over = clock.left <= 0;
  const time = formatClock(over ? Math.floor(clock.over) : Math.ceil(clock.left));
  return (
    <View style={styles.bar}>
      <View style={styles.barRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${over ? `Rest over by ${time}` : `${time} of rest left`}. Show it full screen.`}
          onPress={onExpand}
          style={{ flex: 1, minHeight: SIZE.touch, justifyContent: 'center' }}>
          <Text style={styles.barTime}>{over ? `+${time}` : time}</Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            {over ? 'Rest is over' : `Rest · ${rest.label}`}
          </Text>
        </Pressable>
        <Button small variant="secondary" style={styles.barButton} title="−15" accessibilityLabel="15 seconds less rest" onPress={() => adjustRest(-15)} />
        <Button small variant="secondary" style={styles.barButton} title="+15" accessibilityLabel="15 seconds more rest" onPress={() => adjustRest(15)} />
        <Button small title={over ? 'Done' : 'Skip'} accessibilityLabel={over ? 'End the rest' : 'Skip the rest'} onPress={clearRest} />
      </View>
      <ProgressBar value={over ? 1 : 1 - clock.share} height={3} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: C.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: S.sm },
  headerTime: { ...T.button, color: C.text },
  headerSub: { fontSize: 12, lineHeight: 16, color: C.textFaint, fontVariant: ['tabular-nums'] },
  body: { flex: 1, minHeight: 0, alignItems: 'center', justifyContent: 'space-evenly', paddingHorizontal: S.gutter },
  loggedText: { ...T.heading, fontSize: 20, fontWeight: '600', color: C.text },
  ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center', gap: 2 },
  time: { fontSize: 76, lineHeight: 80, fontWeight: '700', letterSpacing: -2.3, color: C.text, fontVariant: ['tabular-nums'] },
  adjust: { flexDirection: 'row', alignSelf: 'stretch', gap: 10 },
  next: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.md,
    backgroundColor: C.surface,
    borderRadius: R.card,
    padding: S.lg,
  },
  nextLabel: { ...T.smallest, fontWeight: '600', letterSpacing: 0.88, textTransform: 'uppercase', color: C.textFaint },
  bar: { backgroundColor: C.surface, borderRadius: R.card, padding: S.md, marginHorizontal: S.gutter, marginTop: S.sm, gap: S.sm },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: S.sm },
  barTime: { ...T.heading, color: C.text },
  barButton: { minWidth: 52, paddingHorizontal: S.sm },
});
