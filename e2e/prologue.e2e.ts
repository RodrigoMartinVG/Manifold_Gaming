import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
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
const GRID = [32, 18] as const;
const TOLERANCE = { mean: 1.5, cell: 16, cells: 6 } as const;

/** The canvas's picture, in a frame right after the game drew it: its size and each cell's mean red, green and blue. */
const signature = (page: Page) =>
  page.evaluate(
    ([W, H]) =>
      new Promise<{ size: [number, number]; cells: number[] }>((done) =>
        requestAnimationFrame(() => {
          const canvas = document.querySelector<HTMLCanvasElement>('#game canvas')!;
          const copy = document.createElement('canvas');
          copy.width = canvas.width;
          copy.height = canvas.height;
          const c = copy.getContext('2d')!;
          c.drawImage(canvas, 0, 0);
          const { data, width, height } = c.getImageData(0, 0, canvas.width, canvas.height);
          const cells: number[] = [];
          for (let j = 0; j < H; j++)
            for (let i = 0; i < W; i++) {
              let [r, g, b, n] = [0, 0, 0, 0];
              for (let y = Math.floor((j * height) / H); y < Math.floor(((j + 1) * height) / H); y++)
                for (let x = Math.floor((i * width) / W); x < Math.floor(((i + 1) * width) / W); x++, n++) {
                  const at = 4 * (y * width + x);
                  [r, g, b] = [r + data[at]!, g + data[at + 1]!, b + data[at + 2]!];
                }
              // (To a tenth: the file stays small, and a tenth is far under what a cell may move.)
              cells.push(...[r, g, b].map((v) => Math.round((10 * v) / n) / 10));
            }
          done({ size: [canvas.width, canvas.height], cells });
        }),
      ),
    GRID,
  );

/** How far two pictures are: the mean difference of every cell's colours, and how many cells differ past `cell` in any. */
function difference(a: number[], b: number[]) {
  let sum = 0;
  let far = 0;
  for (let i = 0; i < a.length; i += 3) {
    const d = [0, 1, 2].map((k) => Math.abs(a[i + k]! - b[i + k]!));
    sum += d[0]! + d[1]! + d[2]!;
    if (Math.max(...d) > TOLERANCE.cell) far++;
  }
  return { mean: sum / a.length, far };
}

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
  // Settled: two pictures half a second apart the same (what loads slowly on a busy machine has loaded, the camera has
  // come round behind the knight).
  let now = await signature(page);
  for (let k = 0; k < 20; k++) {
    await page.waitForTimeout(500);
    const next = await signature(page);
    const moved = difference(now.cells, next.cells);
    now = next;
    if (moved.mean < TOLERANCE.mean / 3 && moved.far === 0) break;
  }
  const file = info.outputPath('reference-picture.png');
  const picture = await page.locator('#game canvas').first().screenshot({ path: file });
  expect(picture.length).toBeGreaterThan(10_000);
  await info.attach('reference picture', { path: file, contentType: 'image/png' });
  // Its middle: the 40 × 40 pixels round the centre, the cells that hold it.
  const middle = [7, 8].flatMap((j) => [15, 16].map((i) => 3 * (j * GRID[0] + i)));
  const brightness = middle.reduce((n, at) => n + now.cells[at]! + now.cells[at + 1]! + now.cells[at + 2]!, 0) / 12;
  expect(brightness).toBeGreaterThan(20);
  // Against its reference (or, asked to, recorded as it).
  if (info.config.updateSnapshots === 'all' || info.config.updateSnapshots === 'changed') {
    writeFileSync(REFERENCE, JSON.stringify({ grid: GRID, size: now.size, cells: now.cells }) + '\n');
    info.annotations.push({ type: 'recorded', description: REFERENCE });
  } else {
    expect(existsSync(REFERENCE), `${REFERENCE}: none yet (record it with --update-snapshots)`).toBe(true);
    const reference = JSON.parse(readFileSync(REFERENCE, 'utf8')) as { size: [number, number]; cells: number[] };
    expect(now.size).toEqual(reference.size);
    const d = difference(reference.cells, now.cells);
    info.annotations.push({
      type: 'difference',
      description: `mean ${d.mean.toFixed(2)}, cells past ${TOLERANCE.cell}: ${d.far}`,
    });
    expect(d.mean, 'the mean difference from the reference picture').toBeLessThan(TOLERANCE.mean);
    expect(d.far, `cells further than ${TOLERANCE.cell} from the reference picture`).toBeLessThanOrEqual(TOLERANCE.cells);
  }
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
