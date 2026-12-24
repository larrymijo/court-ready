import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { HourBars, RunChart, SessionBlocks, SportSwatch } from '@/components/charts/SportCharts';
import { CardHead, Note } from '@/components/progress/parts';
import type { ProgressData } from '@/components/progress/useProgressData';
import { Button, Card, EmptyState, Row, SectionTitle, Stat, StatTile, Txt } from '@/components/ui';
import { formatCount, formatWeight } from '@/lib/dayLog';
import { formatDuration, plural } from '@/lib/format';
import { recordKind } from '@/lib/plans';
import { dayText, periodSpan } from '@/lib/statsPeriod';
import { allSports, paceChange, paceClock, runs as runsOf, sportSessions, sportTotals, sportWeeks, type SportTotal } from '@/lib/statsSports';
import { sessionTotals, weekLabels } from '@/lib/statsWeeks';
import { C, S } from '@/theme';

const hours = (minutes: number) => formatDuration(minutes * 60_000);
/** Short enough for a tile: "45 min", "1.3 h", "27 h". */
const shortHours = (minutes: number) =>
  minutes < 60 ? `${Math.round(minutes)} min` : `${minutes < 600 ? formatWeight(minutes / 60) : Math.round(minutes / 60)} h`;

/** Progress, Sports: how often, how long and how hard, week by week, and the runs. */
export function SportsView({ data }: { data: ProgressData }) {
  const { period, workouts, weeks, comparison, today } = data;
  const sessions = useMemo(() => sportSessions(workouts, period), [workouts, period]);
  const sports = useMemo(() => sportTotals(sessions), [sessions]);
  const perWeek = useMemo(() => sportWeeks(sessions, weeks.map((w) => w.monday)), [sessions, weeks]);
  const runs = useMemo(() => runsOf(sessions), [sessions]);
  if (sessions.length === 0) {
    return (
      <>
        <EmptyState
          icon="tennisball-outline"
          title={workouts.some((w) => recordKind(w) === 'sport') ? `No sport ${periodSpan(period)}` : 'No sport yet'}
          body="Start a sport session from Today, or log one you played without the app."
        />
        <Button variant="secondary" icon="add" title="Log a past session" onPress={() => router.push('/log-sport')} />
      </>
    );
  }
  const total = allSports(sessions);
  const { planned, done } = sessionTotals(weeks);
  const labels = weekLabels(weeks, period);
  const first = runs[0];
  const last = runs[runs.length - 1];
  return (
    <>
      <Row gap={S.sm} align="stretch">
        <StatTile
          label="Sessions"
          value={String(total.sessions)}
          caption={comparison && planned.sport > 0 ? `${done.sport} of ${planned.sport}\nplanned` : `${formatWeight(total.sessions / period.weeks)}\na week`}
        />
        <StatTile
          label="Time"
          value={shortHours(total.minutes)}
          caption={period.weeks > 1 ? `${hours(total.minutes / period.weeks)}\na week` : undefined}
        />
        <StatTile label="Effort" value={total.effort === null ? '–' : formatWeight(total.effort)} caption={total.effort === null ? 'not rated' : 'average\nof 10'} />
        {total.km > 0 ? (
          <StatTile
            label="Distance"
            value={total.km < 99.5 ? `${total.km < 10 ? formatWeight(total.km) : Math.round(total.km)} km` : formatCount(total.km)}
            caption={total.km < 99.5 ? plural(runs.length, 'run') : `km in\n${plural(runs.length, 'run')}`}
          />
        ) : total.matches > 0 ? (
          <StatTile label="Matches" value={String(total.matches)} caption={`of ${total.sessions}`} />
        ) : null}
      </Row>

      {weeks.length > 1 ? (
        <>
          <Card>
            <CardHead title="Sessions per week" right={period.id === 'plan' ? 'week of the plan' : weeks.length <= 5 ? 'from Monday' : undefined} />
            <SessionBlocks weeks={perWeek} sports={sports} labels={labels} hint="Swipe to see earlier weeks." />
            <Row gap={S.lg} style={{ flexWrap: 'wrap', rowGap: S.xs }}>
              {sports.map((s) => (
                <Row key={s.sport} gap={6}>
                  <SportSwatch sport={s.sport} />
                  <Txt v="tiny" color={C.textMuted} style={{ fontSize: 12, lineHeight: 16 }}>{`${s.name} ${s.sessions}`}</Txt>
                </Row>
              ))}
            </Row>
          </Card>
          <Card>
            <CardHead title="Hours and effort" right="per week" />
            <HourBars weeks={perWeek} />
            <Note>Bars are hours. The number under a bar is that week’s average effort, 1 to 10.</Note>
          </Card>
        </>
      ) : null}

      {runs.length > 0 ? (
        <Card>
          <CardHead title="Running" />
          <Row gap={S.md} align="flex-start">
            <Stat value={`${paceClock(last.paceSec)} /km`} label="latest pace" />
            <Stat value={runs.length > 1 ? paceChange(first, last) : '–'} label={runs.length > 1 ? `than on ${dayText(first.day, today)}` : 'after the next run'} />
            <Stat value={`${formatWeight(Math.max(...runs.map((r) => r.km)))} km`} label="longest run" />
          </Row>
          {runs.length > 1 ? (
            <>
              <RunChart runs={runs} />
              <Note>The line is the pace, higher is faster. The bars are kilometres.</Note>
            </>
          ) : null}
        </Card>
      ) : null}

      <SectionTitle title="By sport" />
      <Card variant="list">
        {sports.map((s, i) => (
          <SportRow key={s.sport} sport={s} divider={i < sports.length - 1} />
        ))}
      </Card>
    </>
  );
}

function SportRow({ sport: s, divider }: { sport: SportTotal; divider: boolean }) {
  const count = plural(s.sessions, s.sport === 'running' ? 'run' : 'session');
  const more = [s.matches > 0 ? plural(s.matches, 'match', 'matches') : '', s.km > 0 ? `${formatWeight(s.km)} km` : ''].filter(Boolean);
  return (
    <View style={[styles.row, divider && styles.divider]} accessible accessibilityLabel={`${s.name}: ${[count, ...more, hours(s.minutes)].join(', ')}${s.effort === null ? '' : `, effort ${formatWeight(s.effort)}`}`}>
      <View style={styles.text}>
        <Txt style={{ fontWeight: '600' }}>{s.name}</Txt>
        <Txt v="small">{[count, ...more].join(' · ')}</Txt>
      </View>
      <View style={styles.end}>
        <Txt style={{ fontWeight: '600' }}>{hours(s.minutes)}</Txt>
        {s.effort === null ? null : <Note>effort {formatWeight(s.effort)}</Note>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 60, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: S.md },
  divider: { borderBottomWidth: 1, borderBottomColor: C.hairline },
  text: { flex: 1, gap: 2 },
  end: { alignItems: 'flex-end', gap: 2 },
});
