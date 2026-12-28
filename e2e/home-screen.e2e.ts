import { expect, test, type Page } from '@playwright/test';

import { trainedFor } from './data';
import { button, dialog, install, press, startUpperA } from './helpers';

const data = trainedFor(3);
const HOME_BAR = 34;

/** What an iPhone with a 59 point status bar does with an icon, and what the app has to make of it. */
const ICONS = {
  // Drawn behind the status bar, blurred down to 95, and laid out one status bar too short.
  'from before version 1.1.1': { statusBar: 59, laidOut: 793, screen: 852, textFrom: 94, strip: 59 },
  // Starts below the status bar.
  'added now': { statusBar: 0, laidOut: 793, screen: 793, textFrom: 12, strip: 12 },
};

for (const [name, icon] of Object.entries(ICONS)) {
  test.describe(`as an icon ${name}`, () => {
    test.use({ viewport: { width: 393, height: icon.laidOut } });

    test.beforeEach(async ({ page }) => {
      const phone = await page.context().newCDPSession(page);
      await phone.send('Emulation.setSafeAreaInsetsOverride', {
        insets: { top: icon.statusBar, topMax: icon.statusBar, bottom: HOME_BAR, bottomMax: HOME_BAR },
      });
      await page.addInitScript((height) => {
        Object.defineProperty(navigator, 'standalone', { value: true });
        // An iPhone answers 100vh with the whole screen. Here it is the window, so the answer is given.
        addEventListener('DOMContentLoaded', () => document.documentElement.style.setProperty('--app-height', `${height}px`));
      }, icon.screen);
      await install(page, data);
    });

    test('every screen starts below the status bar', async ({ page }) => {
      for (const path of ['', 'plan', 'progress', 'library', 'settings', 'check-in', 'exercise/incline', 'log-sport', 'exercises']) {
        await page.goto(path);
        await expect(page.getByRole('heading').filter({ visible: true }).first()).toBeVisible();
        expect(await highestText(page), path || 'Today').toBeGreaterThanOrEqual(icon.textFrom);
      }
      await startUpperA(page);
      expect(await highestText(page), 'workout').toBeGreaterThanOrEqual(icon.textFrom);
      expect(await page.locator('#status-strip').boundingBox()).toEqual({ x: 0, y: 0, width: 393, height: icon.strip });
    });

    test('the tabs and the questions reach the bottom of the screen', async ({ page }) => {
      await page.goto('');
      const tabs = (await page.getByRole('tablist').last().boundingBox())!;
      expect(tabs.y + tabs.height).toBeCloseTo(icon.screen - HOME_BAR, 0);
      await startUpperA(page);
      await page.goto('plan');
      await button(page, /^Start/).nth(2).click();
      await expect(dialog(page)).toBeVisible();
      const behind = await page.locator('[aria-modal="true"]').evaluate((e) => e.getBoundingClientRect().bottom);
      expect(behind).toBe(icon.screen);
    });

    test('the page goes back in place after typing', async ({ page }) => {
      await page.goto('settings');
      const field = page.getByRole('textbox', { name: /Paste a backup/ });
      await field.focus();
      // The keyboard moves the page, here as far as the app is taller than its layout. It stays there.
      await page.evaluate(() => scrollTo(0, 40));
      await page.waitForTimeout(200);
      expect(await page.evaluate(() => scrollY)).toBe(Math.min(40, icon.screen - icon.laidOut));
      await field.blur();
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    });
  });
}

test('offers to add an old icon again, and only then', async ({ page }) => {
  await install(page, data);
  await page.goto('settings');
  await expect(button(page, 'Export backup')).toBeVisible();
  await expect(button(page, 'Add the icon again')).toHaveCount(0);
  const phone = await page.context().newCDPSession(page);
  await phone.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, topMax: 59, bottom: HOME_BAR, bottomMax: HOME_BAR } });
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await page.reload();
  await press(page, 'Add the icon again');
  await expect(page.getByText('Then Share → Add to Home Screen.')).toBeVisible();
});

/** Where the highest text on screen starts: the letters, not the line they stand in. */
function highestText(page: Page): Promise<number> {
  return page.evaluate(() => {
    let highest = Infinity;
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const text = walk.currentNode as Text;
      const parent = text.parentElement!;
      if (!text.data.trim() || !parent.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(text);
      const box = range.getBoundingClientRect();
      if (box.height === 0 || box.bottom <= 0) continue;
      const letters = parseFloat(getComputedStyle(parent).fontSize) * 0.73;
      highest = Math.min(highest, box.top + (box.height - letters) / 2);
    }
    return highest;
  });
}
