// @ts-check
/**
 * THE BUDGET SWEEP, RUN (the forest's F0e, decision 0032): the lab page `laboratorio/presupuesto` on a built site,
 * in Chromium without a window but with this machine's GPU (ANGLE on Metal: on a Mac the GPU is reached headless),
 * at 1440 × 900. It prints the table, where each sweep's curve crosses 12 ms (decision 0032's line for the frame's
 * budget, the rest of 16 ms left to the simulation and the page), and writes them to `perf/results/gpu.json`.
 *
 *   node perf/gpu-sweep.mjs <built site folder> [port]
 *
 * Leave the machine still while it measures: anything else on the GPU or the CPU is in its times.
 */
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const dist = process.argv[2];
const port = Number(process.argv[3] ?? 4420);
if (!dist) throw new Error('usage: node perf/gpu-sweep.mjs <built site folder> [port]');
const BASE = '/Manifold_Gaming/';
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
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

const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = /** @type {string[]} */ ([]);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${port}${BASE}laboratorio/presupuesto/?auto`);
  // (The parts of the look, each knob alone, are read after the sweeps, below.)
  const panel = page.locator('#panel');
  await panel.locator('[data-state="done"]').or(page.locator('#panel[data-state="done"]')).waitFor({ timeout: 900_000 });
  if (errors.length) throw new Error(errors.join('\n'));
  const gpu = await panel.getAttribute('data-gpu');
  const rows = await page.$$eval('tbody tr', (trs) =>
    trs.map((tr) => ({
      sweep: /** @type {HTMLElement} */ (tr).dataset.sweep ?? '',
      look: /** @type {HTMLElement} */ (tr).dataset.look ?? '',
      draws: Number(/** @type {HTMLElement} */ (tr).dataset.draws),
      triangles: Number(/** @type {HTMLElement} */ (tr).dataset.triangles),
      ms: Number(/** @type {HTMLElement} */ (tr).dataset.ms),
    })),
  );
  console.log(`GPU: ${gpu}`);
  for (const r of rows)
    console.log(
      `${r.look.padEnd(13)} ${r.sweep.padEnd(10)} ${String(r.draws).padStart(5)} calls ${String(r.triangles).padStart(8)} triangles ${r.ms.toFixed(2).padStart(7)} ms`,
    );
  /** Where a sweep's time crosses `line` ms, by straight lines between its points: by `key`, or null if it never does. */
  const crossing = (/** @type {typeof rows} */ points, /** @type {'draws' | 'triangles'} */ key, line = 12) => {
    for (let k = 1; k < points.length; k++) {
      const a = points[k - 1];
      const b = points[k];
      if (a && b && a.ms <= line && b.ms > line) return a[key] + ((line - a.ms) / (b.ms - a.ms)) * (b[key] - a[key]);
    }
    return null;
  };
  const at12 = Object.fromEntries(
    ['atmósfera', 'sin atmósfera'].map((look) => {
      const of = rows.filter((r) => r.look === look);
      return [
        look,
        {
          empty: of.find((r) => r.sweep === 'vacío')?.ms ?? null,
          draws: crossing(
            of.filter((r) => r.sweep === 'llamadas'),
            'draws',
          ),
          triangles: crossing(
            of.filter((r) => r.sweep === 'triángulos'),
            'triangles',
          ),
        },
      ];
    }),
  );
  const result = { gpu, when: new Date().toISOString(), rows, at12 };
  for (const [look, a] of Object.entries(at12))
    console.log(
      `${look}: empty ${a.empty?.toFixed(2)} ms; 12 ms at about ${a.draws?.toFixed(0) ?? '(never or always)'} draw calls, ${a.triangles?.toFixed(0) ?? '(never or always)'} triangles`,
    );
  // What each part of the look costs, the stage empty, at the tier's samples and resolution and with less.
  const parts = [];
  for (const [samples, ratio, fxaa] of [
    [4, 1, 0],
    [0, 1, 0],
    [0, 1, 1],
    [4, 0.75, 0],
    [0, 0.75, 0],
    [0, 0.75, 1],
  ]) {
    await page.goto(
      `http://localhost:${port}${BASE}laboratorio/presupuesto/?auto=parts&samples=${samples}&ratio=${ratio}&fxaa=${fxaa}`,
    );
    await page.locator('#panel[data-state="done"]').waitFor({ timeout: 300_000 });
    const got = await page.$$eval('tbody tr', (trs) =>
      trs.map((tr) => ({
        look: /** @type {HTMLElement} */ (tr).dataset.look ?? '',
        ms: Number(/** @type {HTMLElement} */ (tr).dataset.ms),
      })),
    );
    for (const g of got) {
      parts.push({ samples, ratio, fxaa: fxaa === 1, ...g });
      console.log(`samples ${samples}, ratio ${ratio}${fxaa ? ', fxaa' : ''}: ${g.look.padEnd(22)} ${g.ms.toFixed(2)} ms`);
    }
  }
  Object.assign(result, { parts });
  await mkdir(path.join(import.meta.dirname, 'results'), { recursive: true });
  await writeFile(path.join(import.meta.dirname, 'results', 'gpu.json'), `${JSON.stringify(result, null, 2)}\n`);
} finally {
  await browser.close();
  server.close();
}
