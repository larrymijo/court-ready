import { expect, test, type Page } from '@playwright/test';

import { trainedFor } from './data';
import { button, dialog, errorsOf, install, press, saved, startUpperA } from './helpers';

const data = trainedFor(12);
const active = async (page: Page) => (await saved(page)).state.active!;
/** The line of an exercise that isn't open: "3. Cable fly (chest height), 0 of 3 sets done, 20 kg". */
const line = (page: Page, name: RegExp) => page.getByRole('button', { name });
const more = async (page: Page, exercise: string, action: string) => {
  await button(page, new RegExp(`^More for ${exercise}`)).click();
  await button(page, action).click();
};

test.describe('a workout on one page', () => {
  test('is logged, survives a reload and ends in the history', async ({ page }) => {
    const errors = errorsOf(page);
    await install(page, data);
    await startUpperA(page);
    await press(page, /^Log set 1/);
    await press(page, 'Skip rest');
    await press(page, /^Log set 2/);
    await page.reload();
    await expect(page.getByRole('heading', { name: /^2 of \d+ sets · Upper A$/ })).toBeVisible();
    expect((await active(page)).exercises[0].sets.filter((s) => s.done)).toHaveLength(2);

    await press(page, 'Skip rest');
    await page.getByRole('checkbox', { name: 'Upper cool-down done' }).click();
    await button(page, 'Finish').click();
    await dialog(page).getByRole('button', { name: 'Finish workout' }).click();
    await expect(page.getByText('Workout complete')).toBeVisible();
    const after = (await saved(page)).state;
    expect(after.active).toBeNull();
    expect(after.workouts).toHaveLength(data.state.workouts.length + 1);
    expect(after.workouts[0]).toMatchObject({ name: 'Upper A', cooldownDone: true, warmupDone: false });
    expect(errors).toEqual([]);
  });

  test('takes a whole session with the button at the bottom', async ({ page }) => {
    await page.clock.install({ time: new Date() });
    await install(page, data);
    await page.goto('plan');
    await button(page, /^Start/).first().click();
    const next = button(page, /^(Log |Finish workout$)/);
    const skip = button(page, 'Skip rest');
    const train = async () => {
      for (let taps = 0; taps < 60; taps++) {
        await expect(next.or(skip)).toBeVisible();
        await page.clock.fastForward('00:40');
        if (await button(page, 'Finish workout').isVisible()) return;
        await ((await skip.isVisible()) ? skip : next).click();
      }
    };
    await train();
    const done = await page.getByRole('heading', { name: /^(\d+) of \1 sets · Upper A$/ }).innerText();
    await expect(page).toHaveURL(/workout$/);

    // One more exercise, and it goes on.
    await button(page, 'Add exercise').last().click();
    await page.getByRole('textbox', { name: 'Search exercises' }).fill('hammer');
    await button(page, /^Hammer curl/).click();
    await button(page, 'Add 1 exercise').click();
    await expect(page.getByRole('heading', { name: 'Hammer curl' })).toBeVisible();
    await train();
    await button(page, 'Finish workout').click();
    await expect(page.getByText('Workout complete')).toBeVisible();

    const [workout] = (await saved(page)).state.workouts;
    const sets = workout.exercises.flatMap((e) => e.sets.map((s) => ({ ...s, of: e.exerciseId })));
    expect(workout.exercises.at(-1)!.exerciseId).toBe('hammer');
    expect(sets.filter((s) => s.type === 'normal' && s.of !== 'hammer')).toHaveLength(Number.parseInt(done, 10));
    expect(sets.every((s) => s.done && s.reps! > 0 && s.doneAt! >= workout.startedAt && s.doneAt! <= workout.finishedAt!)).toBe(true);
    // Warm-up sets before the first press and the first row, light to heavy.
    const warmups = (id: string) => sets.filter((s) => s.of === id && s.type === 'warmup').map((s) => s.weight!);
    expect([warmups('incline').length, warmups('csrow').length, warmups('cablefly').length]).toEqual([3, 2, 0]);
    expect(warmups('incline')).toEqual(warmups('incline').toSorted((a, b) => a - b));
    // The partners of a superset took turns.
    const order = sets.filter((s) => s.of === 'lateral' || s.of === 'facepull').toSorted((a, b) => a.doneAt! - b.doneAt!).map((s) => s.of);
    expect(order.slice(0, 4)).toEqual(['lateral', 'facepull', 'lateral', 'facepull']);
  });

  test('shows every exercise, folds what is done and alternates a superset', async ({ page }) => {
    await install(page, data);
    await startUpperA(page);
    for (const name of [/^2\. Chest-supported/, /^3\. Cable fly/, /^4\. Neutral-grip/, /^5a\. Lateral raise/, /^5b\. Face pull/, /^6a\. Dumbbell curl/, /^6b\. Rope pushdown/]) {
      await expect(line(page, name)).toBeAttached();
    }
    for (const n of [1, 2, 3]) {
      await press(page, new RegExp(`^Log set ${n}`));
      await press(page, 'Skip rest');
    }
    await expect(line(page, /^Low-incline dumbbell press, done: /)).toBeAttached();
    await expect(page.getByRole('heading', { name: 'Chest-supported dumbbell row' })).toBeVisible();

    // The superset opens as one, and its sets take turns.
    await line(page, /^5a\. Lateral raise/).click();
    await expect(page.getByRole('heading', { name: 'Face pull' })).toBeVisible();
    await press(page, /^Log set 1/);
    await expect(button(page, /^\d:\d\d of rest left\. Next: Face pull/)).toBeVisible();
    await press(page, 'Skip rest');
    await press(page, /^Log set 1/);
    await press(page, 'Skip rest');
    await expect(button(page, /^Log set 2/)).toBeVisible();
    expect((await active(page)).exercises.map((e) => e.sets.filter((s) => s.done).length)).toEqual([3, 0, 0, 0, 1, 1, 0, 0]);
  });

  test('keeps the set to do now in view', async ({ page }) => {
    await install(page, data);
    await startUpperA(page);
    const weight = page.getByRole('textbox', { name: 'Weight in kg' });
    const list = () => page.getByRole('button', { name: 'Discard workout' });
    await list().scrollIntoViewIfNeeded();
    await expect(weight).not.toBeInViewport();
    await press(page, /^Log set 1/);
    await expect(weight).toBeInViewport({ ratio: 1 });

    // Looking ahead moves nothing by itself.
    await press(page, 'Skip rest');
    await list().scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    await expect(weight).not.toBeInViewport();

    // An exercise that opens has the line above it in view, below the header.
    await line(page, /^4\. Neutral-grip/).click();
    await expect(weight).toBeInViewport({ ratio: 1 });
    const header = (await button(page, 'Finish').boundingBox())!;
    await expect.poll(async () => (await line(page, /^3\. Cable fly/).boundingBox())!.y).toBeGreaterThan(header.y + header.height);
    // Its muscle isn't warm yet, so a warm-up set comes first.
    await press(page, /^Log warm-up set/);
    await press(page, 'Skip rest');
    await expect(weight).toBeInViewport({ ratio: 1 });
  });

  test('ticks any set with its circle, and unticks it', async ({ page }) => {
    await install(page, data);
    await startUpperA(page);
    const third = page.getByRole('checkbox', { name: /^Set 3:/ });
    await third.click();
    await expect(third).toBeChecked();
    await press(page, 'Skip rest');
    await expect(button(page, /^Log set 1/)).toBeVisible();
    await third.click();
    await expect(third).not.toBeChecked();
    expect((await active(page)).exercises[0].sets.filter((s) => s.done)).toHaveLength(0);
  });

  test('lets every set be changed: a done one, and one still to come', async ({ page }) => {
    await install(page, data);
    await startUpperA(page);
    await press(page, /^Log set 1/);
    await press(page, 'Skip rest');
    // A done set stays done while it is changed.
    await button(page, /^Change set 1: /).click();
    await page.getByRole('textbox', { name: 'Reps' }).last().fill('7');
    await button(page, '2 reps in reserve').last().click();
    await button(page, 'Save').click();
    await expect(button(page, /^Change set 1: .* × 7, done/)).toBeVisible();
    expect((await active(page)).exercises[0].sets[0]).toMatchObject({ reps: 7, rir: 2, done: true });
    // A slip of the finger is asked about here too.
    await button(page, /^Change set 1: /).click();
    await page.getByRole('textbox', { name: 'Weight in kg' }).last().fill('220');
    await button(page, 'Save').click();
    await expect(page.getByText(/^You usually lift about \d+(\.\d)? kg\.$/)).toBeVisible();
    await expect(button(page, 'Save 220 kg')).toBeVisible();
    await page.getByRole('textbox', { name: 'Weight in kg' }).last().fill('24');
    await button(page, 'Save').click();
    await expect(button(page, /^Change set 1: 24 kg × 7, done/)).toBeVisible();

    // The third set before the second.
    await button(page, /^Change set 3: /).click();
    await page.getByRole('textbox', { name: 'Reps' }).fill('5');
    await press(page, /^Log set 3 · .* × 5$/);
    await press(page, 'Skip rest');
    await expect(button(page, /^Log set 2/)).toBeVisible();
    expect((await active(page)).exercises[0].sets.map((s) => s.done)).toEqual([true, false, true]);
  });

  test('has warm-up sets that follow the weight', async ({ page }) => {
    await install(page, data);
    await page.goto('plan');
    await button(page, /^Start/).first().click();
    const steps = page.getByRole('checkbox', { name: /^Warm-up set:/ });
    await expect(steps).toHaveCount(3);
    await page.getByRole('textbox', { name: 'Weight in kg' }).fill('40');
    await expect(steps.nth(0)).toHaveAccessibleName('Warm-up set: 20 kg × 10');
    await expect(steps.nth(2)).toHaveAccessibleName('Warm-up set: 34 kg × 2');
    await page.getByRole('textbox', { name: 'Weight in kg' }).fill('20');
    // Ticked and unticked again: it is offered as before.
    await steps.nth(0).click();
    await expect(steps.nth(0)).toBeChecked();
    await steps.nth(0).click();
    await expect(steps).toHaveCount(3);
    await expect(steps.nth(0)).not.toBeChecked();
    await press(page, 'Skip rest');
    await press(page, 'Log warm-up set · 10 kg × 10');
    await expect(steps.nth(0)).toBeChecked();
    await expect(button(page, /^1:00 of rest left\. Next: warm-up set, 14 kg × 5/)).toBeVisible();
    await press(page, 'Skip rest');
    await button(page, 'Skip the warm-up sets').click();
    await expect(button(page, /^Log set 1/)).toBeVisible();
    // Warm-up sets don't count: still none of the sets.
    await expect(page.getByRole('heading', { name: /^0 of \d+ sets/ })).toBeVisible();
    const { sets } = (await active(page)).exercises[0];
    expect(sets.map((s) => [s.type, s.done])).toEqual([['warmup', true], ['normal', false], ['normal', false], ['normal', false]]);
  });

  test('changes its exercises from the menu', async ({ page }) => {
    await install(page, data);
    await startUpperA(page);
    const ids = async () => (await active(page)).exercises.map((e) => e.exerciseId);
    await more(page, 'Low-incline', 'Move down');
    await expect.poll(async () => (await ids()).slice(0, 2)).toEqual(['csrow', 'incline']);
    // It is for later: the one that is first now is open.
    await expect(page.getByRole('heading', { name: 'Chest-supported dumbbell row' })).toBeVisible();
    await line(page, /^2\. Low-incline/).click();
    await more(page, 'Low-incline', 'Add a set');
    await expect.poll(async () => (await active(page)).exercises[1].sets.length).toBe(4);
    await more(page, 'Low-incline', 'Swap');
    await button(page, /^Swap to Incline machine press/).click();
    await expect.poll(ids).toContain('alt_inclinemachine');
    await more(page, 'Incline machine press', 'Remove from this workout');
    await expect.poll(ids).not.toContain('alt_inclinemachine');
    await expect(button(page, /^Log /)).toBeVisible();
  });

  test('stops an exercise that hurts, and goes on with the next', async ({ page }) => {
    await install(page, data);
    await startUpperA(page);
    await more(page, 'Low-incline', 'It hurts');
    await button(page, 'Pain 5').click();
    await expect(page.getByRole('heading', { name: 'Stop this exercise today' })).toBeVisible();
    await press(page, 'Next: Chest-supported dumbbell row');
    await expect(line(page, /^Low-incline dumbbell press, done: Stopped, pain 5/)).toBeAttached();
  });

  test('can start empty, and takes more exercises while logging', async ({ page }) => {
    await install(page, data);
    await page.goto('plan');
    await button(page, 'Start an empty workout').click();
    // What is done often is one tap away, with its sets and weight.
    await expect(page.getByRole('heading', { name: 'You do these often' })).toBeVisible();
    const first = button(page, /^Add (?!exercise)/).first();
    const name = (await first.getAttribute('aria-label'))!.slice(4);
    await first.click();
    await expect(page.getByRole('heading', { name })).toBeVisible();
    // Not every exercise has warm-up sets.
    const skip = button(page, 'Skip the warm-up sets');
    if (await skip.count()) await skip.click();
    await press(page, /^Log set 1/);
    await press(page, 'Skip rest');

    await button(page, 'Add exercise').first().click();
    await page.getByRole('textbox', { name: 'Search exercises' }).fill('face pull');
    await button(page, /^Face pull/).click();
    await button(page, 'Add 1 exercise').click();
    await expect(line(page, /^2\. Face pull/)).toBeVisible();
    await button(page, 'Workout. Tap to rename.').click();
    await page.getByRole('textbox', { name: 'Workout name' }).fill('Arms');
    expect(await active(page)).toMatchObject({ name: 'Arms' });
    expect((await active(page)).exercises.map((e) => e.exerciseId)[1]).toBe('facepull');
  });

  test('asks about a weight that looks like a slip of the finger', async ({ page }) => {
    await install(page, data);
    await startUpperA(page);
    await page.getByRole('textbox', { name: 'Weight in kg' }).fill('220');
    await press(page, /^Log set 1 · 220 kg/);
    await expect(page.getByRole('heading', { name: '220 kg?' })).toBeVisible();
    await button(page, 'Change it').click();
    expect((await active(page)).exercises[0].sets.some((s) => s.done)).toBe(false);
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
    expect((await active(page)).name).toBe('Upper A');
  });

  test('offers what the week is missing after the last set', async ({ page }) => {
    // On a Sunday nothing is left to catch up with, and this week nothing was done yet.
    const sunday = new Date();
    sunday.setDate(sunday.getDate() + ((7 - sunday.getDay()) % 7));
    sunday.setHours(12, 0, 0, 0);
    const monday = sunday.getTime() - 6.5 * 86_400_000;
    const before = structuredClone(data);
    before.state.workouts = before.state.workouts.filter((w) => w.startedAt < monday);
    await page.clock.install({ time: sunday });
    await install(page, before);
    await startUpperA(page);
    // Everything but the last set of the last exercise was done a moment ago.
    await page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem('court-ready')!);
      for (const e of d.state.active.exercises) for (const s of e.sets) Object.assign(s, { weight: s.weight ?? 20, reps: 10, done: true, doneAt: Date.now() });
      const last = d.state.active.exercises.at(-1);
      Object.assign(last.sets.at(-1), { done: false });
      localStorage.setItem('court-ready', JSON.stringify(d));
    });
    await page.reload();
    await expect(page.getByText(/below plan this week$/)).toHaveCount(0);
    await press(page, /^Log set 2/);
    await expect(button(page, 'Finish workout')).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'Upper cool-down done' })).toBeInViewport();
    await expect(page.getByRole('heading', { name: /below plan this week$/ })).toBeVisible();
    // One tap puts it into the workout, open and with its goal.
    const name = (await button(page, /^Add (?!exercise)/).first().getAttribute('aria-label'))!.slice(4);
    await press(page, `Add ${name}`);
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    await expect(button(page, `Add ${name}`)).toHaveCount(0);
    await expect(button(page, /^(Log |Enter )/)).toBeVisible();
    expect((await active(page)).exercises).toHaveLength(9);
  });
});

test.describe('the rest', () => {
  test('counts down in the place of the button, and on the whole screen after a tap', async ({ page }) => {
    await page.clock.install({ time: new Date() });
    await install(page, data);
    await startUpperA(page);
    await press(page, /^Log set 1/);
    const dock = button(page, /of rest left/);
    await expect(dock).toHaveAccessibleName(/^2:30 of rest left\. Next: set 2 of 3, /);
    await press(page, '15 seconds more rest');
    await expect(dock).toHaveAccessibleName(/^2:4\d of rest left/);
    await press(page, /of rest left/);
    await expect(page.getByText('of 2:45').first()).toBeVisible();
    await button(page, 'Back to the workout').click();
    await expect(page.getByText('of 2:45')).toHaveCount(0);

    // At zero the button is back, and says how long the rest is over.
    await page.clock.fastForward('02:46');
    await expect(button(page, /^Log set 2/)).toContainText(/Rest over · \+0:\d\d/);
    await press(page, /^Log set 2/);
    await press(page, /of rest left/);
    await page.clock.fastForward('02:46');
    await button(page, 'Rest over. Start the set.').click();
    await expect(button(page, /^Log set 3/)).toBeVisible();
    expect((await active(page)).exercises[0].sets[0].restSec).toBeGreaterThan(165);
  });

  test('opens on the whole screen when the owner wants that, where every button works from the start', async ({ page }) => {
    const always = structuredClone(data);
    always.state.settings.restFullScreen = true;
    await install(page, always);
    await startUpperA(page);
    await press(page, /^Log set 1/);
    await expect(page.getByText('of 2:30').first()).toBeVisible();
    // At the start the white field covers everything: a tap on the words goes through it.
    await press(page, '15 seconds more rest');
    await expect(page.getByText('of 2:45').first()).toBeVisible();
    await button(page, '15 seconds less rest').click();
    await expect(page.getByText('of 2:30').first()).toBeVisible();
    await button(page, 'Sound is off. Turn it on.').click();
    await expect(button(page, 'Sound is on. Turn it off.')).toBeVisible();
    await press(page, 'Skip rest');
    await expect(button(page, /^Log set 2/)).toBeVisible();
    await press(page, /^Log set 2/);
    await press(page, 'Back to the workout');
    await expect(button(page, /of rest left/)).toBeVisible();
  });
});

test.describe('a hurried tap', () => {
  test('on the timer never logs a set or changes the rest', async ({ page }) => {
    await page.clock.install({ time: new Date() });
    await install(page, data);
    await startUpperA(page);
    const done = async () => (await active(page)).exercises[0].sets.filter((s) => s.done).length;
    // The second tap of a double tap on Log lands on the timer that takes its place.
    await press(page, /^Log set 1/);
    await button(page, '15 seconds more rest').click();
    await expect(button(page, /of rest left/)).toHaveAccessibleName(/^2:\d\d of rest left/);
    expect((await saved(page)).state.rest!.duration).toBe(150);

    // A tap meant for Skip lands on Log when the rest ends at that moment.
    await page.clock.fastForward('02:30');
    await button(page, /^Log set 2/).click();
    await page.waitForTimeout(300);
    expect(await done()).toBe(1);
    await page.waitForTimeout(700);
    await button(page, /^Log set 2/).click();
    await expect.poll(done).toBe(2);
  });

  test('on Skip above the warm-up sets can be taken back', async ({ page }) => {
    await install(page, data);
    await startUpperA(page);
    await expect(page.getByRole('checkbox', { name: /^Warm-up set:/ })).toHaveCount(0);
    await more(page, 'Low-incline', 'Suggest warm-up sets');
    await expect(page.getByRole('checkbox', { name: /^Warm-up set:/ })).toHaveCount(3);
    await expect(button(page, /^Log warm-up set/)).toBeVisible();
  });
});

test.describe('a past workout', () => {
  test('is ticked off as planned and lands on its day', async ({ page }) => {
    await install(page, data);
    await page.goto('history');
    await button(page, 'Add a past one').click();
    await button(page, /^Gym workout/).click();
    await expect(page.getByRole('heading', { name: 'Past workout' })).toBeVisible();
    await expect(button(page, 'Tick what you did')).toBeDisabled();
    await button(page, /^Length: /).click();
    await button(page, '45 min').click();
    const all = page.getByRole('checkbox', { name: /done as planned$/ });
    await all.nth(0).click();
    await all.nth(1).click();
    // One of the sets went differently, and of the third exercise only the first set was done.
    await line(page, /^2\. /).click();
    await expect(page.getByRole('checkbox', { name: /^Set 1:/ })).toBeChecked();
    await button(page, /^Change set 1: /).click();
    await page.getByRole('textbox', { name: 'Reps' }).fill('6');
    await button(page, 'Save').click();
    await line(page, /^3\. /).click();
    await button(page, /^Change set 1: /).click();
    await page.getByRole('textbox', { name: 'Weight in kg' }).fill('15');
    await button(page, 'Save').click();
    await expect(page.getByRole('checkbox', { name: /^Set 1: 15 kg/ })).toBeChecked();
    // The sets after it follow the weight.
    await expect(page.getByRole('checkbox', { name: /^Set 2: 15 kg/ })).not.toBeChecked();
    await press(page, /^Save workout · \d+ sets/);
    await expect(page.getByText('Added later')).toBeVisible();
    const { workouts, active: open } = (await saved(page)).state;
    expect(open).toBeNull();
    const late = workouts.find((w) => w.loggedLater && w.kind !== 'sport')!;
    expect(late.finishedAt! - late.startedAt).toBe(45 * 60_000);
    expect(late.startedAt).toBeLessThan(Date.now());
    expect(late.exercises.map((e) => e.sets.length)).toEqual([2, 2, 1].map((n, i) => (i < 2 ? late.exercises[i].sets.length : n)));
    expect(late.exercises[1].sets[0].reps).toBe(6);
    expect(late.exercises[2].sets).toMatchObject([{ weight: 15, done: true }]);
    expect(workouts.map((w) => w.startedAt)).toEqual(workouts.map((w) => w.startedAt).sort((a, b) => b - a));
  });

  test('asks for the weight of an exercise that is new', async ({ page }) => {
    await install(page, data);
    await page.goto('history');
    await button(page, 'Add a past one').click();
    await button(page, /^Gym workout/).click();
    await button(page, /^Workout: /).click();
    await button(page, /^Another workout/).click();
    await button(page, /^Search \d+ exercises/).click();
    await page.getByRole('textbox', { name: 'Search exercises' }).fill('barbell bench press');
    await button(page, /^Barbell bench press/).click();
    await button(page, 'Add 1 exercise').click();
    // There is no plan to tick: it opens, and a tick asks what it was.
    await page.getByRole('checkbox', { name: 'Barbell bench press, done as planned' }).click();
    await page.getByRole('checkbox', { name: /^Set 1:/ }).click();
    await page.getByRole('textbox', { name: 'Reps' }).fill('10');
    await expect(button(page, 'Save')).toBeDisabled();
    await page.getByRole('textbox', { name: 'Weight in kg' }).fill('60');
    await button(page, 'Save').click();
    await expect(page.getByRole('checkbox', { name: 'Set 1: 60 kg × 10' })).toBeChecked();
    await press(page, 'Save workout · 1 set');
    await expect(page.getByText('Added later')).toBeVisible();
  });

  test('can be left without a trace', async ({ page }) => {
    await install(page, data);
    await page.goto('history');
    await button(page, 'Add a past one').click();
    await button(page, /^Gym workout/).click();
    await expect(page.getByRole('heading', { name: 'Past workout' })).toBeVisible();
    await button(page, 'Cancel').click();
    await expect(page).toHaveURL(/history$/);
    expect((await saved(page)).state.active).toBeNull();
  });
});

test.describe('a finished workout', () => {
  test('lets a wrong set be corrected, and its record goes', async ({ page }) => {
    const wrong = structuredClone(data);
    const w = wrong.state.workouts.find((x) => x.sessionId === 'uppera')!;
    w.exercises[0].sets[0].weight = 220;
    w.prs = [{ exerciseId: 'incline', kind: 'weight', value: 220, weight: 220, reps: 8 }];
    await install(page, wrong);
    await page.goto(`history/${w.id}`);
    await line(page, /^1\. Low-incline dumbbell press/).click();
    await expect(page.getByText('Heaviest weight: 220 kg × ')).toBeVisible();
    await button(page, /^Change set 1: 220 kg/).click();
    await page.getByRole('textbox', { name: 'Weight in kg' }).fill('22');
    await button(page, 'Save').click();
    await expect(page.getByText('Heaviest weight: 220 kg × ')).toHaveCount(0);
    await expect(button(page, /^Change set 1: 22 kg/)).toBeVisible();
    expect((await saved(page)).state.workouts.find((x) => x.id === w.id)!.exercises[0].sets[0].weight).toBe(22);
  });

  test('takes a forgotten set and a forgotten exercise', async ({ page }) => {
    const w = data.state.workouts.find((x) => x.sessionId === 'uppera')!;
    const now = async () => (await saved(page)).state.workouts.find((x) => x.id === w.id)!;
    await install(page, data);
    await page.goto(`history/${w.id}`);
    await line(page, /^1\. Low-incline dumbbell press/).click();
    await button(page, 'Add a set').click();
    await button(page, 'Save').click();
    await expect.poll(async () => (await now()).exercises[0].sets.length).toBe(w.exercises[0].sets.length + 1);

    await button(page, 'Add exercise').click();
    await page.getByRole('textbox', { name: 'Search exercises' }).fill('hammer');
    await button(page, /^Hammer curl/).click();
    await expect(page.getByRole('heading', { name: 'Hammer curl, set 1' })).toBeVisible();
    await page.getByRole('textbox', { name: 'Weight in kg' }).fill('12');
    await page.getByRole('textbox', { name: 'Reps' }).fill('10');
    await button(page, 'Save').click();
    await expect(line(page, /^\d+\. Hammer curl/)).toBeVisible();
    expect((await now()).exercises.at(-1)).toMatchObject({ exerciseId: 'hammer', sets: [{ weight: 12, reps: 10, done: true }] });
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
