import { describe, expect, it } from '@jest/globals';

import { EXERCISES } from '@/data/exercises';
import { OTHER_NAMES, USUAL } from '@/data/searchWords';
import { buildSearchIndex, searchExercises, searchWords } from '@/lib/searchExercises';
import type { ExerciseDef } from '@/lib/types';

const lifts = EXERCISES.filter((e) => e.kind !== 'drill' && e.kind !== 'stretch');
const index = buildSearchIndex(lifts);
const ids = (query: string, n = 3) => searchExercises(index, query).exercises.slice(0, n).map((e) => e.id);

describe('the first result', () => {
  it.each([
    // The question that started this.
    ['biceps curl', 'curl'], ['bicep curl', 'curl'], ['bicep curls', 'curl'], ['Biceps  Curl ', 'curl'], ['curl', 'curl'], ['curls', 'curl'],
    ['hammer curls', 'hammer'], ['barbell curl', 'barbell_curl'], ['bb curl', 'barbell_curl'], ['cable curl', 'alt_cablecurl'], ['preacher', 'preacher_curl'],
    ['bench', 'benchpress'], ['bench press', 'benchpress'], ['benchpress', 'benchpress'], ['db bench', 'dumbbell_bench_press'], ['incline press', 'incline'],
    ['incline bench', 'incline_barbell_bench_press'], ['chest press', 'alt_machinepress'], ['chest fly', 'cablefly'], ['cable flys', 'cablefly'], ['pec fly', 'alt_pecdeck'],
    ['pec deck', 'alt_pecdeck'], ['push ups', 'pushup'], ['pushups', 'pushup'], ['press up', 'pushup'],
    ['squat', 'backsquat'], ['squats', 'backsquat'], ['squad', 'backsquat'], ['front squat', 'front_squat'], ['goblet', 'alt_gobletsquat'], ['bulgarian', 'bss'],
    ['leg press', 'legpress'], ['legpress', 'legpress'], ['leg curl', 'legcurl'], ['leg curls', 'legcurl'], ['hamstring curl', 'legcurl'], ['leg extension', 'legext'],
    ['quad extension', 'legext'], ['lunges', 'walking_lunge'], ['calf raises', 'calf'], ['calves', 'calf'], ['hip thrusts', 'hip_thrust'], ['glute bridge', 'weighted_glute_bridge'],
    ['deadlift', 'conventional_deadlift'], ['dead lift', 'conventional_deadlift'], ['deadlifts', 'conventional_deadlift'], ['rdl', 'barbellrdl'], ['romanian deadlift', 'barbellrdl'],
    ['db rdl', 'rdl'], ['stiff leg deadlift', 'barbellrdl'],
    ['pull ups', 'overhand_pull_up'], ['pullup', 'overhand_pull_up'], ['pull-up', 'overhand_pull_up'], ['neutral pull up', 'pullup'], ['chin ups', 'chin_up'], ['chinup', 'chin_up'], ['lat pulldown', 'latpulldown'], ['pull down', 'latpulldown'],
    ['lat pull', 'latpulldown'], ['rows', 'cablerow'], ['seated row', 'cablerow'], ['bent over row', 'barbell_row'], ['dumbbell row', 'alt_dbrow'], ['shrugs', 'barbell_shrug'],
    ['ohp', 'barbell_overhead_press'], ['overhead press', 'barbell_overhead_press'], ['military press', 'barbell_overhead_press'], ['shoulder press', 'shoulderpress'],
    ['lat raise', 'lateral'], ['side raise', 'lateral'], ['lateral raises', 'lateral'], ['front raise', 'dumbbell_front_raise'], ['face pulls', 'facepull'], ['facepull', 'facepull'],
    ['reverse fly', 'dumbbell_rear_delt_fly'], ['tricep pushdown', 'pushdown'], ['push down', 'pushdown'], ['triceps extension', 'ohext'], ['skullcrusher', 'ez_bar_skull_crusher'],
    ['skull crushers', 'ez_bar_skull_crusher'], ['dips', 'chest_dip'], ['triceps dips', 'triceps_dip'], ['kickback', 'triceps_kickback'],
    ['plank', 'forearm_plank'], ['sit ups', 'floor_crunch'], ['ab wheel', 'ab_wheel_rollout'], ['leg raise', 'hanging_leg_raise'], ['farmers walk', 'farmers_walk'],
    ['kb swing', 'kettlebell_swing'],
    // Typing errors.
    ['biseps curl', 'curl'], ['dumbell curl', 'curl'], ['shouder press', 'shoulderpress'], ['romainian deadlift', 'barbellrdl'], ['latteral raise', 'lateral'], ['sqaut', 'backsquat'],
    // Still typing.
    ['bic', 'curl'], ['ben', 'benchpress'], ['dumbbell cur', 'curl'], ['lat pulld', 'latpulldown'],
  ])('for "%s" is %s', (query, id) => {
    expect(ids(query)[0]).toBe(id);
  });
});

describe('the search', () => {
  it.each(lifts.map((e) => [e.name, e.id]))('finds "%s" first by its full name', (name, id) => {
    expect(ids(name)[0]).toBe(id);
  });

  it.each([['abs', 'core'], ['legs', 'quads'], ['arms', 'biceps'], ['glutes', 'glutes'], ['chest', 'chest'], ['back', 'back'], ['delts', 'shoulders']])(
    'takes "%s" for a muscle',
    (query, muscle) => {
      const found = searchExercises(index, query).exercises;
      expect(found[0].primary).toBe(muscle);
      expect(found.length).toBeGreaterThan(5);
    },
  );

  it('needs every word to match', () => {
    const found = searchExercises(index, 'dumbbell triceps');
    expect(found.closest).toBe(false);
    expect(found.exercises.map((e) => e.id)).toEqual(expect.arrayContaining(['dumbbell_overhead_triceps_extension', 'triceps_kickback']));
    expect(found.exercises.every((e) => e.equipment === 'dumbbell')).toBe(true);
  });

  it('shows the closest matches when no exercise has every word', () => {
    const { exercises, closest } = searchExercises(index, 'zercher squat');
    expect(closest).toBe(true);
    expect(exercises[0].id).toBe('backsquat');
    expect(searchExercises(index, 'xyzzy')).toEqual({ exercises: [], closest: true });
  });

  it('puts what the owner does first when two match equally well, and only then', () => {
    const mine = new Map([['cablerow', 0], ['csrow', 3], ['barbell_shrug', 3]]);
    expect(searchExercises(index, 'dumbbell row', mine).exercises.slice(0, 2).map((e) => e.id)).toContain('csrow');
    expect(searchExercises(index, 'biceps curl', mine).exercises[0].id).toBe('curl');
  });

  it('finds the owner’s own exercises', () => {
    const own: ExerciseDef = { ...lifts[0], id: 'custom_1', name: 'Landmine press', primary: 'shoulders', muscles: 'Shoulders', equipment: 'barbell', secondary: [] };
    expect(searchExercises(buildSearchIndex([...lifts, own]), 'landmine').exercises[0].id).toBe('custom_1');
  });

  it('finds stretches and drills in the Library, after the lifts', () => {
    const library = buildSearchIndex(EXERCISES);
    expect(searchExercises(library, 'calf').exercises[0].id).toBe('calf');
    expect(searchExercises(library, 'calf stretch').exercises[0].id).toBe('s_calf');
  });

  it('answers while typing', () => {
    const start = Date.now();
    for (let i = 0; i < 50; i++) searchExercises(index, 'dumbell shouder pres');
    expect((Date.now() - start) / 50).toBeLessThan(20);
  });
});

describe('the words of the search', () => {
  it('evens out how something is written', () => {
    expect(searchWords('Pull-Ups (45° back, Farmer’s)')).toEqual(['pull', 'up', '45', 'back', 'farmer']);
    expect(searchWords('Flyes flys flies presses calves crunches abs triceps')).toEqual(['fly', 'fly', 'fly', 'press', 'calf', 'crunch', 'abs', 'tricep']);
  });

  it('only name exercises that exist', () => {
    const known = new Set(EXERCISES.map((e) => e.id));
    expect([...Object.keys(OTHER_NAMES), ...USUAL].filter((id) => !known.has(id))).toEqual([]);
    expect(new Set(USUAL).size).toBe(USUAL.length);
  });
});
