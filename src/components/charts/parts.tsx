// What every chart shares: its text, its width, and scrolling sideways when there are many weeks.
import { useRef, useState, type ReactNode } from 'react';
import { Platform, ScrollView, View, type LayoutChangeEvent } from 'react-native';
import { Text as SvgText, type TextProps } from 'react-native-svg';

import { Txt } from '@/components/ui';
import { C, S } from '@/theme';

const FONT = Platform.OS === 'web' ? 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif' : undefined;

/** Text in a chart: 11 px, secondary grey unless told otherwise. */
export function ChartText(props: TextProps) {
  return <SvgText fill={C.textMuted} fontSize={11} fontFamily={FONT} {...props} />;
}

/** The width a chart gets, known after the first layout. 0 until then. */
export function useChartWidth() {
  const [width, setWidth] = useState(0);
  return { width, onLayout: (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width) };
}

/** Columns this close together still have room for their marks and numbers. */
const MIN_STEP = 24;
/** Few columns stand in the middle of equal slots; more of them reach from edge to edge. */
const FEW = 5;

export interface Columns {
  /** The middle of a column. */
  x: (i: number) => number;
  /** How wide the drawing gets. Wider than the card when it scrolls. */
  width: number;
}

/** Spreads columns over the width, with `edge` px of room at both sides; they never stand too close. */
export function columns(count: number, width: number, edge: number): Columns {
  if (count <= FEW) return { x: (i) => ((i + 0.5) * width) / Math.max(1, count), width };
  const step = Math.max(MIN_STEP, (width - 2 * edge) / (count - 1));
  return { x: (i) => edge + i * step, width: Math.max(width, step * (count - 1) + 2 * edge) };
}

/**
 * Holds a drawing that may be wider than the card. It opens at the end: the latest weeks. `hint` says
 * so underneath, only when there is something to swipe to.
 */
export function SideScroll({ width, contentWidth, hint, children }: { width: number; contentWidth: number; hint?: string; children: ReactNode }) {
  const ref = useRef<ScrollView>(null);
  if (contentWidth <= width + 1) return <View>{children}</View>;
  return (
    <View style={{ gap: S.sm }}>
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        onContentSizeChange={() => ref.current?.scrollToEnd({ animated: false })}>
        <View style={{ width: contentWidth }}>{children}</View>
      </ScrollView>
      {hint ? <Txt v="tiny" style={{ fontSize: 12, lineHeight: 16 }}>{hint}</Txt> : null}
    </View>
  );
}
