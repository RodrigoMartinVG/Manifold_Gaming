import { facesOf } from './faces';
import { bakeLight, type BakedLamp, type BakedSky } from './light';
import { readStructure } from './map';
import { drawnFaces } from './trims';

/**
 * THE LIGHT, WORKED OUT APART (the forge's S2): a worker that bakes a structure's still light (`bakeLight`) while the
 * page goes on drawing, so a level's load never stops the frames (a room of the Dojo is a second of rays; a level, more).
 * Asked with the structure's lines, its place, its still lamps and its sky; it answers with the atlas, its light handed
 * over (not copied).
 */
export interface BakeAsk {
  readonly id: number;
  readonly lines: readonly string[];
  readonly at: [number, number, number];
  readonly lamps: readonly BakedLamp[];
  readonly sky: BakedSky;
}

const worker = globalThis as unknown as {
  addEventListener(type: 'message', listener: (e: { data: BakeAsk }) => void): void;
  postMessage(message: unknown, transfer: Transferable[]): void;
};

worker.addEventListener('message', ({ data }) => {
  const started = performance.now();
  const structure = readStructure(data.lines);
  const faces = facesOf(structure);
  const baked = bakeLight(structure, drawnFaces(structure, faces), data.lamps, data.sky, {
    at: data.at,
    occluders: faces.length,
  });
  worker.postMessage(
    { id: data.id, layout: baked.layout, light: baked.light, rays: baked.rays, ms: performance.now() - started },
    [baked.light.buffer],
  );
});
