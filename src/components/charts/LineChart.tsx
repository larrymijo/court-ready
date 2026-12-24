import { View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { ChartText, useChartWidth } from '@/components/charts/parts';
import { isoFromTimestamp } from '@/lib/dates';
import { formatShortDate } from '@/lib/format';
import { dayText } from '@/lib/statsPeriod';
import { C } from '@/theme';

export interface ChartPoint {
  x: number;
  y: number;
  /** A filled mark, for a record. When any point has this set, only those are filled. */
  strong?: boolean;
  /** A grey mark, for a session that was light on purpose, with a word or two under it. */
  light?: boolean;
  note?: string;
}

/** With more points than this, only the filled marks are drawn: rings would hide the line. */
const MAX_RINGS = 40;

/**
 * Small line chart: time on x, one measure on y, labels at the extremes. The series is white. With
 * `dots`, the single measurements are drawn in grey under a line that is their average.
 */
export function LineChart({
  points,
  dots,
  height = 160,
  formatY = (v: number) => String(Math.round(v)),
  label,
}: {
  points: ChartPoint[];
  dots?: ChartPoint[];
  height?: number;
  formatY?: (v: number) => string;
  /** What the chart shows, in words, for a screen reader. */
  label?: string;
}) {
  const { width, onLayout } = useChartWidth();

  const padL = 8;
  const padR = 44;
  const padT = 14;
  const padB = 22;

  let content = null;
  if (width > 0 && points.length > 0) {
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const all = [...ys, ...(dots ?? []).map((p) => p.y)];
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    let minY = Math.min(...all);
    let maxY = Math.max(...all);
    if (minY === maxY) {
      minY -= 1;
      maxY += 1;
    }
    const spread = maxY - minY;
    minY -= spread * 0.1;
    maxY += spread * 0.1;
    const w = width - padL - padR;
    const h = height - padT - padB;
    const sx = (x: number) => padL + (maxX === minX ? w / 2 : ((x - minX) / (maxX - minX)) * w);
    const sy = (y: number) => padT + (1 - (y - minY) / (maxY - minY)) * h;
    const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
    const hi = Math.max(...ys);
    const lo = Math.min(...ys);
    const last = points[points.length - 1];
    const marked = points.some((p) => p.strong !== undefined);
    const filled = (p: ChartPoint) => (marked ? !!p.strong : p === last);
    const marks = dots ? [last] : points.length > MAX_RINGS ? points.filter(filled) : points;

    content = (
      <Svg width={width} height={height}>
        {[0, 0.5, 1].map((f) => (
          <Line key={f} x1={padL} x2={padL + w} y1={padT + f * h} y2={padT + f * h} stroke={C.track} strokeWidth={1} />
        ))}
        <ChartText x={padL + w + 8} y={sy(hi) + 4}>
          {formatY(hi)}
        </ChartText>
        {sy(lo) - sy(hi) >= 12 ? (
          <ChartText x={padL + w + 8} y={sy(lo) + 4}>
            {formatY(lo)}
          </ChartText>
        ) : null}
        {dots?.map((p, i) => <Circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={2} fill={C.textFaint} />)}
        {points.length > 1 ? (
          <Path d={d} stroke={C.text} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        ) : null}
        {marks.map((p, i) => (
          <Circle
            key={i}
            cx={sx(p.x)}
            cy={sy(p.y)}
            r={filled(p) ? 4.5 : 3}
            fill={filled(p) ? C.text : C.surface}
            stroke={p.light ? C.textFaint : C.text}
            strokeWidth={filled(p) ? 0 : 1.5}
          />
        ))}
        {points.map((p, i) => {
          if (!p.note) return null;
          // Under a dip, where the line isn't; over anything else.
          const dip = [points[i - 1], points[i + 1]].every((n) => !n || n.y >= p.y) && sy(p.y) <= padT + h - 16;
          return (
            <ChartText
              key={i}
              x={Math.min(Math.max(sx(p.x), padL + 16), padL + w - 16)}
              y={sy(p.y) + (dip ? 18 : -10)}
              textAnchor="middle"
              fill={C.textFaint}>
              {p.note}
            </ChartText>
          );
        })}
        <ChartText x={padL} y={height - 5} fill={C.textFaint}>
          {dayText(isoFromTimestamp(minX), isoFromTimestamp(maxX))}
        </ChartText>
        {maxX !== minX ? (
          <ChartText x={padL + w} y={height - 5} fill={C.textFaint} textAnchor="end">
            {formatShortDate(maxX)}
          </ChartText>
        ) : null}
      </Svg>
    );
  }

  return (
    <View
      onLayout={onLayout}
      accessible={!!label}
      accessibilityRole={label ? 'image' : undefined}
      accessibilityLabel={label}
      style={{ height, width: '100%' }}>
      {content}
    </View>
  );
}
