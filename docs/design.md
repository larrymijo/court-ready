# Hybrid design system

Monochrome, iPhone first. The screens are drawn on the [Court-Ready Monochrome canvas](https://claude.ai/artifact/2C6G8CAQJLNT8wrDwTv3LU); this file is their written form, so the build does not depend on opening it. The plan that applies it is in [plan.md](plan.md).

**Colour**

| Token | Value | Used for |
|---|---|---|
| `bg` | `#000000` | Screen background |
| `surface` | `#111111` | Cards |
| `control` | `#1C1C1C` | Inputs, steppers, chips, secondary buttons |
| `track` | `#2A2A2A` | Progress tracks, selected segment |
| `hairline` | `#222222` | Dividers inside cards |
| `outline` | `#3A3A3A` | Outlined buttons, empty check circles |
| `mid` | `#7A7A7A` | A second kind of bar next to a white one |
| `text` | `#FAFAFA` | Primary text, primary button fill, done marks |
| `textMuted` | `#B3B3B3` | Secondary text |
| `textFaint` | `#8C8C8C` | Labels, captions (passes 4.5:1 on `bg`, `surface` and `control`) |
| `onAccent` | `#000000` | Text on white |
| `danger` | `#FF453A` | Pain 4+ and delete only |

The body map has six greys, from no sets to the muscle trained most: `#232323`, `#3A3A3A`, `#646464`, `#969696`, `#C8C8C8`, `#FAFAFA`.

**Type:** system font (SF Pro on iPhone), tabular numbers everywhere.

| Style | Size / line / weight |
|---|---|
| Screen title | 32 / 38 / 700, tracking -0.02em |
| Hero | 28 / 32 / 700 |
| Section heading | 22 / 26 / 700 |
| Button, bar title | 17 / 600 |
| Row title | 16 / 600 |
| Body | 15 / 20 |
| Secondary | 13 / 18 |
| Label | 12 / 600, uppercase, tracking +0.08em |
| Smallest | 11 |

**Shape and spacing:** screen gutter 20. Card padding 16 (hero card 20). Radius 24 hero card, 20 card, 16 primary button, 14 control, 12 small button, pill for chips. No shadows, no borders on cards.

**The top of the screen:** a screen leaves the safe-area inset free and nothing else; the app makes that inset right for an iPhone's home screen (`src/lib/homeScreen.ts`). An icon added since version 1.1.1 starts below a solid status bar. An older one is drawn behind it: a black strip covers the status bar, and 30 more points stay free, because iOS 26 blurs them. Nothing may cover that strip, a full-screen white timer included.

**Touch:** every target at least 44 px. Primary button 56 px tall, pinned to the bottom with the safe-area inset; 72 px in a workout, as tall as the timer that takes its place. Stepper buttons 44 px. Under 350 px of width, weight and reps stand below each other. The web app ignores `hitSlop`, so the area that takes the tap must itself measure 44 px.

**Meaning without colour**

| Meaning | Shown as |
|---|---|
| Done | White filled circle with a black check |
| Selected, today | White fill with black text |
| Suggested, not entered yet | Grey number |
| Gym day, sport day | Filled dot, ring; a dot in a ring for both |
| Planned: not done, still to come | Short line; dark dot or ring |
| Warm-up set | A small box in one row, the next one with a white edge; once all are done, a line with an outlined "W" badge |
| The exercise and the set to do now | White badge |
| Reps in reserve that today doesn't ask for | Grey number |
| Time left to rest | A white field that empties, the words on it black |
| Suggested exercise | Two lines under its name: why, then a fainter one with your history |
| Added, not done yet | Grey part of the bar next to the white one |
| Superset partner | Outlined exercise badge ("5a"); a straight set's badge is filled |
| Record | Small outlined tag; on a chart a filled mark among rings |
| Below plan, above plan | Small outlined tag; the plan's number is a notch on the bar |
| Phase | Text label, no colour |
| Good, careful, stop (guide notes and tables) | A small icon before the text; red only for pain 4+ |
| Link in text | Underlined |
| Up or down | Sign and number, never red or green |
| Chart series | White line or bar; grey for reference, targets, sessions that were light on purpose, and the single measurements behind an average |
| Sports on a chart | Always the same: volleyball white, basketball grey, running outlined, football outlined with a dot |

**A workout is one list** (`src/components/workout/`). The same lines are used while training, for a past workout and for a finished one.

| Line | Looks like |
|---|---|
| Still to come | Number in a grey badge, name, weight, and a grey box with the reps of every set |
| Open | A card on `surface`. Its sets are lines of 46 px; the set to do now has steppers for weight and reps, and the reps in reserve |
| Done | A white check, the name in `textMuted` and its sets: 48 px |
| Done, in a past or finished workout | As still to come, with white boxes |

One card is open at a time, and a superset opens as one. The list moves by itself only when another exercise opens or the set to do now is out of view. The first line is the warm-up, the last lines are "Add exercise", what the week is missing, and the cool-down. What a line can't show stands behind a tap on the name (target, cue, photo) or in its menu.

**The rest** takes the place of the button at the bottom, so the list stays in view. A tap shows it on the whole screen, where the field empties from top to bottom. The words are drawn twice, white on black and black on white, and only the lower copy has buttons. At zero the button is back, with the time since then as its second line; the whole screen says "Go".

**Charts:** few columns stand in equal slots, more reach from edge to edge, and past about 13 weeks they scroll sideways, open at the latest and say so underneath. Numbers stand on the chart only where they are read: the ends of a line, the top of a bar. Every chart says what it shows to a screen reader.

**Navigation:** four tabs: Today, Plan, Progress, Library. History opens from the clock button on Progress. The guide and the exercise list live in Library. Settings stays behind the icon on Today.
