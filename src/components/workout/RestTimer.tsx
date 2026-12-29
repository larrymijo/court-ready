// The rest between sets. A white field empties as the time passes, in the place of the Log button or on the
// whole screen. The words on it are drawn twice, black on the field and white beside it, so they turn as
// the edge of the field goes through them.
import { useEffect, useState, type ReactNode } from 'react';
import { PanResponder, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Ionicons from '@/components/Icon';
import { SessionBar } from '@/components/sport/SessionBar';
import { formatClock } from '@/lib/format';
import { restDoneFeedback } from '@/lib/platform';
import { DOUBLE_TAP_MS, pressOnce } from '@/lib/pressOnce';
import { restClock, restJustEnded, type RestClock } from '@/lib/rest';
import { armSound, playRestDone } from '@/lib/sound';
import { useNow } from '@/lib/useNow';
import { useStore } from '@/store/useStore';
import { C, S, SIZE, T } from '@/theme';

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
  /** "Next: set 3 of 3", or "Next: Face pull" when another exercise is next. */
  title: string;
  /** "22 kg × 9". */
  goal: string;
}

/** The clock of the running rest, four times a second. Null when there is none. */
function useRestClock(): RestClock | null {
  const rest = useStore((s) => s.rest);
  return restClock(rest, useNow(250, !!rest));
}

const timeText = (clock: RestClock) => (clock.left > 0 ? formatClock(Math.ceil(clock.left)) : `+${formatClock(Math.floor(clock.over))}`);

/** Height of the button at the bottom of a workout, and of the timer that takes its place. */
const DOCK = 72;
/** Below this width there is no room for +15 next to what comes next. It is on the full screen too. */
const ROOM_FOR_MORE = 320;

// The timer and the button for the next set stand in the same place, and a finger is slower than a clock.
/** So long after a rest ended a tap still means the timer: "Skip" or "+15", not the set. */
const LATE_TAP_MS = 800;

function unlessLate(action: () => void): void {
  const { rest } = useStore.getState();
  if (!rest || Date.now() - rest.endsAt >= LATE_TAP_MS) action();
}

/** Longer or shorter rest. The second half of a double tap on "Log" lands here too: that one changes nothing. */
function adjust(seconds: number): void {
  const { rest, adjustRest } = useStore.getState();
  if (rest && Date.now() - (rest.startedAt ?? 0) >= DOUBLE_TAP_MS) adjustRest(seconds);
}

/**
 * The button at the bottom of a workout. It is as tall as the timer, so nothing jumps when one takes the
 * place of the other. `sub` is a second line: how long the rest is over.
 */
function WorkoutButton({ title, sub, disabled, onPress }: { title: string; sub?: string; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      aria-disabled={!!disabled}
      disabled={disabled}
      onPress={() => pressOnce(() => unlessLate(onPress))}
      style={({ pressed }) => [styles.button, pressed && { opacity: 0.7 }, disabled && { opacity: 0.4 }]}>
      <Text style={styles.buttonText} numberOfLines={sub ? 1 : 2}>
        {title}
      </Text>
      {sub ? <Text style={styles.buttonSub}>{sub}</Text> : null}
    </Pressable>
  );
}

/** The rest in the place of the Log button, so the list stays in view. Tap it for the full screen. */
function RestDock({ clock, upNext, onExpand }: { clock: RestClock; upNext: UpNext | null; onExpand: () => void }) {
  const clearRest = useStore((s) => s.clearRest);
  const [width, setWidth] = useState(0);
  const time = timeText(clock);
  const face = (color: string) => (
    <View style={[styles.dockFace, { width }]}>
      <Text style={[styles.dockTime, { color }]}>{time}</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.dockTitle, { color }]} numberOfLines={1}>
          {upNext?.title ?? 'Rest'}
        </Text>
        {upNext ? (
          <Text style={[styles.dockGoal, { color }]} numberOfLines={1}>
            {upNext.goal}
          </Text>
        ) : null}
      </View>
      {width >= ROOM_FOR_MORE ? <Text style={[styles.dockAction, { width: 46, color }]}>+15</Text> : null}
      <Text style={[styles.dockAction, { width: 54, color }]}>Skip</Text>
    </View>
  );
  return (
    <View style={styles.dock} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View aria-hidden style={StyleSheet.absoluteFill}>
        {face(C.text)}
        <View style={[styles.dockField, { width: width * clock.share }]}>{face(C.onAccent)}</View>
      </View>
      {/* The words are drawn above; these take the taps. */}
      <Pressable accessibilityRole="button" accessibilityLabel={`${time} of rest left${upNext ? `. ${upNext.title}, ${upNext.goal}` : ''}. Show it full screen.`} onPress={() => pressOnce(onExpand)} style={{ flex: 1 }} />
      {width >= ROOM_FOR_MORE ? <Pressable accessibilityRole="button" accessibilityLabel="15 seconds more rest" onPress={() => adjust(15)} style={{ width: 46 }} /> : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Skip rest" onPress={() => pressOnce(clearRest)} style={{ width: 60 }} />
    </View>
  );
}

/**
 * What stands at the bottom of a workout: the button for the next thing to do, and while the rest runs its
 * timer. It has the clock to itself, so the list above isn't drawn again with every tick.
 */
export function WorkoutBar({ main, upNext, onExpand }: {
  /** Null when there is nothing to do yet: an empty workout. */
  main: { title: string; disabled?: boolean; onPress: () => void } | null;
  upNext: UpNext | null;
  onExpand: () => void;
}) {
  const clock = useRestClock();
  if (clock && clock.left > 0) {
    return (
      <SessionBar>
        <RestDock clock={clock} upNext={upNext} onExpand={onExpand} />
      </SessionBar>
    );
  }
  if (!main) return null;
  return (
    <SessionBar>
      <WorkoutButton {...main} sub={clock ? `Rest over · ${timeText(clock)}` : undefined} />
    </SessionBar>
  );
}

/** A button of the full screen. The white copy of the words has none, so a tap goes through it to the one below. */
function FaceButton({ live, label, onPress, style, children }: {
  live: boolean;
  label: string;
  onPress: () => void;
  style: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  if (!live) return <View style={style}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={style}>
      {children}
    </Pressable>
  );
}

/** What stands on the full screen, once in white and once in black. The one below takes the taps. */
function Face({ color, clock, of, upNext, live, onShrink, height }: {
  color: string;
  clock: RestClock;
  of: number;
  upNext: UpNext | null;
  /** This one is read out and takes the taps. */
  live: boolean;
  onShrink: () => void;
  height: number;
}) {
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const clearRest = useStore((s) => s.clearRest);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const time = timeText(clock);
  // Four signs fill the screen; "12:30" has five.
  const size = Math.min(140, (width * 0.336 * 4) / time.length);
  const button = (label: string, title: string, onPress: () => void, wide = false) => (
    <FaceButton live={live} label={label} onPress={onPress} style={[styles.round, wide && styles.wide, { borderColor: color }]}>
      <Text style={[styles.roundText, { color }]}>{title}</Text>
    </FaceButton>
  );
  return (
    <View style={[styles.face, { height, paddingTop: insets.top + 2, paddingBottom: Math.max(insets.bottom, S.lg) + 10 }]}>
      <View style={styles.faceTop}>
        <FaceButton live={live} label="Back to the workout" onPress={onShrink} style={styles.corner}>
          <Ionicons name="chevron-down" size={26} color={color} />
        </FaceButton>
        {Platform.OS === 'web' ? (
          <FaceButton
            live={live}
            label={settings.restSound ? 'Sound is on. Turn it off.' : 'Sound is off. Turn it on.'}
            onPress={() => {
              // The set that started this rest may have been logged with the sound off.
              if (!settings.restSound) armSound();
              updateSettings({ restSound: !settings.restSound });
            }}
            style={styles.corner}>
            <Ionicons name={settings.restSound ? 'notifications-outline' : 'notifications-off-outline'} size={22} color={color} />
          </FaceButton>
        ) : null}
      </View>
      <View style={styles.faceMiddle}>
        <Text style={[styles.faceLabel, { color }]}>Rest</Text>
        <Text style={{ fontSize: size, lineHeight: size * 1.06, fontWeight: '800', letterSpacing: -size * 0.025, fontVariant: ['tabular-nums'], color }} accessibilityLabel={`${time} of rest left`}>
          {time}
        </Text>
        <Text style={[styles.faceLabel, { color }]}>of {formatClock(of)}</Text>
      </View>
      {upNext ? <NextLines upNext={upNext} color={color} /> : null}
      <View style={styles.faceButtons}>
        {button('15 seconds less rest', '−15', () => adjust(-15))}
        {button('Skip rest', 'Skip', () => pressOnce(clearRest), true)}
        {button('15 seconds more rest', '+15', () => adjust(15))}
      </View>
    </View>
  );
}

function NextLines({ upNext, color }: { upNext: UpNext; color: string }) {
  return (
    <View style={styles.faceNext}>
      <Text style={[styles.faceNextTitle, { color }]} numberOfLines={2}>
        {upNext.title}
      </Text>
      <Text style={[styles.faceGoal, { color }]} numberOfLines={1}>
        {upNext.goal}
      </Text>
    </View>
  );
}

/** The rest on the whole screen: readable from the floor. Swipe down or tap the arrow to go back to the list. */
export function RestFullScreen({ upNext, onShrink }: { upNext: UpNext | null; onShrink: () => void }) {
  const rest = useStore((s) => s.rest);
  const clearRest = useStore((s) => s.clearRest);
  const insets = useSafeAreaInsets();
  const clock = useRestClock();
  const [height, setHeight] = useState(0);

  // Made once: a new one on every tick would lose a swipe halfway. The screen gives each rest its own key.
  const [pan] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 12 && g.dy > Math.abs(g.dx) * 1.5,
    onPanResponderRelease: (_, g) => {
      if (g.dy > 60) onShrink();
    },
  }));

  if (!rest || !clock) return null;
  let content: ReactNode = null;
  if (clock.left <= 0) {
    const start = () => pressOnce(() => unlessLate(clearRest));
    content = (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Rest over. Start the set."
        onPress={start}
        style={[StyleSheet.absoluteFill, styles.go, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, S.lg) + 10 }]}>
        <View style={styles.faceMiddle}>
          <Text style={[styles.faceLabel, { color: C.onAccent }]}>Rest over</Text>
          <Text style={styles.goText}>Go</Text>
          <Text style={[styles.faceLabel, { color: C.onAccent }]}>{timeText(clock)}</Text>
        </View>
        {upNext ? <NextLines upNext={upNext} color={C.onAccent} /> : null}
        <View style={styles.startButton}>
          <Text style={[styles.roundText, { color: C.text }]}>Start the set</Text>
        </View>
      </Pressable>
    );
  } else if (height > 0) {
    const face = { clock, of: rest.duration, upNext, onShrink, height };
    content = (
      <>
        <Face {...face} color={C.text} live />
        <View aria-hidden style={[styles.field, { height: height * clock.share, pointerEvents: 'none' }]}>
          <Face {...face} color={C.onAccent} live={false} />
        </View>
      </>
    );
  }
  return (
    <View style={[StyleSheet.absoluteFill, styles.screen]} onLayout={(e) => setHeight(e.nativeEvent.layout.height)} {...pan.panHandlers}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: DOCK, borderRadius: 20, backgroundColor: C.text, alignItems: 'center', justifyContent: 'center', paddingHorizontal: S.lg, gap: 1 },
  buttonText: { fontSize: 18, lineHeight: 23, fontWeight: '700', color: C.onAccent, textAlign: 'center', fontVariant: ['tabular-nums'] },
  buttonSub: { fontSize: 12, lineHeight: 16, color: C.onAccent, fontVariant: ['tabular-nums'] },
  dock: { height: DOCK, borderRadius: 20, backgroundColor: C.control, overflow: 'hidden', flexDirection: 'row' },
  dockField: { position: 'absolute', left: 0, top: 0, height: DOCK, backgroundColor: C.text, overflow: 'hidden' },
  dockFace: { position: 'absolute', left: 0, top: 0, height: DOCK, flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 6 },
  dockTime: { fontSize: 36, lineHeight: 40, fontWeight: '700', letterSpacing: -0.7, marginRight: 14, fontVariant: ['tabular-nums'] },
  dockTitle: { fontSize: 12, lineHeight: 16, fontVariant: ['tabular-nums'] },
  dockGoal: { ...T.pill },
  dockAction: { ...T.body, fontWeight: '600', textAlign: 'center' },
  screen: { backgroundColor: C.bg, overflow: 'hidden' },
  field: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: C.text, overflow: 'hidden' },
  face: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: S.gutter, alignItems: 'center' },
  faceTop: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: -S.md },
  corner: { width: SIZE.touch, height: SIZE.touch, alignItems: 'center', justifyContent: 'center' },
  faceMiddle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  faceLabel: { ...T.button },
  faceNext: { alignItems: 'center', gap: 2, paddingBottom: 34 },
  faceNextTitle: { ...T.body, textAlign: 'center' },
  faceGoal: { fontSize: 26, lineHeight: 32, fontWeight: '700', fontVariant: ['tabular-nums'] },
  faceButtons: { alignSelf: 'stretch', flexDirection: 'row', gap: 14 },
  round: { width: 76, height: 76, borderRadius: 38, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  wide: { flex: 1, width: 'auto' },
  roundText: { fontSize: 18, lineHeight: 23, fontWeight: '700', fontVariant: ['tabular-nums'] },
  go: { backgroundColor: C.text, paddingHorizontal: S.gutter, alignItems: 'center' },
  goText: { fontSize: 176, lineHeight: 180, fontWeight: '800', letterSpacing: -8, color: C.onAccent },
  startButton: { alignSelf: 'stretch', height: 76, borderRadius: 38, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
});
