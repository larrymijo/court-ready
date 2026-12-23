import { afterEach, expect, it, jest } from '@jest/globals';

import { DOUBLE_TAP_MS, pressOnce } from '@/lib/pressOnce';

afterEach(() => { jest.restoreAllMocks(); });

it('runs one action for a double tap, also when the button changed in between', () => {
  let now = 1_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  const done: string[] = [];
  pressOnce(() => done.push('log set 1'));
  now += DOUBLE_TAP_MS - 100;
  pressOnce(() => done.push('skip rest'));
  expect(done).toEqual(['log set 1']);

  now += DOUBLE_TAP_MS;
  pressOnce(() => done.push('skip rest'));
  expect(done).toEqual(['log set 1', 'skip rest']);

  // The phone's clock was set back an hour.
  now -= 3_600_000;
  pressOnce(() => done.push('log set 2'));
  expect(done).toEqual(['log set 1', 'skip rest', 'log set 2']);
});
