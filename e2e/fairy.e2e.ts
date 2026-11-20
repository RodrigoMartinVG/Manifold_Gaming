import { expect, test } from '@playwright/test';
import { afterSteps, errors } from './helpers';

/**
 * THE FAIRY (the forest's F9): her game, as the shell plays it. Her levels are flown to their ends by
 * games/fairy/src/references/fairy.test.ts; here, the shell round them: her title at nightfall, her lines, her first
 * level drawn within the floor's budget, her HUD (her light, the lanterns still out), and wing beats: off the ground,
 * flying, higher than she stood.
 */
test('the fairy: her title, her lines, her first level drawn within the floor’s budget, her HUD, a wing beat', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const list = errors(page);
  const game = page.locator('#game');
  const draws = async () => Number(await game.getAttribute('data-draws'));
  await page.goto('jugar/hada/');
  await expect(game).toHaveAttribute('data-dialog', 'El hada', { timeout: 30_000 });
  await expect(game).toHaveAttribute('data-sky', '20.6');
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await expect(game).toHaveAttribute('data-dialog', 'El manantial');
  await page.getByRole('button', { name: 'Seguir' }).click();
  await page.getByRole('button', { name: 'Seguir' }).click();
  await expect(game).toHaveAttribute('data-level', 'lanterns');
  await expect.poll(draws, { timeout: 30_000 }).toBeGreaterThan(10);
  expect(await draws()).toBeLessThan(300);
  expect(Number(await game.getAttribute('data-triangles'))).toBeLessThan(250_000);
  const hud = page.locator('.mg-hud');
  await expect(hud).toContainText(/Linternas\s*5/);
  await page.bringToFront();
  await expect(hud).not.toContainText('Tiempo0:00,0', { timeout: 30_000 });
  // Off the ground and beating: she flies (where she is, the page says), higher than she stood.
  const height = async () => Number((await game.getAttribute('data-player'))!.split(' ')[1]);
  const stood = await height();
  let highest = stood;
  // (A beat every 12 of the match's steps, not every 180 ms: with five other game pages drawing beside it, ten beats
  // by the clock went by in two tenths of a second of its match, the forest's F10d found.)
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Space');
    await afterSteps(page, 12);
    highest = Math.max(highest, await height());
  }
  expect(highest).toBeGreaterThan(stood + 1);
  expect(list).toEqual([]);
});
