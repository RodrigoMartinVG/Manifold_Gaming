import { expect, test } from '@playwright/test';
import { errors } from './helpers';

/**
 * THE FORGE (the forge's S3, decision 0038): its page on the games' shell, its range in first person: the title, the
 * opening's lines, the level with its light worked out apart, what a frame draws within the floor's budget, the HUD
 * naming the weapon in the hands and what it holds, and a slot's key raising another.
 */
test('the forge: its range in first person, its light worked out, the frame within budget, a weapon raised by its key', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const list = errors(page);
  const game = page.locator('#game');
  await page.addInitScript(() => localStorage.setItem('mg-forge-hint-seen', '1'));
  await page.goto('jugar/forja/');
  await expect(game).toHaveAttribute('data-dialog', 'La forja', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await page.getByRole('button', { name: 'Seguir' }).click();
  await page.getByRole('button', { name: 'Seguir' }).click();
  await expect(game).toHaveAttribute('data-level', 'range');
  await expect(game).toHaveAttribute('data-baked', 'yes', { timeout: 60_000 });
  await expect.poll(async () => Number(await game.getAttribute('data-draws')), { timeout: 30_000 }).toBeGreaterThan(10);
  expect(Number(await game.getAttribute('data-draws'))).toBeLessThan(300);
  expect(Number(await game.getAttribute('data-triangles'))).toBeLessThan(50_000);
  const hud = page.locator('.mg-hud');
  await expect(hud).toContainText('martillo');
  await page.keyboard.press('Digit2');
  await expect(hud).toContainText('remachadora 12/36');
  expect(list).toEqual([]);
});
