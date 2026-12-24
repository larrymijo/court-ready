import { View } from 'react-native';
import Svg, { Ellipse, G, Path, Rect } from 'react-native-svg';

import { shareStep, type TrainedMuscle } from '@/lib/statsMuscles';
import { C, SHADES } from '@/theme';

type Part = { d: string; muscle: TrainedMuscle | null };

// One half of each figure on a 200 × 404 drawing; the other half is its mirror image. Parts without a
// muscle (head, hands, hips, feet) keep the body whole.
const HANDS_AND_FEET: Part[] = [
  { muscle: null, d: 'M26 205C21 208 20 220 23 227C26 232 32 230 33 223C35 215 33 206 26 205Z' },
  { muscle: null, d: 'M73 378C65 382 59 390 61 395C67 399 82 398 86 392C88 385 85 377 81 376Z' },
];
const FRONT: Part[] = [
  ...HANDS_AND_FEET,
  { muscle: 'shoulders', d: 'M64 70C50 70 41 81 40 96C40 106 45 111 50 109C58 104 65 94 70 80C72 73 70 70 64 70Z' },
  { muscle: 'chest', d: 'M98 73C86 70 77 72 73 80C66 92 63 104 68 112C76 121 90 119 98 112Z' },
  { muscle: 'biceps', d: 'M50 113C41 117 35 131 35 146C36 154 43 155 47 149C53 139 57 126 58 114C56 109 53 111 50 113Z' },
  { muscle: 'forearms', d: 'M34 157C28 166 24 181 24 197C25 203 32 203 34 198C40 186 45 171 46 158C43 152 37 152 34 157Z' },
  { muscle: 'core', d: 'M70 121C73 124 78 124 81 123C80 138 80 154 80 168C75 166 71 158 71 148C70 139 69 129 70 121Z' },
  { muscle: 'quads', d: 'M73 183C64 199 62 230 66 262C68 275 79 280 86 272C92 255 93 226 90 203C86 193 79 186 73 183Z' },
  { muscle: 'adductors', d: 'M93 200C97 202 98 203 98 206C98 222 97 238 92 251C94 234 95 216 93 200Z' },
  { muscle: 'calves', d: 'M70 296C63 312 64 336 71 362C74 372 81 372 83 362C89 338 90 312 85 296C81 289 74 289 70 296Z' },
];
const BACK: Part[] = [
  ...HANDS_AND_FEET,
  { muscle: 'shoulders', d: 'M64 70C50 70 41 81 40 96C40 106 45 111 50 109C58 104 65 94 69 82C71 74 70 70 64 70Z' },
  { muscle: 'back', d: 'M74 82C67 92 64 104 68 116C73 132 84 146 98 152L98 109C90 99 82 90 74 82Z' },
  { muscle: 'back', d: 'M81 145C86 150 92 154 98 156L98 176C92 177 85 176 80 173C79 164 79 154 81 145Z' },
  { muscle: 'triceps', d: 'M50 113C41 117 35 131 35 146C36 154 43 155 47 149C53 139 57 126 58 114C56 109 53 111 50 113Z' },
  { muscle: 'forearms', d: 'M34 157C28 166 24 181 24 197C25 203 32 203 34 198C40 186 45 171 46 158C43 152 37 152 34 157Z' },
  { muscle: 'glutes', d: 'M98 181C87 177 75 182 71 194C68 208 77 219 89 217C95 216 98 212 98 206Z' },
  { muscle: 'hamstrings', d: 'M69 223C64 240 64 262 69 280C73 288 82 288 86 280C92 262 95 240 95 221C87 225 77 226 69 223Z' },
  { muscle: 'calves', d: 'M69 294C62 311 63 334 72 356C75 364 81 364 83 356C91 334 92 311 86 294C81 288 74 288 69 294Z' },
];
/** The upper back runs over the middle, so it is drawn once and whole. */
const TRAPS = 'M100 54C94 63 84 67 73 71C80 82 91 93 100 104C109 93 120 82 127 71C116 67 106 63 100 54Z';
const HIPS = 'M76 172C80 186 92 194 100 196C108 194 120 186 124 172C116 178 84 178 76 172Z';
/** Top and height of the rows of the abs. */
const ABS = [[121, 14], [138, 14], [155, 16]] as const;

/**
 * The front or the back of the body, every muscle in one of six greys by its share of the most
 * trained one. `label` says the same in words.
 */
export function BodyMap({ side, shares, width, label }: {
  side: 'front' | 'back';
  shares: Partial<Record<TrainedMuscle, number>>;
  width: number;
  label: string;
}) {
  const shade = (muscle: TrainedMuscle) => SHADES[shareStep(shares[muscle] ?? 0)];
  const half = (side === 'front' ? FRONT : BACK).map((p, i) => <Path key={i} d={p.d} fill={p.muscle ? shade(p.muscle) : C.control} />);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label}>
      <Svg width={width} height={(width * 404) / 200} viewBox="0 0 200 404">
        <Ellipse cx={100} cy={27} rx={16} ry={20} fill={C.control} />
        <Rect x={91} y={44} width={18} height={18} rx={7} fill={C.control} />
        {side === 'front' ? <Path d={HIPS} fill={C.control} /> : null}
        {half}
        <G transform="matrix(-1 0 0 1 200 0)">{half}</G>
        {side === 'back' ? <Path d={TRAPS} fill={shade('back')} /> : null}
        {side === 'front'
          ? ABS.flatMap(([y, h]) => [84, 101.5].map((x) => <Rect key={`${x}-${y}`} x={x} y={y} width={14.5} height={h} rx={5} fill={shade('core')} />))
          : null}
      </Svg>
    </View>
  );
}
