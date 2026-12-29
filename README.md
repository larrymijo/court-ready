# Hybrid

**An app to log and track your workouts.** Plan your week, log your sets in the gym and see how you get stronger. It
also supports some sports: volleyball, basketball, football and running count in the same week as your gym days.

- It fills in every set from what you did last time, and says why.
- It runs on iPhone, Android and the computer, and works without internet.
- There is no account, and your data stays on your own device.

**[Open Hybrid](https://larrymijo.github.io/court-ready/)** · [Add it to your home screen](#add-it-to-your-home-screen)

**Updates are based on your feedback.** Is something missing, or does something not work?
[Open an issue](https://github.com/larrymijo/court-ready/issues/new) and say what you would change. You need a free
GitHub account for that.

<p>
  <img src="docs/screenshots/today.png" width="160" alt="Today: week of the plan, the week's days and today's session" />
  <img src="docs/screenshots/workout.png" width="160" alt="A workout on one page: warm-up sets, the set to do now and every exercise still to come" />
  <img src="docs/screenshots/timer.png" width="160" alt="The rest timer in the place of the Log button, with what comes next" />
  <img src="docs/screenshots/progress.png" width="160" alt="Progress: totals, most trained muscles and training days" />
</p>

## Add it to your home screen

Hybrid isn't in an app store. Open it once in your browser and add it to your home screen. From then on it opens full
screen like any other app, also without internet.

**iPhone**

1. Open https://larrymijo.github.io/court-ready/ in **Safari** or **Chrome**.
2. Tap the **Share** button <img src="docs/icons/share.svg" height="18" align="top" alt="" />, the square with an arrow
   pointing up. In Chrome it's next to the address. In Safari it's at the bottom, or behind the **•••** button.
3. Tap **View More**, then **Add to Home Screen**. On an older iPhone, scroll down to find it.
4. If you see the switch **Open as Web App**, leave it on. Tap **Add**.

**Android**

1. Open https://larrymijo.github.io/court-ready/ in **Chrome**.
2. Tap **⋮** at the top right.
3. Tap **Add to Home screen**, then **Install**.

**Do this before you log your first workout,** and open Hybrid from your home screen from then on. On an iPhone the app
on the home screen keeps its own data, apart from the browser. In a browser tab your workouts are also less safe: Safari
can delete what a website saved when you haven't opened it for a week.

**Back up now and then.** Your workouts are stored in the app on your phone, so they go when you delete it. **Settings →
Export backup** saves a file you can keep anywhere. Today reminds you a week after the first workout that isn't in one.

**iPhones limit web apps.** They can't vibrate or show a notification while the phone is locked, so the rest timer plays
a short sound, and the screen stays on during a workout.

## What's inside

<p>
  <img src="docs/screenshots/routine.png" width="160" alt="A workout of the plan with targets and coaching cues" />
  <img src="docs/screenshots/swap.png" width="160" alt="Swapping an exercise: the best matches first, each with a reason" />
  <img src="docs/screenshots/end.png" width="160" alt="After the last set: an extra exercise for a muscle that is below plan this week, and the cool-down" />
  <img src="docs/screenshots/exercise.png" width="160" alt="Exercise technique: setup, how to do it, what to avoid" />
  <img src="docs/screenshots/guide.png" width="160" alt="The training guide inside the app" />
</p>

**Plan**

- Three example plans to start from, or your own: **Court-Ready** (three gym days around volleyball and basketball, 12
  weeks), **Muscle Mass Building** and **Definition**.
- Every plan can be changed in the app: days, workouts, supersets, sets, reps, effort, rest, sports, lighter weeks and
  daily targets.
- Phases adjust the sets and effort of each week by themselves, lighter weeks included.

**Train**

- The whole workout stands on one page: what is done, the set to do now and everything still to come. The next set is
  filled in, so a set that goes as planned is one tap.
- Every target comes with its reason: a rep more, more weight once every set reached the top of the range, less after
  two sessions under it or three weeks away.
- An exercise that two workouts train in different rep ranges has a weight for each.
- Warm-up sets before heavy lifts, worked out from your working weight, with more steps for a heavier barbell.
- A rest timer in the place of the Log button, or on the whole screen to read it from the floor. It remembers a changed
  rest for each exercise.
- A pain rating for each exercise. At 4 or more it says to stop and lists what is easier on the joint that hurts.
- Swaps that say why, and after the last set up to three short additions for muscles that would end the week below plan.
- Add any exercise at any time. The search knows plurals, short forms (RDL, OHP), other names and typing errors.
- A workout survives closing the app. After an hour without a set it asks whether to finish, after three it finishes
  by itself.
- Volleyball, basketball, football and running sessions, with their own warm-ups, time, effort and distance.

**Look back**

- Every workout with its volume, duration and records. Sets and exercises can be corrected, added and deleted
  afterwards, and a workout you did without the app can be entered later.
- A daily check-in on one sheet: weight, sleep, calories, protein and steps, with your own meals as one-tap buttons.
- Progress in five views over one period: overview, muscles (a body map, and every muscle against the plan), lifts,
  body and sports.

**Learn**

- 117 exercises with how-to text, 28 warm-up drills and stretches, and your own exercises.
- A training guide in 18 short articles, from effort and pain rules to food.

## Your data

Nothing leaves your phone: there is no account and no server. Everything is saved on the device (browser storage in the
web app).

- When a save fails, the app says so and offers a backup.
- An update, an import and "Delete all data" first keep a copy of what you had. Settings can go back to it for 30 days.
- Data that can't be read is set aside, never deleted, and a damaged record is repaired when the app opens.
- Saved data and backup files carry a version number (`src/store/migrations.ts`). The app upgrades older data when it
  opens, and imports backups made by older versions.

## Development

Hybrid is built with Expo (React Native and TypeScript). You need [Node.js](https://nodejs.org) 22.13 or newer.

```bash
npm install
npm start              # Expo dev server; press w for the web version
npm run lint           # ESLint
npm run typecheck      # TypeScript
npm test               # Jest: plans, targets, stats, search, saving and data upgrades
npm run build:web      # the web app as it is published, into dist/
npm run test:browser   # opens that build in a browser: every screen, a workout, a reload, broken data
```

The first browser test needs a browser once: `npx playwright install chromium`.

The app also runs in **Expo Go** ([App Store](https://apps.apple.com/app/expo-go/id982107779),
[Google Play](https://play.google.com/store/apps/details?id=host.exp.exponent)): run `npx expo start` and scan the QR
code. If the phone can't reach the computer, use `npx expo start --tunnel`.

```
src/
  app/          Screens (Expo Router: every file is a route)
    (tabs)/     Today, Plan, Progress, Library (exercises, sports and the guide)
    workout.tsx The workout in progress, or one entered afterwards
    plans/      Plans and the plan editor
  components/   UI pieces
  data/         Exercises, example plans, search words, checklists and the guide
  lib/          Plans, targets, stats, search, dates and formatting, with tests
  store/        App state (Zustand, saved on the device), upgrades, copies and repair
e2e/            Browser tests for the built web app
scripts/        Turns the web export into an installable, offline web app
docs/           The plan (plan.md) and the design system (design.md)
```

| To change | Edit |
| --- | --- |
| An exercise: muscles, equipment, weight step, technique text | `src/data/exercises/` |
| Words the search should understand | `src/data/searchWords.ts` |
| The example plans | `src/data/plan-templates/`, and for Court-Ready `src/data/routines.ts` and `src/data/schedule.ts` |
| The guide. `**bold**` and `[[slug-or-exercise-id\|link text]]` work in text | `src/data/guide.ts` |
| How the next target is worked out | `src/lib/progression.ts` |

The example plans are copied into your data when the app first opens, so a change to these files doesn't change a plan
you already have. Change that one in the app.

### How it is published

`.github/workflows/ci.yml` runs on every push to `main` and `beta` and on pull requests: lint, types and unit tests, and
next to them the browser tests on a fresh build. `.github/workflows/pages.yml` publishes only after all of it has passed:

- `main` at https://larrymijo.github.io/court-ready/
- `beta` at https://larrymijo.github.io/court-ready/beta/, a second copy named "Hybrid Beta" with its own data, for
  trying changes. Import a backup there to test with real numbers.

GitHub Pages has to be switched on once: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

### Phone apps

`android/` and `ios/` aren't in the repository: Expo generates them from `app.json`.

- **Android:** `npx eas-cli@latest build -p android --profile preview` gives an installable APK (needs a free Expo
  account), and so does starting the CI workflow by hand (Actions → CI → Run workflow). The APK under Releases is an old
  build; the web app is always current.
- **iPhone:** `npx eas-cli@latest build -p ios` needs an Apple Developer account.

---

General training guidance, not medical advice. Sharp pain, pain that keeps getting worse, numbness or pain at night
means see a doctor or physiotherapist.
