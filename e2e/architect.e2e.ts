import { expect, test } from '@playwright/test';
import path from 'node:path';
import { errors } from './helpers';
import { compareWithReference, GRID, settledSignature } from './picture';

/**
 * THE ARCHITECT'S ROOM, DRAWN (the forge's S2, decision 0038): the Dojo's room of rooms and solids, with its surfaces'
 * pictures and the light that stays. Its light is worked out apart, in a worker, while the page draws (`data-baked`);
 * then the picture from its door, looking north to the balcony and the vault's door, is compared with its reference
 * (`architect-picture.json`, the forge's reference picture), and what a frame draws kept within the floor's budget.
 */
const REFERENCE = path.join(import.meta.dirname, 'architect-picture.json');

test('the architect’s room: its light worked out apart, the frame within the floor’s budget, the same picture as its reference', async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const list = errors(page);
  const game = page.locator('#game');
  // The help over the game, seen already (the picture is the game's).
  await page.addInitScript(() => localStorage.setItem('mg-dojo-hint-character-seen', '1'));
  await page.goto('jugar/dojo/architect/');
  await expect(game).toHaveAttribute('data-baked', 'yes', { timeout: 60_000 });
  expect(Number(await game.getAttribute('data-bake-rays'))).toBeGreaterThan(100_000);
  await expect.poll(async () => Number(await game.getAttribute('data-draws')), { timeout: 30_000 }).toBeGreaterThan(10);
  expect(Number(await game.getAttribute('data-draws'))).toBeLessThan(300);
  expect(Number(await game.getAttribute('data-triangles'))).toBeLessThan(50_000);
  const now = await settledSignature(page);
  const file = info.outputPath('architect-picture.png');
  await page.locator('#game canvas').first().screenshot({ path: file });
  await info.attach('architect picture', { path: file, contentType: 'image/png' });
  // Its middle, the vault's door under its lamp: lit.
  const middle = [7, 8].flatMap((j) => [15, 16].map((i) => 3 * (j * GRID[0] + i)));
  expect(middle.reduce((n, at) => n + now.cells[at]! + now.cells[at + 1]! + now.cells[at + 2]!, 0) / 12).toBeGreaterThan(15);
  compareWithReference(info, REFERENCE, now);
  expect(list).toEqual([]);
});
