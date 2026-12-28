import { expect, test } from '@playwright/test';

import { trainedFor } from './data';
import { button, errorsOf, heading, install } from './helpers';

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
