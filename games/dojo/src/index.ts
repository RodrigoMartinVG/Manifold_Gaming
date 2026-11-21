import { recipeFromLink } from '@manifold/commands';
import { ATTACK } from '@manifold/arms';
import { initPhysics } from '@manifold/core';
import { GHOST_PREFIX, mount, REPLAY_PREFIX, replayFromFragment, type InitialRecipe, type Mount } from '@manifold/presentation';
import { DojoCartridge } from './cartridge';
import { ROOMS } from './rooms';
import { DOJO_WORDS, dojoGoal, dojoHud, dojoTool } from './interface';
// The characters' models (stage 4a: the mannequin, shared with the other games).
import { CHARACTER_MODELS } from '@manifold/character/models';
import { KIT_MODELS } from '@manifold/kit/models';
import { ARMS_FEEL, ARMS_MODELS } from '@manifold/arms/models';
// The door (stage 3c), made by art/door.py: what the machines room's door is drawn with.
import door from '../assets/door.glb?url';
// The lamp (stage 3e), whole and broken, made by art/lamp.py.
import { SHINE } from '@manifold/forest';
import { mountStructures } from '@manifold/architect/view';
import { mountBeam } from '@manifold/forest/beam-view';
import { mountCover } from '@manifold/forest/cover';
import { mountCreatures } from '@manifold/forest/creatures-view';
import { FOREST_MODELS } from '@manifold/forest/look';
import { mountTrees } from '@manifold/forest/view';
import lamp from '../assets/lamp.glb?url';

export interface DojoOptions {
  /** The saved room it was entered through (`…/jugar/dojo/rain/`), if any. */
  room?: string;
  /** The site's base address (`/Manifold_Gaming/`): so the address bar shows the room when it is loaded. */
  base?: string;
}

/**
 * Starts the Dojo inside `container` (the site's `/jugar/dojo/` pages).
 *
 * The GAME decides where its recipes come from (decision 0010), in this order (the last one wins):
 *   1. each person's startup recipe (the console provides it);
 *   2. the room it was entered through;
 *   3. the link's (`#recipe=…`), the one `export` builds.
 * The world is born once, already configured. Before that, the physics loads (Rapier, in
 * WebAssembly: asynchronously).
 *
 * A link can also bring a replay (`#replay=…`: it plays, and checks at the end that it gave the same)
 * or a ghost to race (`#ghost=…`), stage 1c.
 */
export async function startDojo(container: HTMLElement, o: DojoOptions = {}): Promise<Mount> {
  await initPhysics();
  const replay = (await replayFromFragment(location.hash, REPLAY_PREFIX)) ?? undefined;
  const ghost = (await replayFromFragment(location.hash, GHOST_PREFIX)) ?? undefined;
  const recipes: InitialRecipe[] = [];
  const room = o.room ? ROOMS[o.room] : undefined;
  if (room) recipes.push({ from: `the room "${o.room}"`, text: room.text });
  const fromLink = recipeFromLink(location.hash);
  if (fromLink) recipes.push({ from: "the link's recipe", text: fromLink });

  const base = o.base ?? '/';
  return mount(DojoCartridge, container, {
    recipes,
    replay,
    ghost,
    // A lab: a free camera, and a click on an object inspects it.
    camera: 'orbit',
    // Its own button (the cartridge declares it): F, or X on a gamepad.
    buttons: [
      { action: 'dojo.throw', keys: ['KeyF'], pad: 2 },
      // (A click, while `view.camera aim` holds the mouse: `Mouse0`.)
      { action: ATTACK, keys: ['KeyX', 'Mouse0'], pad: 5 },
      // (The forest's F10a) The shield held up, in the mirrors (`dojo.shield on`): Q, or the left shoulder.
      { action: SHINE, keys: ['KeyQ'], pad: 4 },
    ],
    // Its models, by the name its appearances give (stage 2e).
    // (The forest's F10a: its mirrors, stones and the young stag, for the forest's rooms.)
    models: { ...CHARACTER_MODELS, ...KIT_MODELS, ...ARMS_MODELS, ...FOREST_MODELS, 'dojo.door': door, 'dojo.lamp': lamp },
    // Its words, its HUD and the box at the goal (stage 3i).
    words: DOJO_WORDS,
    hud: dojoHud,
    // (The forest's F3b, F3c) The valley room's trees, drawn in batches, and its ground's cover; (F10a) the young stag
    // and its legs, the shield's light.
    pieces: [dojoGoal, mountStructures, mountTrees, mountCover, mountCreatures, mountBeam],
    // What each character carries, drawn in its hands (stage 4c).
    tools: dojoTool,
    // How its weapons feel (stage 5.5g: the arms library's).
    feel: ARMS_FEEL,
    console: {
      game: 'dojo',
      rooms: ROOMS,
      roomUrl: (name) => `${base}jugar/dojo/${name}/`,
      examples: [
        'load course',
        'controls.scheme tank',
        'snapshot',
        'net',
        'dojo.spawn 0 5 0',
        'physics.gravity 0 -1.62 0',
        'show.physics on',
        'inspect 1',
      ],
    },
  });
}

export { DojoCartridge, ROOMS, DOJO_WORDS };
