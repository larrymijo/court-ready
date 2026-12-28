import { expect, test } from '@playwright/test';

import { todayISO } from '@/lib/dates';
import { trainedFor } from './data';
import { button, errorsOf, heading, install, saved } from './helpers';

const data = trainedFor(6);
const file = () => JSON.stringify({ app: 'court-ready', exportedAt: new Date().toISOString(), version: data.version, ...data.state, workouts: data.state.workouts.slice(0, 3) });

test('says so when the storage is full, and takes it back when there is room', async ({ page }) => {
  await install(page, data);
  await page.goto('check-in');
  await page.evaluate(() => {
    let step = 4_000_000;
    let filler = '';
    while (step > 20) {
      try {
        localStorage.setItem('filler', filler + ' '.repeat(step));
        filler += ' '.repeat(step);
      } catch {
        step = Math.floor(step / 2);
      }
    }
  });
  await button(page, 'Add 500 kcal to calories').click();
  await button(page, 'Save check-in').click();
  await expect(page.getByRole('alert')).toContainText('Not saved: storage is full');
  // A look at another app must not bring back what was saved before.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.evaluate(() => localStorage.removeItem('filler'));
  await button(page, 'Settings').click();
  await page.getByRole('switch', { name: 'Vibrate when rest ends' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect((await saved(page)).state.dayLogs.find((d) => d.date === todayISO())?.kcal).toBe(500);
});

test('opens a page with ways out when the data can’t be read, and never saves over it', async ({ page }) => {
  const broken = JSON.stringify(data).slice(0, 5000);
  await install(page, broken);
  await page.goto('');
  await expect(page.getByRole('heading', { name: 'Your data couldn’t be opened' })).toBeVisible();
  await button(page, 'Try again').click();
  await button(page, 'OK').click();
  expect(await page.evaluate(() => localStorage.getItem('court-ready'))).toBe(broken);

  const download = page.waitForEvent('download');
  await button(page, 'Save a copy of my data').click();
  expect((await download).suggestedFilename()).toContain('hybrid-backup-');

  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Import a backup file').click();
  await (await chooser).setFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(file()) });
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  expect((await saved(page)).state.workouts).toHaveLength(3);
});

test('repairs a damaged workout, so every screen still opens', async ({ page }) => {
  const errors = errorsOf(page);
  const damaged = structuredClone(data);
  const workout = damaged.state.workouts.find((w) => w.kind !== 'sport')!;
  delete (workout.exercises[0] as { sets?: unknown }).sets;
  await install(page, damaged);
  for (const path of ['', 'history', 'settings', `history/${workout.id}`, 'progress']) {
    await page.goto(path);
    await expect(heading(page)).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('says what a file holds before importing it, and keeps the way back', async ({ page }) => {
  await install(page, data);
  await page.goto('settings');
  await page.getByRole('textbox', { name: /Paste a backup/ }).fill(file());
  await button(page, 'Import pasted backup').click();
  await expect(page.getByText(`The file has 3 workouts, this phone has ${data.state.workouts.length}.`)).toBeVisible();
  await button(page, 'Cancel').click();
  expect((await saved(page)).state.workouts).toHaveLength(data.state.workouts.length);

  await button(page, 'Import pasted backup').click();
  await button(page, 'Replace my data').click();
  await button(page, 'OK').click();
  expect((await saved(page)).state.workouts).toHaveLength(3);
  await button(page, 'Go back to this copy').click();
  await button(page, 'Go back to it').click();
  await expect(page.getByRole('heading', { name: `${data.state.workouts.length} workouts are back` })).toBeVisible();
  expect((await saved(page)).state.workouts).toHaveLength(data.state.workouts.length);
});

test('two windows don’t save over each other', async ({ context }) => {
  const [first, second] = [await context.newPage(), await context.newPage()];
  await install(first, data);
  await first.goto('settings');
  await second.goto('settings');
  await expect(second.getByRole('switch', { name: 'Vibrate when rest ends' })).toBeVisible();
  await first.goto('check-in');
  await button(first, 'Add 500 kcal to calories').click();
  await button(first, 'Save check-in').click();
  await expect(first.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  // The second window was opened before that.
  await second.getByRole('switch', { name: 'Vibrate when rest ends' }).click();
  await expect.poll(async () => (await saved(second)).state.settings.vibrate).toBe(false);
  expect((await saved(second)).state.dayLogs.find((d) => d.date === todayISO())?.kcal).toBe(500);
});

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });
  test('works after one visit', async ({ page, context }) => {
    await page.goto('');
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await context.setOffline(true);
    for (const path of ['', 'exercise/incline', 'guide/pain']) {
      await page.goto(path);
      await expect(heading(page)).toBeVisible();
    }
  });
});
