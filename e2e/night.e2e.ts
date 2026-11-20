import { expect, test } from '@playwright/test';
import { errors } from './helpers';

/**
 * THE NIGHT (the forest's F7): the shooter, as the shell plays it. Its regions are taken back to their ends by
 * games/night/src/references/night.test.ts; here, the shell round them: its title at night, its lines, its first region
 * drawn within the floor's budget, its HUD (the light, how far the knight is noticed, the nests left, the beacons lit),
 * and the shield's light held up (noticed from farther).
 */
test('the night: its title, its lines, its first region drawn within the floor’s budget, its HUD, the light held up', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const list = errors(page);
  const game = page.locator('#game');
  const draws = async () => Number(await game.getAttribute('data-draws'));
  await page.goto('jugar/noche/');
  await expect(game).toHaveAttribute('data-dialog', 'La noche', { timeout: 30_000 });
  await expect(game).toHaveAttribute('data-sky', '21.5');
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await expect(game).toHaveAttribute('data-dialog', 'El búho');
  await page.getByRole('button', { name: 'Seguir' }).click();
  await page.getByRole('button', { name: 'Seguir' }).click();
  await expect(game).toHaveAttribute('data-level', 'bridge');
  await expect.poll(draws, { timeout: 30_000 }).toBeGreaterThan(10);
  expect(await draws()).toBeLessThan(300);
  expect(Number(await game.getAttribute('data-triangles'))).toBeLessThan(250_000);
  const hud = page.locator('.mg-hud');
  await expect(hud).toContainText(/Nidos\s*1/);
  await expect(hud).toContainText(/Faros\s*0\/1/);
  // (The match running first.)
  await page.bringToFront();
  await expect(hud).not.toContainText('Tiempo0:00,0', { timeout: 30_000 });
  await expect(hud).toContainText(/Te notan a\s*5 m/);
  await page.keyboard.down('KeyF');
  await expect(hud).toContainText(/Te notan a\s*17 m/, { timeout: 10_000 });
  await page.keyboard.up('KeyF');
  expect(list).toEqual([]);
});
