import { expect, type Page } from '@playwright/test';

import type { Saved } from './data';

const KEY = 'court-ready';

/** Puts data on the phone before the app opens for the first time. Later loads keep what the app saved. */
export async function install(page: Page, data: Saved | string, extra: Record<string, string> = {}) {
  const items = { [KEY]: typeof data === 'string' ? data : JSON.stringify(data), ...extra };
  await page.addInitScript((entries) => {
    if (sessionStorage.getItem('installed')) return;
    for (const [key, value] of entries) localStorage.setItem(key, value);
    sessionStorage.setItem('installed', 'yes');
  }, Object.entries(items));
}

/** What the app has saved. */
export const saved = (page: Page): Promise<Saved> => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), KEY);

/** Collects what goes wrong in the page. Every test ends by expecting nothing. */
export function errorsOf(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

/** The first heading that can be seen: every screen has one. */
export const heading = (page: Page) => page.getByRole('heading').filter({ visible: true }).first();

export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });

/**
 * Presses the pinned button of a workout. The app takes two presses within 400 ms for a double tap
 * (lib/pressOnce.ts), and a test is quicker than that.
 */
export async function press(page: Page, name: string | RegExp) {
  await button(page, name).waitFor();
  await page.waitForTimeout(450);
  await button(page, name).click();
}

/** The question on screen. */
export const dialog = (page: Page) => page.getByRole('alertdialog');

/** Starts the first workout of the week from the Plan tab, and goes straight to its first real set. */
export async function startUpperA(page: Page) {
  await page.goto('plan');
  await button(page, /^Start/).first().click();
  await button(page, 'Skip the warm-up sets').click();
  await expect(button(page, /^Log set 1/)).toBeVisible();
}
