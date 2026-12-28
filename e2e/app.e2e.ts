import { expect, test } from '@playwright/test';

import { trainedFor } from './data';
import { button, dialog, errorsOf, heading, install, press, saved, startUpperA } from './helpers';

const data = trainedFor(12);
const gym = data.state.workouts.find((w) => w.kind !== 'sport')!;
const sport = data.state.workouts.find((w) => w.kind === 'sport')!;

test.describe('every screen opens', () => {
  const screens = [
    '', 'plan', 'progress', 'progress?view=muscles', 'progress?view=lifts', 'progress?view=body', 'progress?view=sports', 'library', 'settings', 'history',
    `history/${gym.id}`, `history/${sport.id}`, 'exercise/incline', 'exercise/legpress', 'exercise/new', 'exercises', 'plans', 'plans/court-ready',
    'plans/court-ready/uppera', 'plans/new', 'check-in', 'meals', 'log-sport', 'guide/pain', 'guide/food', 'checklists/upper', 'sports/volleyball', 'workout',
  ];
  for (const path of screens) {
    test(path || 'today', async ({ page }) => {
      const errors = errorsOf(page);
      await install(page, data);
      await page.goto(path);
      await expect(heading(page).or(page.getByText('No workout in progress'))).toBeVisible();
      await expect(page.getByText('This page broke')).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  }

  test('with nothing logged yet', async ({ page }) => {
    const errors = errorsOf(page);
    for (const path of ['', 'plan', 'progress', 'library', 'settings', 'history']) {
      await page.goto(path);
      await expect(heading(page).or(page.getByText('No workouts yet')).first()).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
});

test.describe('a workout', () => {
  test('is logged, survives a reload and ends in the history', async ({ page }) => {
    const errors = errorsOf(page);
    await install(page, data);
    await startUpperA(page);
    await press(page, /^Log set 1/);
    await press(page, 'Skip rest');
    await press(page, /^Log set 2/);
    await page.reload();
    await expect(page.getByRole('button', { name: /2 of \d+ sets/ })).toBeVisible();
    const { active } = (await saved(page)).state;
    expect(active!.exercises[0].sets.filter((s) => s.done)).toHaveLength(2);

    await press(page, 'Skip rest');
    await button(page, 'Finish').click();
    await dialog(page).getByRole('button', { name: 'Finish workout' }).click();
    await button(page, 'Skip the cool-down and finish').click();
    await expect(page.getByText('Workout complete')).toBeVisible();
    const after = (await saved(page)).state;
    expect(after.active).toBeNull();
    expect(after.workouts).toHaveLength(data.state.workouts.length + 1);
    expect(errors).toEqual([]);
  });

  test('can start empty, and takes more exercises while logging', async ({ page }) => {
    await install(page, data);
    await page.goto('plan');
    await button(page, 'Start an empty workout').click();
    await button(page, 'Add exercise').last().click();
    await page.getByRole('textbox', { name: 'Search exercises' }).fill('leg press');
    await button(page, /^Leg press or hack squat/).click();
    await button(page, 'Add 1 exercise').click();
    await press(page, 'Start: Leg press or hack squat');
    await press(page, /^Log set 1/);
    await press(page, 'Skip rest');

    await button(page, 'Add exercise').click();
    await page.getByRole('textbox', { name: 'Search exercises' }).fill('face pull');
    await button(page, /^Face pull/).click();
    await button(page, 'Add 1 exercise').click();
    await expect(button(page, 'Next: Face pull')).toBeVisible();
    expect((await saved(page)).state.active!.exercises.map((e) => e.exerciseId)).toEqual(['legpress', 'facepull']);
  });

  test('asks about a weight that looks like a slip of the finger', async ({ page }) => {
    await install(page, data);
    await startUpperA(page);
    await page.getByRole('textbox', { name: /^Weight/ }).fill('220');
    await press(page, /^Log set 1 · 220 kg/);
    await expect(page.getByRole('heading', { name: '220 kg?' })).toBeVisible();
    await button(page, 'Change it').click();
    expect((await saved(page)).state.active!.exercises[0].sets[0].done).toBe(false);
    await press(page, /^Log set 1 · 220 kg/);
    await button(page, 'Log 220 kg').click();
    await expect(button(page, 'Skip rest')).toBeVisible();
  });

  test('is not thrown away by a hurried tap when another one is started', async ({ page }) => {
    await install(page, data);
    await startUpperA(page);
    await press(page, /^Log set 1/);
    await page.goto('plan');
    await button(page, 'Start an empty workout').click();
    await expect(page.getByRole('heading', { name: 'Upper A is still open' })).toBeVisible();
    await dialog(page).getByRole('button', { name: 'Resume Upper A' }).click();
    await expect(page).toHaveURL(/workout$/);
    expect((await saved(page)).state.active!.name).toBe('Upper A');
  });
});

test.describe('a workout nobody is doing any more', () => {
  test('is asked about after an hour', async ({ page }) => {
    await page.clock.install({ time: new Date() });
    await install(page, data);
    await startUpperA(page);
    await press(page, /^Log set 1/);
    await page.clock.fastForward('58:00');
    await expect(page.getByText('Still training?')).toHaveCount(0);
    await page.clock.fastForward('04:00');
    await expect(page.getByRole('heading', { name: 'Still training?' })).toBeVisible();
    await button(page, 'Keep training').click();
    await page.clock.fastForward('30:00');
    await expect(page.getByText('Still training?')).toHaveCount(0);
    expect((await saved(page)).state.active).not.toBeNull();
  });

  test('is finished after three hours, also when nobody answered the question', async ({ page }) => {
    await page.clock.install({ time: new Date() });
    await install(page, data);
    await startUpperA(page);
    await press(page, /^Log set 1/);
    await page.clock.fastForward('01:02:00');
    await expect(page.getByRole('heading', { name: 'Still training?' })).toBeVisible();
    await page.clock.fastForward('02:00:00');
    await expect(page.getByRole('heading', { name: 'Upper A was finished for you' })).toBeVisible();
    expect((await saved(page)).state.active).toBeNull();
    await button(page, 'OK').click();
    await expect(dialog(page)).toHaveCount(0);
  });

  test('is finished after three hours, at the time of its last set', async ({ page }) => {
    await page.clock.install({ time: new Date() });
    await install(page, data);
    await startUpperA(page);
    await press(page, /^Log set 1/);
    const doneAt = (await saved(page)).state.active!.exercises[0].sets[0].doneAt!;
    // The phone was away: the app is opened again hours later.
    await page.clock.setSystemTime(new Date(doneAt + 5 * 3_600_000));
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Upper A was finished for you' })).toBeVisible();
    const { active, workouts } = (await saved(page)).state;
    expect(active).toBeNull();
    expect(workouts[0]).toMatchObject({ name: 'Upper A', finishedAt: doneAt });
    await button(page, 'See the workout').click();
    await expect(page).toHaveURL(new RegExp(`history/${workouts[0].id}`));
  });
});

test.describe('the history', () => {
  test('lets a wrong set be corrected, and its record goes', async ({ page }) => {
    const wrong = structuredClone(data);
    const w = wrong.state.workouts.find((x) => x.sessionId === 'uppera')!;
    w.exercises[0].sets[0].weight = 220;
    w.prs = [{ exerciseId: 'incline', kind: 'weight', value: 220, weight: 220, reps: 8 }];
    await install(page, wrong);
    await page.goto(`history/${w.id}`);
    await expect(page.getByText('Heaviest weight: 220 kg × ')).toBeVisible();
    await button(page, 'Correct a set').click();
    await button(page, /^Change set 1 of Low-incline dumbbell press: 220 kg/).click();
    await page.getByRole('textbox', { name: 'Weight in kg' }).fill('22');
    await button(page, 'Save').click();
    await expect(page.getByText('Heaviest weight: 220 kg × ')).toHaveCount(0);
    await expect(button(page, /^Change set 1 of Low-incline dumbbell press: 22 kg/)).toBeVisible();
    expect((await saved(page)).state.workouts.find((x) => x.id === w.id)!.exercises[0].sets[0].weight).toBe(22);
  });
});

test.describe('the search', () => {
  test('shows the best match first and can create what it doesn’t know', async ({ page }) => {
    await install(page, data);
    await page.goto('plan');
    await button(page, 'Start an empty workout').click();
    await button(page, 'Add exercise').first().click();
    const search = page.getByRole('textbox', { name: 'Search exercises' });
    const first = page.getByRole('button', { name: /not selected$/ }).first();
    // Of the Romanian deadlifts, the one with dumbbells is in the plan.
    for (const [typed, name] of [['biceps curl', 'Dumbbell curl'], ['squats', 'Barbell back squat'], ['rdl', 'Dumbbell Romanian deadlift'], ['shouder press', 'Dumbbell shoulder press']]) {
      await search.fill(typed);
      await expect(first).toHaveAccessibleName(new RegExp(`^${name}`));
    }
    await search.fill('sissy squat hold');
    await expect(page.getByText('Closest matches')).toBeVisible();
    await button(page, 'Create “sissy squat hold”').click();
    await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Sissy squat hold');
    await button(page, 'Save exercise').click();
    await expect(first).toHaveAccessibleName(/^Sissy squat hold/);
  });
});

test.describe('the keyboard', () => {
  test('stays when the page scrolls to the field, and goes when the page is dragged', async ({ page }) => {
    await install(page, data);
    await page.goto('settings');
    // Low on the page: tapping it scrolls it into view.
    const field = page.getByRole('textbox', { name: /Paste a backup/ });
    await field.tap();
    await page.waitForTimeout(300);
    await expect(field).toBeFocused();
    const touch = await page.context().newCDPSession(page);
    const at = (y: number) => [{ x: 200, y }];
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(120) });
    for (const y of [130, 150, 180]) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(y) });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(field).not.toBeFocused();
  });
});
