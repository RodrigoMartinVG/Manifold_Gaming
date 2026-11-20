import { moveCharacter } from './character';
import { remember } from './systems/history';
import { illuminate } from './features/light';
import { fly } from './systems/projectiles';
import { readBack } from './systems/readback';
import { compute } from './systems/signals';
import { sense } from './systems/zones';
import { shatter } from './systems/breaks';
import { move, spin } from './systems/kinematics';
import { tell } from './systems/story';
import { OWNED, WORD } from './words';
import { STEP, type World } from './world';

/**
 * A SYSTEM (stage R2): one part of the step, a function of the world, run at every step in its place. The
 * engine's are the step's twelve phases (`PHASES`); a mechanism that needs one of its own (a rope, buoyancy, a
 * creature's legs) is a system put right after or right before a named one, and the game that uses it declares
 * it (`Cartridge.systems`): the engine gives the mechanism, the game chooses it (decision 0000). Its package's
 * version goes in that game's `versions`, as any library rule's.
 */
export interface System {
  /** Its name: a word, or words joined by dots for a package's (`forest.rope`), one in its schedule. */
  readonly name: string;
  /** Where it runs: right after this one (an engine's phase, or a system declared before it)… */
  readonly after?: string;
  /** …or right before this one. One of the two. */
  readonly before?: string;
  run(world: World): void;
}

/** A system's name: a word, or words joined by dots (a package's: `forest.rope`). */
const isSystemName = (name: string) => WORD.test(name) || OWNED.test(name);

/**
 * THE ENGINE'S SYSTEMS (stage 2.5b's phases; one module each since 5.5e, `systems/`, the light in `features/light/` since R5), in the order they always
 * run:
 *
 *   1. spin: what spins without a body turns here;
 *   2. kinematics: every kinematic body gets the velocity of this step (a moving platform, the one
 *      that takes it where it has to be at its end, stage 2d);
 *   3. characters: each one decides where it can go, with what its player asks for (character.ts);
 *   4. physics: Rapier advances one step (gravity, collisions, bounces; the characters move);
 *   4b. breaks: what a hit with enough energy touched breaks (stage 3e), read with the velocities the
 *      bodies came with, before the next phase reads the ones the hit left;
 *   5. readBack: every moving body's pose and velocities go to its components;
 *   5b. history: every character's pose, as it ends this step, at the end of its history (stage 4c,
 *      decision 0022): what a shot looks back at;
 *   5c. projectiles: each one a segment of ray on, and what it strikes it hurts (stage 4c);
 *   6. zones: who came into each zone, and who left (stage 2a);
 *   7. light: every lamp on or off as its signal was, how lit every character is, and who every watcher
 *      sees (stage 3d);
 *   8. signals: every signal, from what the zones noticed and the watchers saw, in the order declared
 *      (stage 3c, decision 0018); mechanisms and lamps read them at the next step.
 *   9. story: an active objective whose signal is on is done, and the one after it becomes active; a
 *      scene whose signal is on plays, once (stage 4f).
 *
 * A game hooks in around them (`Cartridge.beforeStep` before, `onStep` after, decision 0000), and the systems
 * it declares go between them, each in its named place.
 */
export const ENGINE_SYSTEMS: readonly System[] = [
  { name: 'spin', run: spin },
  { name: 'kinematics', run: move },
  {
    name: 'characters',
    run: (world) => {
      for (const e of world.with('character')) if (e.body?.type === 'character') moveCharacter(world, e, STEP);
    },
  },
  { name: 'physics', run: (world) => world.physics.step() },
  { name: 'breaks', run: shatter },
  { name: 'readBack', run: readBack },
  { name: 'history', run: remember },
  { name: 'projectiles', run: fly },
  { name: 'zones', run: sense },
  { name: 'light', run: illuminate },
  { name: 'signals', run: compute },
  { name: 'story', run: tell },
];

/**
 * THE STEP'S SCHEDULE (stage R2): the engine's systems, and a game's put each in its place, in the order they
 * run. Several after one place run in the order declared, after it; several before one, in the order declared,
 * before it; one may name another declared before it. Checked when it is made: a name that is no word or is
 * there twice, a place both or neither, a place no system has.
 */
export function scheduleOf(added: readonly System[] = []): readonly System[] {
  const out = [...ENGINE_SYSTEMS];
  for (const s of added) {
    if (!isSystemName(s.name)) throw new Error(`"${s.name}" is not a system's name: a word, or words joined by dots`);
    if (out.some((x) => x.name === s.name)) throw new Error(`a system named "${s.name}" is in the step already`);
    const place = s.after ?? s.before;
    if ((s.after === undefined) === (s.before === undefined))
      throw new Error(`the system "${s.name}" runs after one or before one: one of the two`);
    const at = out.findIndex((x) => x.name === place);
    if (at < 0)
      throw new Error(`the system "${s.name}" goes ${s.after ? 'after' : 'before'} "${place}", and no system is named so`);
    if (s.after !== undefined) {
      // After the place, and after what was put after it already (or after one of those): the order declared.
      const hanging = new Set([s.after]);
      let end = at + 1;
      while (end < out.length && out[end]!.after !== undefined && hanging.has(out[end]!.after!)) hanging.add(out[end++]!.name);
      out.splice(end, 0, s);
    } else out.splice(at, 0, s);
  }
  return out;
}
