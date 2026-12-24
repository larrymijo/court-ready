import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Rect } from 'react-native-svg';

import { ChartText, columns, SideScroll, useChartWidth } from '@/components/charts/parts';
import { Txt } from '@/components/ui';
import { DAY_LONG } from '@/data/schedule';
import { parseISODate } from '@/lib/dates';
import { formatShortDate, plural } from '@/lib/format';
import type { DayMark, TrainingWeek } from '@/lib/statsWeeks';
import { C } from '@/theme';

const CELL = 14;

/**
 * One day: a white dot for gym, a ring for sport, a dot in a ring for both. A short line is a planned
 * session that wasn't done, a dark mark is one still to come. Drawn around (cx, cy).
 */
function Mark({ day, cx, cy, size = CELL }: { day: DayMark; cx: number; cy: number; size?: number }) {
  const r = size / 2;
  if (day.gym && day.sport) {
    return (
      <G>
        <Circle cx={cx} cy={cy} r={r - 1} fill="none" stroke={C.textMuted} strokeWidth={2} />
        <Circle cx={cx} cy={cy} r={r - 4} fill={C.text} />
      </G>
    );
  }
  if (day.gym) return <Circle cx={cx} cy={cy} r={r} fill={C.text} />;
  if (day.sport) return <Circle cx={cx} cy={cy} r={r - 1} fill="none" stroke={C.textMuted} strokeWidth={2} />;
  if (day.open.gym) return <Circle cx={cx} cy={cy} r={r} fill={C.outline} />;
  if (day.open.sport) return <Circle cx={cx} cy={cy} r={r - 1} fill="none" stroke={C.outline} strokeWidth={2} />;
  if (day.missed) return <Rect x={cx - 5} y={cy - 1} width={10} height={2} rx={1} fill={C.textFaint} />;
  return day.inside || day.ahead ? <Circle cx={cx} cy={cy} r={2} fill={C.outline} /> : null;
}

function dayWords(day: DayMark): string | null {
  if (day.gym && day.sport) return 'gym and sport';
  if (day.gym) return 'gym';
  if (day.sport) return 'sport';
  if (day.missed) return 'planned, not done';
  if (day.open.gym || day.open.sport) return 'planned';
  return null;
}

/** "Monday gym, Tuesday sport, Friday planned, not done". */
function weekWords(week: TrainingWeek): string {
  const days = week.days.flatMap((d, i) => {
    const words = dayWords(d);
    return words ? [`${DAY_LONG[i]} ${words}`] : [];
  });
  return days.length ? days.join(', ') : 'nothing';
}

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/**
 * One row per week, for up to five weeks: its Monday, the seven days, and how many planned sessions
 * were done. `plain` is the days alone.
 */
export function TrainingRows({ weeks, plain }: { weeks: TrainingWeek[]; plain?: boolean }) {
  return (
    <View style={{ gap: 2 }}>
      <View style={styles.row} aria-hidden>
        {plain ? null : <View style={styles.date} />}
        {LETTERS.map((l, i) => (
          <Txt key={i} v="tiny" style={styles.letter}>
            {l}
          </Txt>
        ))}
        {plain ? null : <View style={styles.count} />}
      </View>
      {weeks.map((w) => {
        const planned = w.planned.gym + w.planned.sport;
        const trained = w.trained.gym + w.trained.sport;
        const count = planned > 0 ? `${w.done.gym + w.done.sport} of ${planned}` : trained > 0 ? String(trained) : '';
        const monday = formatShortDate(parseISODate(w.monday).getTime());
        return (
          <View
            key={w.monday}
            style={styles.row}
            accessible
            accessibilityLabel={`Week of ${monday}${w.lighter ? ', a lighter week' : ''}: ${weekWords(w)}${planned > 0 ? `. ${count} planned sessions done` : ''}`}>
            {plain ? null : (
              <View style={styles.date}>
                <Txt v="tiny" style={styles.small}>{monday}</Txt>
                {w.lighter ? <Txt v="tiny">lighter</Txt> : null}
              </View>
            )}
            {w.days.map((d) => (
              <View key={d.date} style={styles.cell}>
                <Svg width={CELL} height={CELL}>
                  <Mark day={d} cx={CELL / 2} cy={CELL / 2} />
                </Svg>
              </View>
            ))}
            {plain ? null : <Txt v="tiny" color={C.textMuted} style={[styles.count, styles.small]}>{count}</Txt>}
          </View>
        );
      })}
    </View>
  );
}

const ROW = 24;
const LEFT = 26;
const EDGE = 10;

/** One column per week, Monday at the top. Many weeks scroll sideways and open at the latest. */
export function TrainingColumns({ weeks, labels, hint }: { weeks: TrainingWeek[]; labels: string[]; hint?: string }) {
  const { width, onLayout } = useChartWidth();
  const plot = Math.max(0, width - LEFT);
  const cols = columns(weeks.length, plot, EDGE);
  const bottom = 7 * ROW + 16;
  const height = bottom + (weeks.some((w) => w.lighter) ? 18 : 4);
  const done = weeks.reduce((n, w) => n + w.trained.gym + w.trained.sport, 0);
  return (
    <View
      onLayout={onLayout}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Gym and sport days of ${plural(weeks.length, 'week')}: ${plural(done, 'session')}`}
      style={[styles.columns, { minHeight: height }]}>
      {width > 0 ? (
        <>
          <Svg width={LEFT} height={height}>
            {LETTERS.map((l, i) => (
              <ChartText key={i} x={2} y={i * ROW + 16} fill={C.textFaint} fontWeight="600">
                {l}
              </ChartText>
            ))}
          </Svg>
          <View style={{ width: plot }}>
            <SideScroll width={plot} contentWidth={cols.width} hint={hint}>
              <Svg width={cols.width} height={height}>
                {weeks.map((w, i) => (
                  <G key={w.monday}>
                    {w.days.map((d, j) => (
                      <Mark key={d.date} day={d} cx={cols.x(i)} cy={j * ROW + 12} size={12} />
                    ))}
                    <ChartText
                      x={cols.x(i)}
                      y={bottom}
                      textAnchor="middle"
                      fill={i === weeks.length - 1 ? C.text : C.textFaint}
                      fontWeight={i === weeks.length - 1 ? '600' : '400'}>
                      {labels[i]}
                    </ChartText>
                    {w.lighter ? (
                      <ChartText x={Math.min(cols.x(i), cols.width - 16)} y={bottom + 14} fontSize={10} textAnchor="middle" fill={C.textFaint}>
                        lighter
                      </ChartText>
                    ) : null}
                  </G>
                ))}
              </Svg>
            </SideScroll>
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  date: { width: 56 },
  small: { fontSize: 12, lineHeight: 15 },
  letter: { flex: 1, textAlign: 'center', fontWeight: '600' },
  cell: { flex: 1, height: 32, alignItems: 'center', justifyContent: 'center' },
  count: { width: 44, textAlign: 'right' },
  columns: { flexDirection: 'row' },
});
