# Hybrid plan 2: polish

The plan in use since 28 Dec 2026. The first roadmap ([polish-plan.md](polish-plan.md)) is finished: phases 0 to 10 are live and phase 11 was dropped. That file stays as it is, because the code refers to its rules by phase and section.

**Status on 29 Dec 2026.** Steps 1 and 2 are live: version 1.2.0 is on `main` and on the beta copy. Step 3 is put off, so the app stays a web app for now; it stands as a to-do under [Later](#later). Steps 4 and 5 are open and start when the owner asks for them.

## What you asked for and where it lands

| You asked for | Step |
|---|---|
| Fix what the audit of 28 Dec found | 1, and 2 (add a past workout), 5 (photos). More room for data comes with 3 |
| A notification and a vibration when the rest is over while the app isn't on screen, and a widget on the locked iPhone | 3, later |
| A better exercise search | 1 |
| Add exercises to a workout that has started | 1 |
| An idle workout: ask after 1 hour, finish by itself after 3 | 1 |
| See the whole workout while logging, and a better looking timer | 2 |
| Warm-up sets before heavy lifts, scaled to the weight | 2 |
| Simpler screens with less text | 4 |

## The steps at a glance

| Step | What you get | Size | Needs | Changes saved data |
|---|---|---|---|---|
| 1. Safe and correct | Your data is protected, advice is right, search finds things, workouts can be added to and corrected | Large | | No |
| 2. The workout on one page | Every exercise and set in one list, a new timer, warm-up sets built in, past workouts | Large | | Yes, one setting |
| 4. Simpler screens | Fewer words and one clear action on every screen | Medium | 2 | No |
| 5. Photos | A photo loop for the exercises you do | Medium | | No |
| Later: 3. The rest timer on the lock screen | An iPhone app with a countdown on the locked phone, a notification and a vibration | Large | Put off on 29 Dec 2026. An Apple developer account | No, it moves with a backup |

One step is released at a time, each tried on the beta copy first.

## Step 1. Safe and correct

No new screens, so nothing had to be drawn.

**Your data**
- When a save fails, the app says so on every screen and offers a backup. Before, it said nothing.
- When saved data can't be read, or a screen breaks, you get a page that can save a copy of your data, go back to the last copy and try again. Before, the screen stayed black.
- A damaged record is repaired when the app opens, so it can't break other screens.
- Import, "Delete all data" and going back to a copy keep a copy of what was there before.
- The backup reminder comes after 7 days instead of 14.
- The browser is asked to protect the app's storage. Two open tabs no longer overwrite each other.
- Questions have buttons that say what they do ("Discard Upper A") instead of the browser's OK and Cancel.

**While you train**
- "Add exercise" is in the header of a workout, on every page, and in each exercise's menu.
- One hour without a set: the app asks whether to finish. Three hours: it finishes the workout by itself, at the time of your last set. A workout without a single set is removed. Sport sessions are left alone, because a match has no sets to tell by.
- A weight that is far from last time is asked about before it is saved.
- A set of a finished workout can be changed or deleted. Records are worked out again.

**Search**
- The best match comes first: "biceps curl" shows the dumbbell curl. Plurals, short forms (RDL, OHP, DB), other names (skullcrusher, military press) and typing errors work.
- What is in your plan and what you did before comes first when two match equally well.
- What the search doesn't find can be created from there, with the name filled in.

**Advice**
- The same exercise with another rep range in another workout is judged by its own range.
- One missed week no longer lowers the weight. Three weeks without the lift does.
- More weight only after every planned set reached the top of the range. Lighter weeks don't count for that.
- "Next time" at the end of a workout is what the app will really ask for, lighter weeks included.
- Food advice needs three weigh-ins a week, and says to eat less only after three flat weeks, as the guide does.

**On the iPhone's home screen** (1.1.1)
- The text at the top is sharp again, and the tabs reach the bottom. iOS 26 blurred the top of the app and left an empty band below it.
- An icon added from now on has a solid status bar. Icons that are there already are helped too, and don't have to be added again.

**Under the hood**
- A browser test opens every screen, logs a workout and reloads, before anything is published.
- Two unused libraries are gone, a third of the code, and the safe security updates are in: 31 warnings down to 16, none critical.
- Screen readers hear whether something is selected, ticked or open.
- Settings shows which build the phone runs.

Done when: every point has a test, and the audit's experiments (full storage, unreadable data, damaged record, wrong import, a typed 220 kg) end well.

## Step 2. The workout on one page

Drawn on the canvas, row "Plan 2 · the workout on one page", agreed on 28 Dec 2026 and built after it.

**The page**
- **One list.** Every exercise with all its sets. The exercise you are doing is open, finished ones fold to one line, the next ones show their sets. Tap any of them to open it. A superset opens as one, and its sets alternate.
- **One tap to log.** The button at the bottom logs the next set as planned. The circle of any set does too.
- **Every set can be changed.** A set still to come opens when you tap it. A done one opens in a small sheet and stays done, so the reps in reserve can be added after logging.
- **The set to do now stays in view.** The list moves along with it, also after you scrolled ahead.
- **The warm-up checklist** is the first line and **the cool-down** the last. After the last set, the short additions for muscles below plan stand there too.
- **Add exercise** is at the end of the list and in the header, always. Swap, add a set, move and remove are in the exercise's menu, with pain and notes. The target, the cue and the photo are behind a tap on its name.
- **An empty workout** opens with the search and what you do often. One tap adds an exercise, with its sets and weight filled in.

**The timer** takes the button's place while you rest, so the list stays in view. A white field empties as the time passes. Tap it for the whole screen, which works the same way and can be read from the floor; a setting opens it like that every time. At zero the button is back and says how long the rest is over. The whole screen says "Go" and shows the next set. The timer and the button share one place, so a hurried tap does no harm: just after the rest ended it still means the timer and logs nothing, and a double tap on Log doesn't lengthen the rest.

**Warm-up sets** stand in one row above the first set, already filled in, and follow the working weight when you change it. They come before the first heavy lift of a muscle. The heavier the lift, the more steps:

| Working weight | Warm-up sets |
|---|---|
| Barbell, up to 40 kg | bar × 10 |
| Barbell, up to 60 kg | bar × 10 · 70% × 5 |
| Barbell, up to 100 kg | bar × 10 · 50% × 6 · 70% × 4 · 85% × 2 |
| Barbell, over 100 kg | bar × 10 · 40% × 6 · 60% × 4 · 75% × 3 · 90% × 1 |
| Dumbbells, machines, cables | 50% × 10 · 70% × 5 · 85% × 2 |
| The next heavy lift for another muscle | 60% × 6 · 80% × 3 |

Weights are rounded to what the equipment has. The rest after a warm-up set is one minute. Warm-up sets never count as hard sets. "Skip" removes them, and the exercise's menu brings them back.

**Before and after**
- **A past workout** is added from the history, in the same list, without a timer. It starts with the planned workout that is most likely missing, at your usual time: tick what you did, change what was different. It is compared with what came before it, counts in its own week, and is marked as added later.
- **A finished workout** opens in the same list to correct it: exercises and sets can be added too. Records are worked out again.

**Saved data** goes to version 9. The upgrade changes one thing: the rest timer no longer opens on the whole screen by itself. Everything else stays as it was.

Done when: you can train a whole session, supersets and an added exercise included, without leaving the page.

## Step 4. Simpler screens

Words you see before scrolling, measured with a year of made-up training:

| Screen | Now | Aim |
|---|---|---|
| Exercise page | 134 | 60 |
| Progress, Overview | 125 | 60 |
| Settings | 122 | 60 |
| Plan page | 114 | 60 |
| Progress, Body | 112 | 60 |
| Plan | 104 | 60 |
| Today | 103 | 50 |
| Progress, Lifts | 96 | 60 |

Rules:
1. One main action per screen, in thumb reach.
2. No sentence that repeats what the screen already shows.
3. Help only where a number can't be understood without it, behind an (i) or in the guide.
4. What is rarely used goes into a menu or further down.
5. The same thing has the same name everywhere.

Each screen is drawn before and after, in two batches: Today, Plan and the exercise page first; Progress, Settings and the rest second.

Done when: every screen is at or under its aim, and nothing you use has become harder to find.

## Step 5. Photos

Three of the 28 exercises in Court-Ready have a photo loop, and 16 of all 145. Photos need to show the right technique and have a licence that allows reuse. The order: Court-Ready first, then the two other examples, then what you train most.

Done when: every exercise in the plans you use has a loop, or a note why there is no good one.

## Later

### To do: step 3, the rest timer on the lock screen

Put off by the owner on 29 Dec 2026. Until then the rest timer rings while the app is open, and the screen stays on during a workout.

**The decision that comes first.** A web app on an iPhone can't do this by itself. iOS stops it when it isn't on screen, and it has no scheduled notifications, no vibration and nothing on the lock screen. There are two ways:

| | A. An iPhone app (recommended) | B. The web app with a small server |
|---|---|---|
| Countdown on the lock screen and in the Dynamic Island | Yes | No |
| Notification when the rest is over | Yes, made on the phone | Yes, sent over the internet |
| Vibration on the locked phone | Yes, as the iPhone is set | Yes, as the iPhone is set |
| Works without internet in the gym | Yes | No |
| Nothing leaves your phone | Stays true | The server learns when you rest |
| Room for your data | Plenty | About 5 MB, as now |
| Cost | Apple Developer Program, about $99 a year | Free or nearly |

**A in short.** The app is the same code. It is built in Expo's cloud from a Windows PC, no Mac needed, and needs iOS 16.4 or later. The web app stays for Android and computers. Your data moves over once with a backup.

Its work: a build profile for the iPhone in `eas.json`; the countdown with `expo-widgets`; the notification with `expo-notifications`, planned when a rest starts and taken back when it is skipped; haptics with `expo-haptics`; a guided move of the data; a trial next to the web app before you switch.

**B in short.** When a set is logged, the app tells the server when the rest ends. At zero the server sends a notification with the next set, which also shows on the locked phone. The phone must be online at both moments. Apple delivers the notification: that normally takes seconds, but there are reports of [late](https://developer.apple.com/forums/thread/823102) and [lost](https://bugs.webkit.org/show_bug.cgi?id=319865) ones. The server knows when you rest and the text of the notification, not your training.

Done when, for A: with the phone locked in your pocket, the rest counts down on the lock screen and the phone vibrates at zero, in airplane mode too.

### Not scheduled

- Steps, weight and sleep from Apple Health, and sport sessions from a watch. Possible once there is an iPhone app.
- Help when a lift is stuck for weeks.
- Sharing a plan as a file or link. Light theme. Photos for your own exercises.
- The bigger update of Expo (SDK 58), which clears the rest of the security warnings.

## How the work runs

- New screens are drawn on the [design canvas](https://claude.ai/artifact/2C6G8CAQJLNT8wrDwTv3LU) and agreed before they are built.
- Every step passes `npm run lint`, `npm run typecheck`, `npm test` and `npm run test:browser`, and a check against [design.md](design.md) at 393 × 852, the owner's iPhone.
- A step goes to `beta` first, then to `main` after you have trained with it. Neither is pushed without your OK.
- Export a backup before a release. Afterwards the CI and Pages runs are checked and the published app is opened.
- A change to the shape of saved data follows section 11 of the [first roadmap](polish-plan.md): a tested upgrade, old fields kept for a release, a rehearsal on the beta copy. The names listed there never change.
