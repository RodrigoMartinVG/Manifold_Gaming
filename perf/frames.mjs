// @ts-check
/* global requestAnimationFrame -- (it runs in the page, with `page.evaluate`) */
/**
 * THE FOREST'S FRAMES, MEASURED (the forest's F8, decision 0032: "frame times on both tiers in five places, bytes and GPU
 * memory, the reference picture's series"): a built site in Chromium without a window but with this machine's GPU
 * (ANGLE on Metal, as F0e's sweep), its frames not held to the screen's 60, at 1440 × 900. In five places of the forest's
 * games, on the floor tier and the high one: the mean time of a frame over 240 (the simulation's steps and the drawing,
 * as the page lives them), what handing it to the GPU costs the page (`data-render`), its draw calls and triangles, the
 * geometries and textures the GPU keeps; the bytes the page loaded to get there; and at the first place, the reference
 * picture (the knight on the bridge looking north), one for each tier, into `<out>`.
 *
 *   node perf/frames.mjs <built site folder> [pictures folder] [port]
 *
 * It writes `perf/results/frames.json`. Leave the machine still while it measures.
 */
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const dist = process.argv[2];
const out = process.argv[3];
const port = Number(process.argv[4] ?? 4420);
if (!dist) throw new Error('usage: node perf/frames.mjs <built site folder> [pictures folder] [port]');
const BASE = '/Manifold_Gaming/';
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.glb': 'model/gltf-binary',
};
const server = createServer(async (req, res) => {
  let file = decodeURIComponent((req.url ?? '/').split('?')[0] ?? '/');
  if (!file.startsWith(BASE)) return void res.writeHead(404).end();
  file = file.slice(BASE.length);
  if (file === '' || file.endsWith('/')) file += 'index.html';
  try {
    const body = await readFile(path.join(dist, file));
    res.writeHead(200, {
      'content-type': TYPES[/** @type {keyof typeof TYPES} */ (path.extname(file))] ?? 'application/octet-stream',
    });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(port, () => resolve(undefined)));

/** The five places: the page, which of its levels (its index, 0 the first), and where the knight is put. */
const PLACES = [
  {
    name: 'the bridge (the prologue)',
    page: 'jugar/prologo/',
    game: 'prologue',
    level: 0,
    put: 'set knight transform.position -5 7.8 0',
  },
  { name: 'the first lianas (the canopy)', page: 'jugar/copa/', game: 'canopy', level: 0, put: '' },
  {
    name: 'the ruins (the spring)',
    page: 'jugar/manantial/',
    game: 'spring',
    level: 1,
    put: 'set knight transform.position 131.5 12 -12',
  },
  { name: 'the lake (the spring)', page: 'jugar/manantial/', game: 'spring', level: 3, put: '' },
  { name: 'the old forest at night (the night)', page: 'jugar/noche/', game: 'night', level: 1, put: '' },
];
const TIERS = ['floor', 'high'];

const browser = await chromium.launch({
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync'],
});
const results = [];
for (const place of PLACES)
  for (const tier of TIERS) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    let bytes = 0;
    page.on('response', async (r) => {
      try {
        bytes += (await r.body()).length;
      } catch {
        // (A redirect or an aborted request has no body.)
      }
    });
    if (place.level > 0)
      await page.addInitScript(
        ([g, r]) =>
          localStorage.setItem(`manifold.${g}.progress`, JSON.stringify({ version: 1, started: true, reached: r, best: {} })),
        [place.game, place.level],
      );
    const recipe = ['wait 30', place.put, tier === 'high' ? 'view.quality high' : ''].filter(Boolean).join(';');
    await page.goto(`http://localhost:${port}${BASE}${place.page}#recipe=${encodeURIComponent(recipe).replace(/%20/g, '+')}`);
    if (place.level > 0) await page.locator('.mg-panel button').first().click({ timeout: 60_000 });
    else {
      await page.getByRole('button', { name: 'Jugar', exact: true }).click({ timeout: 60_000 });
      for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Seguir' }).click();
    }
    await page.waitForTimeout(6000);
    const ms = await page.evaluate(
      () =>
        new Promise((resolve) => {
          let n = 0;
          const start = performance.now();
          const tick = () => (++n === 240 ? resolve((performance.now() - start) / 240) : requestAnimationFrame(tick));
          requestAnimationFrame(tick);
        }),
    );
    const game = page.locator('#game');
    const read = async (name) => Number(await game.getAttribute(`data-${name}`));
    const row = {
      place: place.name,
      tier,
      // (What the page says it draws with: its tier, its glow and atmosphere.)
      quality: await game.getAttribute('data-quality'),
      glow: await game.getAttribute('data-glow'),
      atmosphere: await game.getAttribute('data-atmosphere'),
      frameMs: Number(/** @type {number} */ (ms).toFixed(2)),
      renderMs: await read('render'),
      draws: await read('draws'),
      triangles: await read('triangles'),
      geometries: await read('geometries'),
      textures: await read('textures'),
      megabytes: Number((bytes / 1e6).toFixed(2)),
    };
    results.push(row);
    console.log(JSON.stringify(row));
    if (out && results.length <= 2) {
      await mkdir(out, { recursive: true });
      await page.screenshot({ path: path.join(out, `f8-bridge-${tier}.jpg`), type: 'jpeg', quality: 82 });
    }
    await context.close();
  }
await browser.close();
server.close();
await mkdir('perf/results', { recursive: true });
await writeFile('perf/results/frames.json', JSON.stringify(results, null, 2) + '\n');
