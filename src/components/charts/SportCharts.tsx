import { View } from 'react-native';
import Svg, { Circle, G, Polyline, Rect } from 'react-native-svg';

import { ChartText, columns, SideScroll, useChartWidth } from '@/components/charts/parts';
import { plural } from '@/lib/format';
import { formatWeight } from '@/lib/dayLog';
import { dayText } from '@/lib/statsPeriod';
import { paceClock, type Run, type SportTotal, type SportWeek } from '@/lib/statsSports';
import { C, SHADES } from '@/theme';

const BAR = 20;
const EDGE = BAR / 2;

/** Each sport keeps its own look, whatever else is on the chart: white, grey, outlined, outlined with a dot. */
function Block({ sport, x, y, width, height }: { sport: string; x: number; y: number; width: number; height: number }) {
  const rx = Math.min(4, height / 4);
  if (sport === 'volleyball') return <Rect x={x} y={y} width={width} height={height} rx={rx} fill={C.text} />;
  if (sport === 'basketball') return <Rect x={x} y={y} width={width} height={height} rx={rx} fill={C.mid} />;
  if (sport !== 'running' && sport !== 'football') return <Rect x={x} y={y} width={width} height={height} rx={rx} fill={C.outline} />;
  return (
    <G>
      <Rect x={x + 0.75} y={y + 0.75} width={width - 1.5} height={height - 1.5} rx={rx} fill="none" stroke={C.textMuted} strokeWidth={1.5} />
      {sport === 'football' ? <Circle cx={x + width / 2} cy={y + height / 2} r={Math.min(3, height / 4)} fill={C.textMuted} /> : null}
    </G>
  );
}

/** The same look as in the chart, next to a sport's name. */
export function SportSwatch({ sport }: { sport: string }) {
  return (
    <Svg width={10} height={10} aria-hidden>
      <Block sport={sport} x={0} y={0} width={10} height={10} />
    </Svg>
  );
}

function WeekLabel({ x, y, text, now }: { x: number; y: number; text: string; now: boolean }) {
  return (
    <ChartText x={x} y={y} textAnchor="middle" fill={now ? C.text : C.textFaint} fontWeight={now ? '600' : '400'}>
      {text}
    </ChartText>
  );
}

/** Sessions per week as stacked blocks, one block a session. `sports` gives the order from the bottom up. */
export function SessionBlocks({ weeks, sports, labels, hint }: { weeks: SportWeek[]; sports: SportTotal[]; labels: string[]; hint?: string }) {
  const { width, onLayout } = useChartWidth();
  const cols = columns(weeks.length, width, EDGE);
  const total = (w: SportWeek) => Object.values(w.counts).reduce((a, b) => a + b, 0);
  const most = Math.max(3, ...weeks.map(total));
  const step = Math.min(26, 130 / most);
  const plot = most * step + 4;
  const height = plot + 22;
  return (
    <View
      onLayout={onLayout}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Sport sessions per week, oldest first: ${weeks.map(total).join(', ')}`}
      style={{ minHeight: height }}>
      {width > 0 ? (
        <SideScroll width={width} contentWidth={cols.width} hint={hint}>
          <Svg width={cols.width} height={height}>
            {weeks.map((w, i) => {
              let at = 0;
              return (
                <G key={w.monday}>
                  {sports.flatMap(({ sport }) =>
                    Array.from({ length: w.counts[sport] ?? 0 }, () => {
                      at++;
                      return <Block key={at} sport={sport} x={cols.x(i) - BAR / 2} y={plot - at * step} width={BAR} height={step - 3} />;
                    }),
                  )}
                  <WeekLabel x={cols.x(i)} y={plot + 16} text={labels[i]} now={i === weeks.length - 1} />
                </G>
              );
            })}
          </Svg>
        </SideScroll>
      ) : null}
    </View>
  );
}

/** Hours per week as bars with their number on top, and that week's average effort underneath. */
export function HourBars({ weeks }: { weeks: SportWeek[] }) {
  const { width, onLayout } = useChartWidth();
  const cols = columns(weeks.length, width, EDGE);
  const most = Math.max(60, ...weeks.map((w) => w.minutes));
  const plot = 88;
  return (
    <View
      onLayout={onLayout}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Hours of sport per week, oldest first: ${weeks.map((w) => formatWeight(w.minutes / 60)).join(', ')}`}
      style={{ height: plot + 22 }}>
      {width > 0 ? (
        <SideScroll width={width} contentWidth={cols.width}>
          <Svg width={cols.width} height={plot + 22}>
            {weeks.map((w, i) => {
              const h = (w.minutes / most) * (plot - 18);
              return (
                <G key={w.monday}>
                  {w.minutes > 0 ? (
                    <>
                      <Rect x={cols.x(i) - BAR / 2} y={plot - h} width={BAR} height={h} rx={Math.min(4, h / 2)} fill={C.text} />
                      <ChartText x={cols.x(i)} y={plot - h - 5} textAnchor="middle">
                        {formatWeight(w.minutes / 60)}
                      </ChartText>
                    </>
                  ) : (
                    <Rect x={cols.x(i) - BAR / 2} y={plot - 2} width={BAR} height={2} rx={1} fill={C.track} />
                  )}
                  {w.effort !== null ? (
                    <ChartText x={cols.x(i)} y={plot + 17} fontSize={12} fontWeight="600" fill={C.text} textAnchor="middle">
                      {formatWeight(w.effort)}
                    </ChartText>
                  ) : null}
                </G>
              );
            })}
          </Svg>
        </SideScroll>
      ) : null}
    </View>
  );
}

const PACE = 64;
const KM = 48;

/** Every run: the pace as a line, higher is faster, and the kilometres as bars under it. */
export function RunChart({ runs }: { runs: Run[] }) {
  const { width, onLayout } = useChartWidth();
  const cols = columns(runs.length, width, 18);
  const paces = runs.map((r) => r.paceSec);
  const fast = Math.min(...paces);
  const range = Math.max(...paces) - fast;
  const y = (sec: number) => (range === 0 ? PACE / 2 : 18 + ((PACE - 26) * (sec - fast)) / range);
  const longest = Math.max(...runs.map((r) => r.km));
  const base = PACE + 18 + KM;
  const height = base + 22;
  const last = runs.length - 1;
  return (
    <View
      onLayout={onLayout}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${plural(runs.length, 'run')}, oldest first: ${runs.map((r) => `${formatWeight(r.km)} km at ${paceClock(r.paceSec)}`).join(', ')}`}
      style={{ height }}>
      {width > 0 ? (
        <SideScroll width={width} contentWidth={cols.width}>
          <Svg width={cols.width} height={height}>
            {runs.length > 1 ? (
              <Polyline
                points={runs.map((r, i) => `${cols.x(i).toFixed(1)},${y(r.paceSec).toFixed(1)}`).join(' ')}
                fill="none"
                stroke={C.text}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}
            {runs.map((r, i) => {
              const h = (r.km / longest) * KM;
              return (
                <G key={r.id}>
                  <Circle cx={cols.x(i)} cy={y(r.paceSec)} r={i === last ? 4.5 : 3} fill={i === last ? C.text : C.surface} stroke={C.text} strokeWidth={i === last ? 0 : 1.5} />
                  {i === 0 || i === last ? (
                    <ChartText x={cols.x(i)} y={y(r.paceSec) - 9} textAnchor="middle">
                      {paceClock(r.paceSec)}
                    </ChartText>
                  ) : null}
                  <Rect x={cols.x(i) - 9} y={base - h} width={18} height={h} rx={Math.min(4, h / 2)} fill={SHADES[2]} />
                  <ChartText x={cols.x(i)} y={base - h - 5} textAnchor="middle">
                    {formatWeight(r.km)}
                  </ChartText>
                </G>
              );
            })}
            <ChartText x={cols.x(0) - (runs.length === 1 ? 0 : 9)} y={height - 5} textAnchor={runs.length === 1 ? 'middle' : 'start'} fill={C.textFaint}>
              {dayText(runs[0].day, runs[last].day)}
            </ChartText>
            {runs.length > 1 ? (
              <ChartText x={cols.x(last) + 9} y={height - 5} textAnchor="end" fill={C.textFaint}>
                {dayText(runs[last].day, runs[last].day)}
              </ChartText>
            ) : null}
          </Svg>
        </SideScroll>
      ) : null}
    </View>
  );
}
