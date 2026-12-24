import Svg, { Circle, Polyline, Rect } from 'react-native-svg';

import { C, SHADES } from '@/theme';

/** The shape of a development, without numbers: they stand next to it. The dot is now. `strong` is for a large one. */
export function Sparkline({ values, width = 64, height = 28, strong }: { values: number[]; width?: number; height?: number; strong?: boolean }) {
  if (values.length < 2) return null;
  const pad = strong ? 6 : 4;
  const lo = Math.min(...values);
  const range = Math.max(...values) - lo;
  const x = (i: number) => pad + ((width - 2 * pad) * i) / (values.length - 1);
  const y = (v: number) => (range === 0 ? height / 2 : pad + (height - 2 * pad) * (1 - (v - lo) / range));
  const last = values.length - 1;
  return (
    <Svg width={width} height={height} aria-hidden>
      <Polyline
        points={values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}
        fill="none"
        stroke={strong ? C.text : C.textMuted}
        strokeWidth={strong ? 2 : 1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx={x(last)} cy={y(values[last])} r={strong ? 4 : 2.75} fill={C.text} />
    </Svg>
  );
}

/** A few bars from the same zero, the last one bright. A bar of nothing stays visible as a line. */
export function MiniBars({ values, width = 40, height = 20 }: { values: number[]; width?: number; height?: number }) {
  const bar = 7;
  const gap = values.length > 1 ? (width - values.length * bar) / (values.length - 1) : 0;
  const most = Math.max(...values, 0) || 1;
  return (
    <Svg width={width} height={height} aria-hidden>
      {values.map((v, i) => {
        const h = Math.max(2, (v / most) * height);
        return (
          <Rect key={i} x={i * (bar + gap)} y={height - h} width={bar} height={h} rx={2} fill={i === values.length - 1 ? C.text : SHADES[2]} />
        );
      })}
    </Svg>
  );
}
