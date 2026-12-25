# Hybrid

A workout tracker in the style of Hevy, built around the **Court-Ready Muscle** program: three gym sessions a week
around volleyball and basketball, with extra chest work and exercises that go easy on the shoulders and elbows. The
whole guide is inside the app: every routine, technique notes for each exercise, the 12-week plan, pain rules, warm-ups
and the food targets.

It runs on iPhone and Android. It's built with Expo (React Native + TypeScript) and keeps all your data on your phone.

<p>
  <img src="docs/screenshots/today.png" width="200" alt="Today screen: week of the plan, weekly schedule and today's session" />
  <img src="docs/screenshots/workout.png" width="200" alt="Logging a workout: last time, today's target and the next set" />
  <img src="docs/screenshots/swap.png" width="200" alt="Swapping an exercise: the best matches first, each with a reason" />
  <img src="docs/screenshots/end.png" width="200" alt="After the last set: extra sets for two muscles that are below plan this week" />
  <img src="docs/screenshots/routine.png" width="200" alt="Routine preview with targets and coaching cues" />
  <img src="docs/screenshots/exercise.png" width="200" alt="Exercise technique: setup, how to do it, what to avoid" />
  <img src="docs/screenshots/progress.png" width="200" alt="Progress: totals, most trained muscles and training days" />
  <img src="docs/screenshots/guide.png" width="200" alt="The training guide inside the app" />
</p>

## Get it on your phone

### iPhone: web app on your home screen (easiest)

1. Open **https://larrymijo.github.io/court-ready/** in Safari.
2. Tap **Share**, then **Add to Home Screen**.

It opens full screen like a normal app and works offline once it has loaded. Workouts are stored in the app on your
phone. Use **Settings → Export backup** now and then to save a copy to Files, in case you delete the app or clear
Safari's data. iPhones don't let web apps vibrate, so the rest timer plays a short sound instead. The screen stays on during a workout so
you can see the countdown.

> The web app is published by the Pages workflow once CI has passed. GitHub Pages has to be switched on once:
> **Settings → Pages → Build and deployment → Source: GitHub Actions**.

**Beta copy.** Changes can be tried first on a second copy of the app, published from the `beta` branch at
**https://larrymijo.github.io/court-ready/beta/**. Add it to the home screen the same way: it shows up as "Hybrid Beta" and
keeps its own data, so nothing you do there touches your real workouts. To test with real numbers, export a backup from
the main app and import it in the beta copy.

### Android: install the APK

On your Android phone, download
**[court-ready.apk](https://github.com/larrymijo/court-ready/releases/download/android-latest/court-ready.apk)** and open
it. Allow installing from your browser when Android asks. If Play Protect warns about an unknown app, choose
**Install anyway**: the APK is built by this repo's GitHub Actions and signed with a development key, not a Play Store key.

The APK is not rebuilt on every push: start the **CI** workflow by hand on `main` (Actions → CI → Run workflow) to
build a new one and replace that download. Installing a newer one over the old one keeps your data. The web app link
above works on Android too.

### Run it from the code with Expo Go (for developing)

You need [Node.js](https://nodejs.org) 20.19+ or 22+ on your computer and the **Expo Go** app on your phone
([App Store](https://apps.apple.com/app/expo-go/id982107779), [Google Play](https://play.google.com/store/apps/details?id=host.exp.exponent)).

```bash
git clone https://github.com/larrymijo/court-ready.git
cd court-ready
npm install
npx expo start
```

Scan the QR code with the iPhone camera (on Android, scan it from inside Expo Go). Your phone and computer must be on the
same Wi-Fi. If the phone can't connect (university networks like eduroam often block this), use
`npx expo start --tunnel`. The app reloads as soon as you save a file.

Expo Go loads the app from your computer, so it only works while `npx expo start` is running. For everyday use, install
the web app or the APK.

## What's inside

**Train**

- **Today:** where you are in the 12-week plan, your week (gym days around volleyball and basketball), today's session,
  this week's numbers and your daily targets. **Choose another day** starts any session, whatever today is.
- **Plan:** Upper A (chest focus), Lower + Core, Upper B and an optional Bonus session, each with sets, reps, effort
  (RIR), rest time and a coaching cue per exercise. Supersets are grouped. Any of them can be started from here.
- **12-week plan built in:** Learn (weeks 1–2: one set less, easy effort), Build (3–6), Deload (7), Push (8–11: an extra
  set on the main lifts), Deload (12), then it repeats. Targets adjust by themselves each week.
- **Game mode** for the Lower session when you have a match the next day: fewer sets, easier effort, no split squats.

**Log** (like Hevy)

- One exercise per screen, with last time next to today's target. The next set is filled in, so a set that goes as planned
  is one tap on "Log set". Supersets move on to the partner by themselves.
- A rest timer opens full screen when you log a set, with −15 s / +15 s / Skip. It plays a sound at the end, then counts
  up. A changed rest is remembered for that exercise, and the real rest is saved with the set.
- A target for every set, with the reason: a rep more, more weight at the top of the range, less after two short sessions
  or two weeks away. Deload weeks keep your weights.
- Warm-up sets worked out from your working weight and what you already trained that day, added with one tap, plus the
  8-minute warm-up checklist.
- A pain rating (0–10) for each exercise. At 4 or more it tells you to stop, lists what is easier on the joint that hurts
  and goes on with the next exercise.
- Swaps that say why: the three best matches first, how each one is like the exercise it replaces, and what you lifted
  last time. Sets logged before a swap stay with the exercise they were done on.
- After the last set, up to three short additions for muscles that would end the week below plan, such as what you left
  out on Monday. Not in a lighter week, and no extra leg work the day before a planned sport.
- Add exercises and notes, keep the screen on. A workout in progress survives closing the app.

**Learn and track**

- 117 exercises with how-to text, most with a photo loop, plus 28 warm-up drills and stretches, and your own exercises.
  Each exercise has its progress: estimated 1-rep max, top weight and volume over time, its records, and every session
  with effort, rest and pain.
- History of every workout (opened from Progress), with volume, duration and new personal records.
- A daily check-in on one sheet: weight, sleep, calories, protein and steps, with your own meals as one-tap buttons. Today
  shows the day against the plan's targets (fewer calories on a rest day, fewer steps on a sport day), and past days can be
  opened and changed.
- Progress, in five views over one period (this week, 4 or 12 weeks, this plan, all time). **Overview:** sessions, hard
  sets, volume and records next to the time before, and your training days week by week. **Muscles:** a body map of what
  you train most, and every muscle against the plan. **Lifts:** who got stronger, by percent, and all records. **Body:**
  the 7-day average weight and how fast it changes, your waist, averages of food, steps and sleep, and a weekly check-in
  that tells you whether to change your food. **Sports:** how often, how long and how hard you play, and your runs.
- The full guide in 18 short articles: how the plan works, your week, the 12 weeks, RIR, pain rules, shoulder and
  volleyball, elbows, why your chest lags, lifts to skip, warm-ups, technique, how to progress, recovery, food (2,100
  kcal, 165 g protein, 10,000 steps), tracking, when life gets in the way, swaps, and a cheat sheet.
- Settings: when your program started (move it a week back or forward), the rest timer, its sound, vibration, keeping the screen
  on, and backup export and import.

## Your data

Nothing leaves your phone: there's no account and no server. Everything is saved on the device (AsyncStorage on
iPhone and Android, browser storage in the web app). **Export backup** gives you a JSON file you can keep anywhere, and
**Import** restores it, also from one version of the app to another (for example from Expo Go to the APK).

Saved data and backup files carry a version number (`src/store/migrations.ts`). When an update changes how data is
saved, the app upgrades it the first time it opens, keeps a copy of the data from just before (Settings offers to go
back to it for 30 days), and still imports backups made by older versions. Today shows a reminder once workouts have
gone two weeks without being in a backup.

## Change the program

Everything the app shows comes from plain TypeScript files in `src/data/`:

| File | What's in it |
| --- | --- |
| `src/data/routines.ts` | The four sessions: exercises, sets, rep ranges, RIR, rest, cues, supersets |
| `src/data/exercises.ts` | Every exercise: muscles, equipment, weight step, technique text, swaps |
| `src/data/schedule.ts` | Which day is gym, sport or optional, and the daily food/step targets |
| `src/data/guide.ts` | The guide articles and warm-ups. `**bold**` and `[[slug-or-exercise-id\|link text]]` work in text |

The rules for the 12 weeks (sets per phase, deloads, game mode) are in `src/lib/program.ts`. Targets are
in `src/lib/progression.ts`.

## Development

```bash
npm start            # Expo dev server (press w for the web version)
npm run lint         # ESLint (expo lint)
npm run typecheck    # TypeScript
npm test             # Jest: program weeks, progression, stats, weekly check-in, data migrations
```

```
src/
  app/          Screens (Expo Router: every file is a route)
    (tabs)/     Today, Plan, Progress, Library (exercises and the guide)
    workout.tsx The live workout
  components/   UI pieces; workout/ holds the exercise page, rest timer, pain picker
  data/         The program and guide content
  lib/          Program weeks, progression, stats, dates, formatting (with tests)
  store/        App state (Zustand, saved to the device) and data migrations
scripts/        Turns the web export into an installable, offline web app
```

The app only uses modules that ship with Expo Go (AsyncStorage, SVG, haptics, keep-awake, icons), so it runs in Expo Go
without a custom build. `android/` and `ios/` aren't in the repo: Expo generates them from `app.json` when needed.

### CI

`.github/workflows/ci.yml` runs on pushes to `main` and `beta` and on pull requests:

1. **Lint, typecheck, test.**
2. **Web app (pull requests and manual runs):** `expo export --platform web` and `scripts/finish-web-build.mjs`, so a
   change that breaks the web build is caught before it is merged.
3. **Android APK (manual runs only):** `expo prebuild` and `./gradlew assembleRelease`. The APK is uploaded as a workflow
   artifact, and a run on `main` also publishes it as the `android-latest` release (the download link above).

`.github/workflows/pages.yml` publishes the site once CI has passed on `main` or `beta`. It builds the main app from
`main` and, when a `beta` branch exists, the beta copy into `beta/`, then deploys both to GitHub Pages.
`scripts/finish-web-build.mjs` adds the home-screen tags, an offline service worker and a 404 fallback for deep links to
each build.

### Other ways to build Android

- **EAS (Expo's cloud build):** `npx eas-cli@latest build -p android --profile preview` gives an installable APK
  (`eas.json` is set up; you need a free Expo account).
- **On your computer** (Android Studio and JDK 17):
  `npx expo prebuild -p android && cd android && ./gradlew assembleRelease`.
  The APK ends up in `android/app/build/outputs/apk/release/`.

A native iPhone build (instead of the web app or Expo Go) needs an Apple Developer account:
`npx eas-cli@latest build -p ios`.

---

General training guidance, not medical advice. Sharp pain, pain that keeps getting worse, numbness or pain at night
means see a doctor or physiotherapist.
