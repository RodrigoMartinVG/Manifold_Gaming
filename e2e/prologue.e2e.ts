import { expect, test } from '@playwright/test';
import path from 'node:path';
import { errors } from './helpers';
import { compareWithReference, GRID, settledSignature } from './picture';

/**
 * THE PROLOGUE (the forest's F3e): the bridge, as the shell plays it. It is played to its end by
 * games/prologue/src/references/prologue.test.ts; here, the shell round it: its title, its look at dusk, its
 * lines, the light and the stags drawn, and its end, reached at once by a link that puts the knight at the spring.
 */
const atSpring = 'recipe=wait+1;set+knight+transform.position+-1+13+-158';

test('the prologue: its title at dusk, its lines, the valley drawn within the floor’s budget, and its end at the spring', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const list = errors(page);
  const game = page.locator('#game');
  await page.goto(`jugar/prologo/#${atSpring}`);
  await expect(game).toHaveAttribute('data-dialog', 'El puente', { timeout: 30_000 });
  await expect(game).toHaveAttribute('data-sky', '17.9');
  await page.getByRole('button', { name: 'Créditos' }).click();
  await expect(page.locator('.mg-panel')).toContainText('knight.glb: lo hace un guion de este proyecto, art/knight.py');
  await page.getByRole('button', { name: 'Volver' }).click();
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await expect(game).toHaveAttribute('data-dialog', 'Una voz');
  await page.getByRole('button', { name: 'Seguir' }).click();
  await page.getByRole('button', { name: 'Seguir' }).click();
  await expect(game).toHaveAttribute('data-level', 'bridge');
  // The valley drawn within the floor's budget: its ground, its trees, its cover, the stags, the light.
  await expect.poll(async () => Number(await game.getAttribute('data-draws')), { timeout: 30_000 }).toBeGreaterThan(10);
  expect(Number(await game.getAttribute('data-draws'))).toBeLessThan(300);
  expect(Number(await game.getAttribute('data-triangles'))).toBeLessThan(250_000);
  // At the spring at once (the link): done, and the guardian's lines.
  await expect(game).toHaveAttribute('data-dialog', 'El puente: listo', { timeout: 60_000 });
  expect(list).toEqual([]);
});

/**
 * THE REFERENCE PICTURE (decision 0032: "a recipe that loads the valley, puts the hero at the bridge's center looking
 * north and fixes the camera; a browser test keeps its capture at every stage"): the knight on the bridge, looking
 * north up the creek, the camera behind it. Its capture is kept with the run's output (and continuous integration keeps
 * every run's); its middle is not black (the forest's demo blacked out its screen with a NaN its glow spread: what
 * cannot be a colour is made one, 5.5a).
 *
 * (The forest's F10c) AND COMPARED with the reference, `reference-picture.json`: the canvas's mean colour in a grid of
 * 32 × 18 cells (what the game drew, not the page's words over it). Drawn by SwiftShader, as every browser test is here
 * and in continuous integration (playwright.config.ts), the same picture from frame to frame and run to run came within
 * 0.03 of 255 on average and 2.5 in its worst cell; the knight a metre further along the bridge, 5.9 and 141 cells past
 * 16. So it passes within 1.5 on average and with at most 6 cells (1%) past 16: what a frame's sway and another machine's
 * last bits move, not a change of the look. One on purpose (a model, a light, the camera) records it again:
 * `npx playwright test e2e/prologue.e2e.ts -g "reference picture" --update-snapshots` (with a port and a build of one's
 * own, CLAUDE.md).
 */
const atBridge = 'recipe=wait+1;set+knight+transform.position+-5+8.6+0;set+knight+character.facing+0+0+-1';
const REFERENCE = path.join(import.meta.dirname, 'reference-picture.json');

test('the reference picture: the knight on the bridge looking north, its middle not black, the same as its reference', async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const list = errors(page);
  const game = page.locator('#game');
  await page.goto(`jugar/prologo/#${atBridge}`);
  await page.getByRole('button', { name: 'Jugar', exact: true }).click({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Seguir' }).click();
  await page.getByRole('button', { name: 'Seguir' }).click();
  await expect(game).toHaveAttribute('data-level', 'bridge');
  await page.waitForTimeout(3000);
  // Settled: what loads slowly on a busy machine has loaded, the camera has come round behind the knight.
  const now = await settledSignature(page);
  const file = info.outputPath('reference-picture.png');
  const picture = await page.locator('#game canvas').first().screenshot({ path: file });
  expect(picture.length).toBeGreaterThan(10_000);
  await info.attach('reference picture', { path: file, contentType: 'image/png' });
  // Its middle: the 40 × 40 pixels round the centre, the cells that hold it.
  const middle = [7, 8].flatMap((j) => [15, 16].map((i) => 3 * (j * GRID[0] + i)));
  const brightness = middle.reduce((n, at) => n + now.cells[at]! + now.cells[at + 1]! + now.cells[at + 2]!, 0) / 12;
  expect(brightness).toBeGreaterThan(20);
  // Against its reference (or, asked to, recorded as it).
  compareWithReference(info, REFERENCE, now);
  expect(list).toEqual([]);
});

/**
 * (The forest's F8) THE HIGH TIER WITH ITS LOOK: switched to from the page (`view.quality high`), the prologue is drawn
 * through its finished image's passes (its glow, its vignette), not plain. Before, a change of tier dropped them and
 * nothing made them again: the reference picture's series found the high tier without its glow.
 */
test('the prologue on the high tier: drawn through its finished image’s passes, not plain', async ({ page }) => {
  test.setTimeout(120_000);
  const list = errors(page);
  const game = page.locator('#game');
  await page.goto('jugar/prologo/#recipe=view.quality+high');
  await expect(game).toHaveAttribute('data-dialog', 'El puente', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await page.getByRole('button', { name: 'Seguir' }).click();
  await page.getByRole('button', { name: 'Seguir' }).click();
  await expect(game).toHaveAttribute('data-quality', 'high');
  await expect(game).toHaveAttribute('data-atmosphere', 'on', { timeout: 30_000 });
  await expect(game).toHaveAttribute('data-finish', 'passes', { timeout: 30_000 });
  expect(list).toEqual([]);
});
