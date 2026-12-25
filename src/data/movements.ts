// What kind of movement every lift is, and how hard it is on four joints. The suggestions
// (src/lib/suggest.ts) work from this table; the numbers themselves are never on screen.
//
// The loads are a judgement, not a measurement. They follow what the app says elsewhere: the "If it
// hurts" advice of each exercise (what it offers instead is easier on that joint), and the guide's
// "Your elbows" and "Lifts to skip for now" (a lift to skip is a 3 on a joint). The tests hold the
// table to both. Change a number here and every suggestion follows.

export type Joint = 'shoulder' | 'elbow' | 'lowerBack' | 'knee';

/** In the order used when two joints carry the same. */
export const JOINTS: readonly Joint[] = ['shoulder', 'elbow', 'lowerBack', 'knee'];

export const JOINT_NAME: Record<Joint, string> = {
  shoulder: 'shoulder',
  elbow: 'elbow',
  lowerBack: 'lower back',
  knee: 'knee',
};

/** 1 easy on the joint, 2 some load, 3 hard. A joint that isn't named carries nothing worth noting. */
export type JointLoad = 1 | 2 | 3;

/**
 * Kinds of movement. `noun` completes "Same kind of …". Kinds with the same `area` train the same part
 * of the body, so one can stand in for another when the muscle matches too: a fly for a press, but
 * not a shrug for a row, or a front raise for a side raise.
 */
export const PATTERNS = {
  press: { noun: 'press', area: 'chest' },
  dip: { noun: 'dip', area: 'chest' },
  fly: { noun: 'fly', area: 'chest' },
  overhead: { noun: 'overhead press', area: 'front shoulders' },
  frontRaise: { noun: 'front raise', area: 'front shoulders' },
  sideRaise: { noun: 'side raise', area: 'side shoulders' },
  rear: { noun: 'rear-shoulder pull', area: 'rear shoulders' },
  row: { noun: 'row', area: 'back' },
  pull: { noun: 'pull', area: 'back' },
  pullover: { noun: 'pullover', area: 'back' },
  shrug: { noun: 'shrug', area: 'traps' },
  curl: { noun: 'curl', area: 'biceps' },
  extension: { noun: 'triceps extension', area: 'triceps' },
  squat: { noun: 'squat', area: 'thighs' },
  lunge: { noun: 'lunge', area: 'thighs' },
  legExtension: { noun: 'leg extension', area: 'thighs' },
  hinge: { noun: 'hip hinge', area: 'hips' },
  hipThrust: { noun: 'hip thrust', area: 'hips' },
  legCurl: { noun: 'leg curl', area: 'hips' },
  abduction: { noun: 'hip abduction', area: 'side hips' },
  adduction: { noun: 'hip adduction', area: 'inner thighs' },
  calf: { noun: 'calf raise', area: 'calves' },
  hold: { noun: 'core hold', area: 'core' },
  crunch: { noun: 'crunch', area: 'core' },
  legRaise: { noun: 'leg raise', area: 'core' },
  twist: { noun: 'twist', area: 'core' },
  carry: { noun: 'carry', area: 'forearms' },
  wristCurl: { noun: 'wrist curl', area: 'forearms' },
  care: { noun: 'shoulder care', area: 'shoulder care' },
} as const satisfies Record<string, { noun: string; area: string }>;

export type Pattern = keyof typeof PATTERNS;

export interface Movement {
  pattern: Pattern;
  load: Partial<Record<Joint, JointLoad>>;
}

const move = (pattern: Pattern, load: Movement['load'] = {}): Movement => ({ pattern, load });

/** By exercise id. Warm-up drills and stretches aren't lifts and have none, like your own exercises. */
export const MOVEMENTS: Readonly<Record<string, Movement>> = {
  // Chest: presses. Dumbbells and machines let the shoulder find its own path, a fixed bar doesn't.
  incline: move('press', { shoulder: 2, elbow: 1 }),
  flatpress: move('press', { shoulder: 2, elbow: 1 }),
  dumbbell_bench_press: move('press', { shoulder: 2, elbow: 1 }),
  alt_inclinemachine: move('press', { shoulder: 1, elbow: 1 }),
  alt_machinepress: move('press', { shoulder: 1, elbow: 1 }),
  alt_floorpress: move('press', { shoulder: 1, elbow: 1 }),
  pushup: move('press', { shoulder: 1, elbow: 1 }),
  benchpress: move('press', { shoulder: 3, elbow: 2 }),
  incline_barbell_bench_press: move('press', { shoulder: 3, elbow: 2 }),
  decline_barbell_bench_press: move('press', { shoulder: 2, elbow: 2 }),
  smith_bench_press: move('press', { shoulder: 3, elbow: 2 }),
  close_grip_bench_press: move('press', { shoulder: 2, elbow: 2 }),
  // Dips.
  chest_dip: move('dip', { shoulder: 3, elbow: 2 }),
  triceps_dip: move('dip', { shoulder: 3, elbow: 2 }),
  bench_dip: move('dip', { shoulder: 3, elbow: 2 }),
  // Flys.
  cablefly: move('fly', { shoulder: 1 }),
  lowhighfly: move('fly', { shoulder: 2 }),
  alt_pecdeck: move('fly', { shoulder: 1 }),
  dumbbell_fly: move('fly', { shoulder: 3 }),
  incline_dumbbell_fly: move('fly', { shoulder: 3 }),

  // Shoulders.
  shoulderpress: move('overhead', { shoulder: 2, elbow: 1 }),
  machine_shoulder_press: move('overhead', { shoulder: 2, elbow: 1 }),
  arnold_press: move('overhead', { shoulder: 3, elbow: 1 }),
  barbell_overhead_press: move('overhead', { shoulder: 3, elbow: 2, lowerBack: 2 }),
  dumbbell_front_raise: move('frontRaise', { shoulder: 2 }),
  lateral: move('sideRaise', { shoulder: 2 }),
  single_arm_cable_lateral_raise: move('sideRaise', { shoulder: 1 }),
  barbell_upright_row: move('sideRaise', { shoulder: 3, elbow: 1 }),
  facepull: move('rear', { shoulder: 1 }),
  revpec: move('rear', { shoulder: 1 }),
  alt_bandfacepull: move('rear', { shoulder: 1 }),
  alt_reardeltfly: move('rear', { shoulder: 1 }),
  dumbbell_rear_delt_fly: move('rear', { shoulder: 1, lowerBack: 1 }),

  // Back. A hard grip is what the elbows notice, and neutral handles are kinder to them.
  csrow: move('row', { shoulder: 1, elbow: 2 }),
  alt_machinerow: move('row', { shoulder: 1, elbow: 1 }),
  inverted_row: move('row', { shoulder: 1, elbow: 2 }),
  cablerow: move('row', { shoulder: 1, elbow: 2, lowerBack: 1 }),
  alt_dbrow: move('row', { shoulder: 1, elbow: 2, lowerBack: 1 }),
  t_bar_row: move('row', { shoulder: 1, elbow: 2, lowerBack: 2 }),
  barbell_row: move('row', { shoulder: 1, elbow: 2, lowerBack: 3 }),
  pulldown: move('pull', { shoulder: 1, elbow: 1 }),
  latpulldown: move('pull', { shoulder: 1, elbow: 2 }),
  close_grip_lat_pulldown: move('pull', { shoulder: 1, elbow: 2 }),
  alt_assistedpullup: move('pull', { shoulder: 1, elbow: 1 }),
  pullup: move('pull', { shoulder: 2, elbow: 2 }),
  overhand_pull_up: move('pull', { shoulder: 2, elbow: 2 }),
  chin_up: move('pull', { shoulder: 2, elbow: 3 }),
  straight_arm_pulldown: move('pullover', { shoulder: 1 }),
  dumbbell_pullover: move('pullover', { shoulder: 2, elbow: 1 }),
  barbell_shrug: move('shrug', { elbow: 1 }),
  dumbbell_shrug: move('shrug', { elbow: 1 }),

  // Biceps. Palms facing each other is the easiest grip for sore elbows, a straight bar the hardest.
  hammer: move('curl', { elbow: 1 }),
  alt_ropecurl: move('curl', { elbow: 1 }),
  curl: move('curl', { elbow: 2 }),
  alt_cablecurl: move('curl', { elbow: 2 }),
  concentration_curl: move('curl', { elbow: 2 }),
  ez_bar_curl: move('curl', { elbow: 2 }),
  incline_dumbbell_curl: move('curl', { elbow: 2, shoulder: 1 }),
  barbell_curl: move('curl', { elbow: 3 }),
  preacher_curl: move('curl', { elbow: 3 }),

  // Triceps.
  pushdown: move('extension', { elbow: 1 }),
  alt_vbarpushdown: move('extension', { elbow: 2 }),
  triceps_kickback: move('extension', { elbow: 1 }),
  ohext: move('extension', { elbow: 2, shoulder: 2 }),
  dumbbell_overhead_triceps_extension: move('extension', { elbow: 2, shoulder: 2 }),
  ez_bar_skull_crusher: move('extension', { elbow: 3 }),

  // Forearms.
  wrist_curl: move('wristCurl', { elbow: 2 }),
  farmers_walk: move('carry', { elbow: 1, shoulder: 1, lowerBack: 1 }),

  // Thighs.
  legpress: move('squat', { knee: 2, lowerBack: 1 }),
  alt_gobletsquat: move('squat', { knee: 2, lowerBack: 1 }),
  hack_squat: move('squat', { knee: 2, lowerBack: 1 }),
  smith_squat: move('squat', { knee: 2, lowerBack: 2, shoulder: 1 }),
  front_squat: move('squat', { knee: 3, lowerBack: 2, shoulder: 1, elbow: 1 }),
  backsquat: move('squat', { knee: 3, lowerBack: 3, shoulder: 3, elbow: 2 }),
  bss: move('lunge', { knee: 3, lowerBack: 1 }),
  alt_reverselunge: move('lunge', { knee: 2, lowerBack: 1 }),
  step_up: move('lunge', { knee: 2, lowerBack: 1 }),
  walking_lunge: move('lunge', { knee: 3, lowerBack: 1 }),
  legext: move('legExtension', { knee: 3 }),
  hip_adduction: move('adduction'),

  // Hamstrings, glutes and the lower back. Dumbbells hang from the hands, which the elbows notice.
  rdl: move('hinge', { lowerBack: 2, elbow: 1 }),
  alt_backext: move('hinge', { lowerBack: 2 }),
  cable_pull_through: move('hinge', { lowerBack: 1 }),
  kettlebell_swing: move('hinge', { lowerBack: 2, elbow: 1, shoulder: 1 }),
  barbellrdl: move('hinge', { lowerBack: 3, elbow: 1 }),
  good_morning: move('hinge', { lowerBack: 3, shoulder: 2 }),
  conventional_deadlift: move('hinge', { lowerBack: 3, knee: 2, elbow: 1, shoulder: 1 }),
  rack_pull: move('hinge', { lowerBack: 3, elbow: 1, shoulder: 1 }),
  hip_thrust: move('hipThrust', { lowerBack: 1, knee: 1 }),
  weighted_glute_bridge: move('hipThrust', { lowerBack: 1, knee: 1 }),
  cable_kickback: move('hipThrust', { lowerBack: 1 }),
  legcurl: move('legCurl', { knee: 1 }),
  alt_lyinglegcurl: move('legCurl', { knee: 1 }),
  glute_ham_raise: move('legCurl', { knee: 2, lowerBack: 1 }),
  hip_abduction: move('abduction'),

  // Calves.
  calf: move('calf'),
  alt_lpcalf: move('calf'),
  seated_calf_raise: move('calf'),

  // Core.
  pallof: move('hold'),
  alt_deadbug: move('hold'),
  alt_sideplank: move('hold', { shoulder: 1 }),
  forearm_plank: move('hold', { shoulder: 1, lowerBack: 1 }),
  mountain_climber: move('hold', { shoulder: 1, lowerBack: 1 }),
  ab_wheel_rollout: move('hold', { shoulder: 2, lowerBack: 3 }),
  crunch: move('crunch', { lowerBack: 1 }),
  floor_crunch: move('crunch', { lowerBack: 1 }),
  bicycle_crunch: move('crunch', { lowerBack: 1 }),
  hanging_knee_raise: move('legRaise', { shoulder: 1, elbow: 1, lowerBack: 1 }),
  hanging_leg_raise: move('legRaise', { shoulder: 1, elbow: 1, lowerBack: 2 }),
  russian_twist: move('twist', { lowerBack: 2 }),

  // Shoulder care: light on purpose. The pull-apart also stands in for a rear-shoulder lift.
  c_er: move('care', { shoulder: 1 }),
  c_pullapart: move('rear', { shoulder: 1 }),
  c_scappush: move('care', { shoulder: 1 }),
  c_wallslide: move('care', { shoulder: 1 }),
  c_proney: move('care', { shoulder: 1 }),
  c_crossbody: move('care', { shoulder: 1 }),
  c_openbook: move('care'),
};
