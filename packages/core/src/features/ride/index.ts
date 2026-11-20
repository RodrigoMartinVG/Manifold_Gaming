import { quat, vec3, type Vec3 } from '@manifold/common';
import { pressed } from '../../input';
import type { System } from '../../schedule';
import type { Entity } from '../../types';
import type { World } from '../../world';

/**
 * RIDING, A FEATURE OF ITS OWN (the forest's F6, decision 0032: "a character that rides another: the inputs routed, the
 * prediction moved to the mount (a horse, a car)"; born as a module, decision 0036): a system the game puts in its
 * schedule, after the physics' places are read back (`Cartridge.systems`: so the seat is where the mount really is).
 *
 * - **On:** a character that presses `use` within `MOUNT_REACH` of a mount nobody rides gets on. It gives up its body
 *   (kept as its shape in `riding`, to take back) and rides; the mount's character is driven from then on by its
 *   rider's player (`rider`: its senses read that player's inputs).
 * - **Riding:** once the mount has moved, the rider is put on its mount's seat (in the mount's frame: its −Z where it
 *   looks), looking where its mount looks, still.
 * - **Off:** `use` again, or the mount gone: it takes its body back beside its mount (on the side that is free) and
 *   drives itself again.
 *
 * Everything is in the state (the rider's `riding`, the mount's `mount.rider` and its character's `rider`), so a
 * prediction re-simulates the two together (`resimulateOwn` takes the mount as one's own while it is ridden).
 */
export const MOUNT_REACH = 1.8;

/** A mount's frame: where it looks (flat), its right, its up. */
function frameOf(mount: Entity): { ahead: Vec3; right: Vec3; up: Vec3 } {
  const up: Vec3 = [0, 1, 0];
  const f = mount.character?.facing ?? quat.rotate(mount.transform!.rotation, [0, 0, -1]);
  const ahead = vec3.normalize(vec3.onPlane(f, up));
  return { ahead, right: vec3.cross(ahead, up), up };
}

/** Where a mount's seat is in the world. */
export function seatOf(mount: Entity): Vec3 {
  const { ahead, right, up } = frameOf(mount);
  const s = mount.mount!.seat;
  return vec3.add(
    mount.transform!.position,
    vec3.add(vec3.add(vec3.scale(right, s[0]), vec3.scale(up, s[1])), vec3.scale(ahead, -s[2])),
  );
}

function getOn(world: World, rider: Entity, mount: Entity) {
  const c = rider.character!;
  c.riding = { mount: mount.id, shape: rider.body!.shape };
  c.mode = 'ride';
  c.velocity = [0, 0, 0];
  world.take(rider, 'body');
  mount.mount!.rider = rider.id;
  mount.character!.rider = c.player;
  rider.transform!.position = seatOf(mount);
}

function getOff(world: World, rider: Entity, mount: Entity | undefined) {
  const c = rider.character!;
  const riding = c.riding!;
  let at: Vec3 = [...rider.transform!.position];
  if (mount?.transform) {
    // Beside it, on its right, or its left if something is there, at its middle's height.
    const { right } = frameOf(mount);
    const from = mount.transform.position;
    const side = 1.6;
    const free = (way: Vec3) => !world.castRay(from, way, side, { skip: mount.id });
    const way = free(right) ? right : vec3.scale(right, -1);
    at = vec3.add(from, vec3.scale(way, side));
    mount.mount!.rider = null;
    delete mount.character!.rider;
  }
  delete c.riding;
  c.mode = 'air';
  rider.transform!.position = at;
  world.give(rider, 'body', { type: 'character', shape: riding.shape });
}

/** A rider put off its mount at once (its game's: dimmed, sent back), its body back beside it; nothing if it rides none. */
export function dismount(world: World, rider: Entity) {
  const riding = rider.character?.riding;
  if (riding) getOff(world, rider, world.entities.get(riding.mount));
}

export const RIDE_SYSTEM: System = {
  name: 'ride',
  after: 'readBack',
  run(world) {
    for (const e of world.with('character')) {
      const c = e.character;
      if (!e.transform) continue;
      if (c.riding) {
        const mount = world.entities.get(c.riding.mount);
        if (!mount?.mount || !mount.transform || pressed(world, c.player, 'use')) {
          getOff(world, e, mount);
          continue;
        }
        e.transform.position = seatOf(mount);
        c.facing = [...frameOf(mount).ahead];
        c.velocity = [0, 0, 0];
        continue;
      }
      if (e.mount || !e.body || !pressed(world, c.player, 'use')) continue;
      const here = e.transform.position;
      for (const m of world.with('mount')) {
        if (m.mount.rider !== null || !m.transform) continue;
        const d = vec3.sub(m.transform.position, here);
        if (Math.sqrt(d[0] * d[0] + d[2] * d[2]) <= MOUNT_REACH && Math.abs(d[1]) < 2) {
          getOn(world, e, m);
          break;
        }
      }
    }
  },
};
