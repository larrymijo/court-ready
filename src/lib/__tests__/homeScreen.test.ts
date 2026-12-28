import { describe, expect, it } from '@jest/globals';

import { homeScreen, roomAtTop } from '@/lib/homeScreen';

const browser = { open: false, blurs: false };
const now = { open: true, blurs: true };

describe('the room at the top of a home-screen app', () => {
  it('is what the browser says in a browser', () => {
    expect(roomAtTop(0, browser)).toBe(0);
    expect(roomAtTop(47, browser)).toBe(47);
  });

  it('stays clear of the blur when the app is drawn behind the status bar', () => {
    // Measured on an iPhone with a 59 point status bar: the blur ends about 95 points from the top. The
    // text of the lowest title bar starts 7 points below the room it gets.
    expect(roomAtTop(59, now) + 7).toBeGreaterThanOrEqual(94);
    // Before iOS 26 nothing was blurred.
    expect(roomAtTop(59, { open: true, blurs: false })).toBe(59);
  });

  it('is only the strip when the app starts below the status bar', () => {
    expect(roomAtTop(0, now)).toBe(12);
  });

  it('has nothing to do outside the web app', () => {
    expect(homeScreen()).toEqual(browser);
  });
});
