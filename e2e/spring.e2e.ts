import { expect, test } from '@playwright/test';
import { errors } from './helpers';

/**
 * THE SPRING (the forest's F5d): the adventure, as the shell plays it. Its levels (its two halves since the F10d) are
 * played to their goals by games/spring/src/references/spring.test.ts; here, the shell round them: its title, its
 * lines, its first half drawn within the floor's budget with its stones and its wolf, its HUD (the light, how far the
 * knight is noticed), the shield's light held up (noticed from farther), and a link that puts the knight in the
 * spring: a well in the middle of the first half, where the level goes on.
 */
const inSpring = 'recipe=wait+1;set+knight+transform.position+0+13+-165';

test('the spring: its title, its lines, its first half drawn within the floor’s budget, the light held up; the spring a well, the level going on', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const list = errors(page);
  const game = page.locator('#game');
  const draws = async () => Number(await game.getAttribute('data-draws'));
  await page.goto(`jugar/manantial/#${inSpring}`);
  await expect(game).toHaveAttribute('data-dialog', 'El manantial', { timeout: 30_000 });
  await expect(game).toHaveAttribute('data-sky', '18.4');
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await expect(game).toHaveAttribute('data-dialog', 'El guardián');
  await page.getByRole('button', { name: 'Seguir' }).click();
  await page.getByRole('button', { name: 'Seguir' }).click();
  await expect(game).toHaveAttribute('data-level', 'light');
  await expect.poll(draws, { timeout: 30_000 }).toBeGreaterThan(10);
  expect(await draws()).toBeLessThan(300);
  expect(Number(await game.getAttribute('data-triangles'))).toBeLessThan(250_000);
  // Its HUD: the light, and how far the knight is noticed (quiet, 5 m); the shield held up, seen from 17 m, its light spent.
  const hud = page.locator('.mg-hud');
  await expect(hud).toContainText('Luz');
  // (The match running first: with other pages at work beside it, it once had not taken a step yet.)
  await page.bringToFront();
  await expect(hud).not.toContainText('Tiempo0:00,0', { timeout: 30_000 });
  await expect(hud).toContainText(/Te notan a\s*5 m/);
  await page.keyboard.down('KeyF');
  await expect(hud).toContainText(/Te notan a\s*17 m/, { timeout: 10_000 });
  await page.keyboard.up('KeyF');
  await expect(hud).toContainText(/Te notan a\s*5 m/, { timeout: 10_000 });
  // In the spring, a well: the level goes on.
  await page.waitForTimeout(2000);
  await expect(game).not.toHaveAttribute('data-dialog', /listo/);
  expect(list).toEqual([]);
});
