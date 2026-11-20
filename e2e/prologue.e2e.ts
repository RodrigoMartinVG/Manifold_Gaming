import { expect, test } from '@playwright/test';
import { errors } from './helpers';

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
 * north up the creek, the camera behind it. Its capture is kept with the run's output; its middle is not black (the
 * forest's demo blacked out its screen with a NaN its glow spread: what cannot be a colour is made one, 5.5a).
 */
const atBridge = 'recipe=wait+1;set+knight+transform.position+-5+8.6+0;set+knight+character.facing+0+0+-1';

test('the reference picture: the knight on the bridge looking north, its middle not black', async ({ page }, info) => {
  test.setTimeout(120_000);
  const list = errors(page);
  const game = page.locator('#game');
  await page.goto(`jugar/prologo/#${atBridge}`);
  await page.getByRole('button', { name: 'Jugar', exact: true }).click({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Seguir' }).click();
  await page.getByRole('button', { name: 'Seguir' }).click();
  await expect(game).toHaveAttribute('data-level', 'bridge');
  await page.waitForTimeout(3000);
  const picture = await page
    .locator('#game canvas')
    .first()
    .screenshot({ path: info.outputPath('reference-picture.png') });
  expect(picture.length).toBeGreaterThan(10_000);
  // Read in a frame, right after the game drew it (the canvas keeps its picture only until it is shown).
  const middle = await page.evaluate(
    () =>
      new Promise<number>((done) =>
        requestAnimationFrame(() => {
          const canvas = document.querySelector<HTMLCanvasElement>('#game canvas')!;
          const copy = document.createElement('canvas');
          copy.width = canvas.width;
          copy.height = canvas.height;
          const c = copy.getContext('2d')!;
          c.drawImage(canvas, 0, 0);
          const d = c.getImageData(Math.floor(canvas.width / 2) - 20, Math.floor(canvas.height / 2) - 20, 40, 40).data;
          let sum = 0;
          for (let k = 0; k < d.length; k += 4) sum += d[k]! + d[k + 1]! + d[k + 2]!;
          done(sum / (d.length / 4) / 3);
        }),
      ),
  );
  expect(middle).toBeGreaterThan(20);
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
