import { expect, test } from '@playwright/test';
import { errors } from './helpers';

/**
 * THE CANOPY (the forest's F4d): the platformer, as the shell plays it. Its levels are played to their goals by
 * games/canopy/src/references/canopy.test.ts; here, the shell round them: its title, its lines, a level drawn within
 * the floor's budget, its lianas drawn, and a level done at once by a link that puts the climber on its goal.
 */
const atGoal = 'recipe=wait+1;set+climber+transform.position+-124+36+-30';

test('the canopy: its title, its lines, its first level drawn within the floor’s budget, done at its goal', async ({ page }) => {
  test.setTimeout(120_000);
  const list = errors(page);
  const game = page.locator('#game');
  await page.goto(`jugar/copa/#${atGoal}`);
  await expect(game).toHaveAttribute('data-dialog', 'La copa', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await expect(game).toHaveAttribute('data-dialog', 'El búho');
  await page.getByRole('button', { name: 'Seguir' }).click();
  await page.getByRole('button', { name: 'Seguir' }).click();
  await expect(game).toHaveAttribute('data-level', 'first');
  await expect.poll(async () => Number(await game.getAttribute('data-draws')), { timeout: 30_000 }).toBeGreaterThan(10);
  expect(Number(await game.getAttribute('data-draws'))).toBeLessThan(300);
  expect(Number(await game.getAttribute('data-triangles'))).toBeLessThan(250_000);
  await expect(game).toHaveAttribute('data-dialog', 'Las primeras lianas: listo', { timeout: 60_000 });
  expect(list).toEqual([]);
});
