import { describe, expect, it } from '@jest/globals';

import { EXERCISES, getExercise } from '@/data/exercises';
import { examplePlans } from '@/data/plan-templates';
import { COURT_READY_PLAN as PLAN } from '@/data/plan-templates/court-ready';
import { basketball, exercise, gym, sport, volleyball } from '@/lib/__fixtures__/training';
import { findExercise } from '@/lib/exerciseCatalog';
import { planPosition, prescribeItem } from '@/lib/plans';
import { lastSessions } from '@/lib/suggest';
import type { PhaseId, Plan, Workout, WorkoutExercise } from '@/lib/types';
import { additionMinutes, additionSuggestion, gapsText, gapsTitle, gapText, goalText, weekGaps, type Addition } from '@/lib/weekGaps';

/** The spaces that keep a part on one line read like any other here. */
const goal = (a: Addition) => goalText(a).replace(/\u00A0/g, ' ');

const START = '2026-10-12';
const MON = '2026-12-07';
const [TUE, WED, THU, FRI, SAT, SUN] = ['08', '09', '10', '11', '12', '13'].map((d) => `2026-12-${d}`);

/** A workout of the plan with every set the phase asks for, less the items left out. */
function planned(id: string, day: string, opts: { without?: string[]; phase?: PhaseId; plan?: Plan; extra?: Partial<Workout> } = {}): Workout {
  const plan = opts.plan ?? PLAN;
  const phase = opts.phase ?? 'push';
  const workout = plan.workouts.find((w) => w.id === id)!;
  const exercises = workout.items.filter((i) => !opts.without?.includes(i.exerciseId)).map((item): WorkoutExercise => {
    const { sets } = prescribeItem(item, getExercise(item.exerciseId), workout, { phase });
    return { ...exercise(item.exerciseId, Array.from({ length: sets }, () => [20, 10])), itemKey: item.key };
  });
  return gym(day, exercises, { planId: plan.id, sessionId: id, name: workout.name, phase, week: 9, ...opts.extra });
}

const ongoing = (w: Workout): Workout => ({ ...w, finishedAt: undefined });
/** The week before, so that the plan is known to be in use. */
const EARLIER = [planned('uppera', '2026-11-30')];

function gaps(active: Workout, workouts: Workout[], extra: { plan?: Plan | null; start?: string } = {}) {
  const last = lastSessions(workouts, findExercise);
  return weekGaps({
    active: ongoing(active),
    workouts,
    plan: extra.plan === null ? undefined : extra.plan ?? PLAN,
    state: { start: extra.start ?? START },
    find: findExercise,
    ctx: { catalog: EXERCISES, last, equipment: new Set() },
  });
}
const short = (g: { additions: Addition[] }) => g.additions.map((a) => [a.muscle, gapText(a), a.ex.id, a.target.sets, a.reason]);

describe('what the week is missing', () => {
  const cutShort = planned('uppera', MON, { without: ['curl', 'pushdown'] });

  it('offers on Saturday what Monday left out, as drawn', () => {
    const g = gaps(planned('upperb', SAT), [...EARLIER, cutShort, planned('lower', WED)]);
    expect(short(g)).toEqual([
      ['triceps', '7 of 9 hard sets', 'pushdown', 2, 'Left out of Upper A on Monday'],
      ['biceps', '9 of 11 hard sets', 'curl', 2, 'Left out of Upper A on Monday'],
    ]);
    expect(g.gymDaysLeft).toBe(0);
    expect(gapsTitle(g)).toBe('Two muscles are below plan this week');
    expect(gapsText(g)).toBe('No gym day is left to catch up. These four sets take about 8 minutes. Leaving them out is fine too.');
    expect(g.additions.map(goal)).toEqual(['2 × 10–15 · last time 20 kg × 10', '2 × 10–15 · last time 20 kg × 10']);
    // On its own it needs the rest of a straight set, not the short one inside the superset.
    expect(g.additions.map((a) => a.restSec)).toEqual([75, 75]);
    expect(additionSuggestion(g.additions[0])).toEqual({
      ex: getExercise('pushdown'), reason: 'Triceps: 7 of 9 hard sets this week', note: 'Last time 20 kg × 10',
    });
  });

  it('counts what is still planned', () => {
    // After a whole Upper A nothing is short, though most of the week is still to come.
    expect(gaps(planned('uppera', MON), EARLIER)).toEqual({ additions: [], short: 0, gymDaysLeft: 2 });
    const g = gaps(planned('lower', WED), [...EARLIER, cutShort]);
    expect(short(g).map((x) => x.slice(0, 3))).toEqual([['triceps', '7 of 9 hard sets', 'pushdown'], ['biceps', '9 of 11 hard sets', 'curl']]);
    expect(gapsText(g)).toMatch(/^The workouts still to come don’t make up for it\. /);
  });

  it('is quiet when the plan is done', () => {
    expect(gaps(planned('upperb', SAT), [...EARLIER, planned('uppera', MON), planned('lower', WED)]).additions).toEqual([]);
  });

  it('counts a swapped exercise as done, and extra work for the muscle too', () => {
    const swapped = planned('uppera', MON);
    swapped.exercises = swapped.exercises.map((e) => (e.exerciseId === 'curl' ? { ...e, exerciseId: 'alt_cablecurl' } : e));
    expect(gaps(planned('upperb', SAT), [...EARLIER, swapped, planned('lower', WED)]).additions).toEqual([]);
    const made = gym(THU, [exercise('alt_cablecurl', [[20, 12], [20, 12]]), exercise('pushdown', [[20, 12], [20, 12]])]);
    expect(gaps(planned('upperb', SAT), [...EARLIER, cutShort, planned('lower', WED), made]).additions).toEqual([]);
  });

  it('says how much of an exercise was done', () => {
    const half = planned('uppera', MON);
    // Four sets of each asked for.
    for (const e of half.exercises) if (['incline', 'csrow'].includes(e.exerciseId)) e.sets = e.sets.slice(0, 1);
    const g = gaps(planned('upperb', SAT), [...EARLIER, half, planned('lower', WED)]);
    expect(short(g)).toEqual([
      ['chest', '13 of 16 hard sets', 'incline', 3, '1 of 4 sets done on Monday'],
      ['back', '13 of 16 hard sets', 'csrow', 3, '1 of 4 sets done on Monday'],
    ]);
  });

  it('counts the sets that are still open in this workout', () => {
    const now = planned('upperb', SAT);
    for (const e of now.exercises) e.sets = e.sets.map((s) => ({ ...s, done: false, reps: null }));
    expect(gaps(now, [...EARLIER, planned('uppera', MON), planned('lower', WED)]).additions).toEqual([]);
  });

  it('offers a session that was left out, three exercises at most, and counts every muscle that is short', () => {
    const g = gaps(planned('upperb', SAT), [...EARLIER, planned('uppera', MON)]);
    expect(short(g)).toEqual([
      ['quads', '0 of 6 hard sets', 'legpress', 3, 'Lower + Core was left out on Wednesday'],
      ['hamstrings', '0 of 7 hard sets', 'rdl', 3, 'Lower + Core was left out on Wednesday'],
      ['calves', '0 of 3 hard sets', 'calf', 3, 'Lower + Core was left out on Wednesday'],
    ]);
    expect(gapsTitle(g)).toBe('Five muscles are below plan this week');
    expect(gapsText(g)).toContain('These nine sets take about ');
  });
});

describe('when nothing is offered', () => {
  const cutShort = planned('uppera', MON, { without: ['curl', 'pushdown'] });
  const before = [...EARLIER, cutShort, planned('lower', WED)];

  it('in a lighter week', () => {
    const light = [planned('uppera', '2026-11-23', { phase: 'deload', without: ['curl', 'pushdown'] }), planned('lower', '2026-11-25', { phase: 'deload' })];
    expect(gaps(planned('upperb', '2026-11-28', { phase: 'deload' }), light)).toEqual({ additions: [], short: 0, gymDaysLeft: 0 });
  });

  it('in game mode, without a plan, and in a week that follows another plan', () => {
    expect(gaps(planned('upperb', SAT, { extra: { gameMode: true } }), before).additions).toEqual([]);
    expect(gaps(planned('upperb', SAT), before, { plan: null }).additions).toEqual([]);
    const other = [gym(MON, [], { planId: 'definition', sessionId: 'x' })];
    expect(gaps(gym(SAT, [], { planId: 'definition', sessionId: 'y' }), other, { start: SAT }).additions).toEqual([]);
  });

  it('for the days before a plan was first used', () => {
    // Taken up on Wednesday: Monday’s workout was never asked for.
    expect(gaps(planned('upperb', SAT), [planned('lower', WED)], { start: MON }).additions).toEqual([]);
    // The same week a month later: now it was.
    expect(gaps(planned('upperb', SAT), [...EARLIER, planned('lower', WED)]).additions.length).toBe(3);
  });
});

describe('after pain', () => {
  const stop = (w: Workout, exerciseId: string, pain: number): Workout => ({
    ...w, exercises: w.exercises.map((e) => (e.exerciseId === exerciseId ? { ...e, pain, sets: e.sets.slice(0, 1) } : e)),
  });
  const muscles = (g: { additions: Addition[] }) => g.additions.map((a) => a.muscle);
  const lowerDone = planned('lower', WED);

  it('offers nothing for the muscles of an exercise that was stopped this week', () => {
    // A press on Monday: chest, shoulders and triceps. The biceps may still catch up.
    const monday = (pain: number) => stop(planned('uppera', MON, { without: ['curl', 'pushdown'] }), 'incline', pain);
    expect(muscles(gaps(planned('upperb', SAT), [...EARLIER, monday(5), lowerDone]))).toEqual(['biceps']);
    expect(muscles(gaps(planned('upperb', SAT), [...EARLIER, monday(3), lowerDone]))).toEqual(['triceps', 'chest', 'biceps']);
    expect(gapsTitle(gaps(planned('upperb', SAT), [...EARLIER, monday(5), lowerDone]))).toBe('Biceps are below plan this week');
  });

  it('knows the exercise that was stopped just now', () => {
    const before = [...EARLIER, planned('uppera', MON), lowerDone];
    expect(muscles(gaps(stop(planned('upperb', SAT), 'flatpress', 4), before))).toEqual([]);
    expect(muscles(gaps(stop(planned('upperb', SAT), 'flatpress', 3), before))).toEqual(['chest']);
  });

  it('starts over with a new week', () => {
    const lastWeek = stop(planned('uppera', '2026-11-30'), 'curl', 6);
    const g = gaps(planned('upperb', SAT), [lastWeek, planned('uppera', MON, { without: ['pushdown', 'curl'] }), lowerDone]);
    expect(muscles(g)).toEqual(['triceps', 'biceps']);
    // But not with the exercise that hurt.
    expect(g.additions[1].ex.id).not.toBe('curl');
  });
});

describe('leg work', () => {
  const upper = planned('uppera', MON);
  const legs = (g: { additions: Addition[] }) => g.additions.filter((a) => ['quads', 'hamstrings', 'glutes', 'calves'].includes(a.muscle)).length;

  it('is not offered the day before a planned sport, or on its day', () => {
    expect(legs(gaps(planned('upperb', THU), [...EARLIER, upper]))).toBe(0);
    expect(legs(gaps(planned('upperb', FRI), [...EARLIER, upper]))).toBe(0);
    expect(legs(gaps(planned('upperb', SAT), [...EARLIER, upper]))).toBeGreaterThan(0);
  });

  it('is offered again once the sport is done', () => {
    const early = sport(WED, 'basketball', basketball);
    expect(legs(gaps(planned('upperb', THU), [...EARLIER, upper, sport(TUE, 'volleyball', volleyball), early]))).toBeGreaterThan(0);
  });

  it('knows the sport on the Monday after a Sunday', () => {
    const plan: Plan = { ...PLAN, week: PLAN.week.map((d, i) => (i === 0 ? { ...d, sessions: [...d.sessions, { ref: { kind: 'sport', sessionId: 'volleyball' } }] } : d)) };
    const before = [...EARLIER, upper];
    expect(legs(gaps(planned('upperb', SUN), before))).toBeGreaterThan(0);
    expect(legs(gaps(planned('upperb', SUN), before, { plan }))).toBe(0);
  });
});

describe('which exercise', () => {
  const cutShort = (without: string[], pain?: string) => {
    const w = planned('uppera', MON, { without });
    const old = planned('uppera', '2026-11-30');
    for (const e of old.exercises) if (e.exerciseId === pain) e.pain = 4;
    return [old, w, planned('lower', WED)];
  };

  it('is not one that hurt last time', () => {
    const g = gaps(planned('upperb', SAT), cutShort(['curl', 'pushdown'], 'pushdown'));
    const triceps = g.additions.find((a) => a.muscle === 'triceps')!;
    expect(triceps.ex.id).not.toBe('pushdown');
    expect(triceps.ex.primary).toBe('triceps');
  });

  it('comes from the plan, then from the history, then from the Library', () => {
    // A plan of one workout: chest and triceps. The triceps work is left out, and only the plan’s other workout has some.
    const base = PLAN.workouts.find((w) => w.id === 'uppera')!;
    const item = (id: string, sets: number) => ({ key: id, exerciseId: id, sets, repsMin: 8, repsMax: 12, rir: '2', restSec: 100, cue: '' });
    const plan = (other: string[]): Plan => ({
      ...PLAN,
      cycle: undefined,
      sports: [],
      workouts: [
        { ...base, id: 'a', name: 'Push', items: [item('alt_pecdeck', 3), item('pushdown', 4)], groups: {} },
        { ...base, id: 'b', name: 'Spare', items: other.map((id) => item(id, 3)), groups: {} },
      ],
      week: PLAN.week.map((_, i) => ({ sessions: i === 0 || i === 5 ? [{ ref: { kind: 'gym' as const, workoutId: 'a' } }] : [] })),
    });
    const only = (day: string): Workout => gym(day, [{ ...exercise('alt_pecdeck', [[40, 10], [40, 10], [40, 10]]), itemKey: 'alt_pecdeck' }], { planId: 'court-ready', sessionId: 'a', name: 'Push' });
    const hurt = gym('2026-11-30', [exercise('pushdown', [[20, 10]], { pain: 5 })], { planId: 'court-ready', sessionId: 'a' });
    const known = gym('2026-12-02', [exercise('triceps_kickback', [[8, 12]])]);

    const fromPlan = gaps(only(SAT), [hurt, known, only(MON)], { plan: plan(['ohext']) });
    expect(short(fromPlan)).toEqual([['triceps', '0 of 8 hard sets', 'ohext', 3, 'From your Spare']]);
    const fromHistory = gaps(only(SAT), [hurt, known, only(MON)], { plan: plan([]) });
    expect(short(fromHistory)).toEqual([['triceps', '0 of 8 hard sets', 'triceps_kickback', 3, 'Not in your plan, last done 2 Dec']]);
    expect(goal(fromHistory.additions[0])).toBe('3 × 10–15 per side · last time 8 kg × 12');
    const [fresh] = gaps(only(SAT), [hurt, only(MON)], { plan: plan([]) }).additions;
    expect([fresh.ex.id, fresh.reason, fresh.note]).toEqual(['triceps_kickback', 'Trains the triceps, with dumbbells', 'New to you']);
  });
});

describe('in every plan, whatever was done or missed', () => {
  const MONDAY = '2026-12-07';
  const dayOf = (i: number) => `2026-12-${String(7 + i).padStart(2, '0')}`;

  it.each(examplePlans().map((p) => [p.name, p] as const))('%s', (_, plan) => {
    const start = plan.cycle ? START : '2026-11-16';
    const phase = planPosition(plan, { start }, MONDAY).phase;
    const sessions = plan.week.flatMap((d, i) => d.sessions.flatMap(({ ref, optional }) => (ref.kind === 'gym' && !optional ? [{ day: i, id: ref.workoutId }] : [])));
    const before = [planned(sessions[0].id, '2026-11-30', { plan, phase: 'build' })];
    let offered = 0;
    sessions.forEach((now, n) => {
      // Each session before it: done, done without its last two exercises, or missed.
      for (let pattern = 0; pattern < 3 ** n; pattern++) {
        const done = sessions.slice(0, n).flatMap((x, i) => {
          const how = Math.floor(pattern / 3 ** i) % 3;
          if (how === 2) return [];
          const items = plan.workouts.find((w) => w.id === x.id)!.items;
          return [planned(x.id, dayOf(x.day), { plan, phase, without: how === 1 ? items.slice(-2).map((y) => y.exerciseId) : [] })];
        });
        const active = planned(now.id, dayOf(now.day), { plan, phase });
        const g = gaps(active, [...before, ...done], { plan, start });
        offered += g.additions.length;
        expect(g.additions.length).toBeLessThanOrEqual(3);
        expect(g.short).toBeGreaterThanOrEqual(g.additions.length);
        expect(new Set(g.additions.map((a) => a.muscle)).size).toBe(g.additions.length);
        expect(new Set(g.additions.map((a) => a.ex.id)).size).toBe(g.additions.length);
        for (const a of g.additions) {
          expect(a.have).toBeLessThan(0.85 * a.planned);
          expect(a.planned - a.have).toBeGreaterThanOrEqual(2);
          expect(a.target.sets).toBeGreaterThanOrEqual(1);
          expect(a.target.sets).toBeLessThanOrEqual(3);
          expect(a.ex.primary).toBe(a.muscle);
          expect(active.exercises.some((e) => e.exerciseId === a.ex.id)).toBe(false);
          expect(a.reason).toMatch(/^(Left out of|From your|Not in your plan|Trains the|\d of \d sets done on)|was left out on/);
        }
        if (g.additions.length) expect(gapsText(g)).toMatch(/sets? takes? about \d+ minutes?\./);
        if (pattern === 0) expect(g.additions).toEqual([]);
      }
    });
    expect(offered).toBeGreaterThan(0);
  });
});

describe('the words', () => {
  const one = (muscle: Addition['muscle'], sets: number, restSec = 75): Addition => ({
    muscle, have: 2.5, planned: 6, ex: getExercise('curl'), target: { sets, repsMin: 10, repsMax: 15, rir: '2' }, restSec, reason: '', note: 'New to you',
  });

  it.each<[Addition['muscle'], string]>([
    ['triceps', 'Triceps are below plan this week'],
    ['back', 'Back is below plan this week'],
    ['core', 'Core is below plan this week'],
  ])('one muscle: %s', (muscle, title) => {
    expect(gapsTitle({ additions: [one(muscle, 2)], short: 1 })).toBe(title);
  });

  it('counts sets, minutes and halves', () => {
    expect(gapText(one('biceps', 2))).toBe('2.5 of 6 hard sets');
    expect(goal(one('biceps', 2))).toBe('2 × 10–15 · new to you');
    // One place to break the line.
    expect(goalText(one('biceps', 2)).split(' ').length).toBe(3);
    expect(additionMinutes([one('biceps', 2)])).toBe(4);
    expect(gapsText({ additions: [one('biceps', 1, 15)], short: 1, gymDaysLeft: 0 }))
      .toBe('No gym day is left to catch up. This set takes about 1 minute. Leaving it out is fine too.');
  });
});
