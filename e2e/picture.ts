import { expect, type Page, type TestInfo } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

/**
 * A REFERENCE PICTURE (the forest's F10c; shared since the forge's S2): the canvas's mean colour in a grid of 32 × 18 cells
 * (what the game drew, not the page's words over it), compared with a reference kept as JSON. Drawn by SwiftShader, as
 * every browser test is here and in continuous integration, the same picture from frame to frame and run to run comes
 * within 0.03 of 255 on average; a change of the look (the knight a metre on) moves it by about 6 and many cells. So it
 * passes within 1.5 on average and with at most 6 cells (1%) past 16. One changed on purpose records it again:
 * `--update-snapshots`.
 */
export const GRID = [32, 18] as const;
export const TOLERANCE = { mean: 1.5, cell: 16, cells: 6 } as const;

/** The canvas's picture, in a frame right after the game drew it: its size and each cell's mean red, green and blue. */
export const signature = (page: Page) =>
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
export function difference(a: number[], b: number[]) {
  let sum = 0;
  let far = 0;
  for (let i = 0; i < a.length; i += 3) {
    const d = [0, 1, 2].map((k) => Math.abs(a[i + k]! - b[i + k]!));
    sum += d[0]! + d[1]! + d[2]!;
    if (Math.max(...d) > TOLERANCE.cell) far++;
  }
  return { mean: sum / a.length, far };
}

/** The picture once it has settled: two pictures half a second apart the same (what loads slowly has loaded). */
export async function settledSignature(page: Page) {
  let now = await signature(page);
  for (let k = 0; k < 20; k++) {
    await page.waitForTimeout(500);
    const next = await signature(page);
    const moved = difference(now.cells, next.cells);
    now = next;
    if (moved.mean < TOLERANCE.mean / 3 && moved.far === 0) break;
  }
  return now;
}

/** Compared with its reference (or, asked to, recorded as it); the difference noted on the test. */
export function compareWithReference(info: TestInfo, reference: string, now: { size: [number, number]; cells: number[] }) {
  if (info.config.updateSnapshots === 'all' || info.config.updateSnapshots === 'changed') {
    writeFileSync(reference, JSON.stringify({ grid: GRID, size: now.size, cells: now.cells }) + '\n');
    info.annotations.push({ type: 'recorded', description: reference });
    return;
  }
  expect(existsSync(reference), `${reference}: none yet (record it with --update-snapshots)`).toBe(true);
  const kept = JSON.parse(readFileSync(reference, 'utf8')) as { size: [number, number]; cells: number[] };
  expect(now.size).toEqual(kept.size);
  const d = difference(kept.cells, now.cells);
  info.annotations.push({ type: 'difference', description: `mean ${d.mean.toFixed(2)}, cells past ${TOLERANCE.cell}: ${d.far}` });
  expect(d.mean, 'the mean difference from the reference picture').toBeLessThan(TOLERANCE.mean);
  expect(d.far, `cells further than ${TOLERANCE.cell} from the reference picture`).toBeLessThanOrEqual(TOLERANCE.cells);
}
