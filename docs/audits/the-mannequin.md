# What assumes the mannequin (the forest's F1)

Decision 0032 asks, before the creatures (F5), the mount (F6) and the fairy (F9) bring bodies of other sizes, for an
audit of what assumes the mannequin, the games' character: a capsule 1.6 m tall (0.5 + 0.3), its rig
(`art/mannequin.py`), its hit parts and its clips. Stage 5.5's audit found the deepest part of it already (its S2:
"the 1.6 m capsule is written into the core") and 5.5e fixed it. This confirms that fix, read from the code on
2026-11-20, and lists what is left, each with the stage that first needs it.

## Fixed in 5.5e, confirmed

- **The body's frame is data.** Where the feet, the hands and the eyes are is derived once from the body's own shape
  (`frameOf`, `packages/core/src/character/body.ts`): a capsule's half height and radius, a box's half extents. The
  mannequin's numbers are only the fallback for a shape a character has never had (a height field, a compound).
- **The controller's settings are per character** (`CharacterSpec.controller`): the step, the snap, the slopes, the
  push, the hold; the mannequin's (`CHARACTER_SETTINGS`, `physics.ts`) when a game says nothing. A fox steps lower
  than a stag.
- **The mass a blast pushes** is the character's own (`mass`), `CHARACTER_MASS` when not said.
- **Standing is found with the body's own shape**, so a character whose body is not a capsule stands on things.
- **The metrics** (`metrics.ts`) are computed from a character's movement and shape, not the mannequin's.
- **The hit parts and the poses** come with the character's spec (`hits`, `poses`): the games' character brings the
  mannequin's (`@manifold/character`), another body brings its own.

## What still assumes it, and when it stops

| What                             | Where                                                                          | What it assumes                                                                         | Stage that changes it                                                                                                                                                                        |
| -------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The navigation's body            | `NAV_BODY`, `packages/bots/src/navigation.ts`                                  | One grid, for the mannequin's capsule, its step and its jump                            | F2: one grid per size of body (0032's piece 5), the mannequin's the first                                                                                                                    |
| The legs and arms the view moves | `feet.ts`, `hands.ts`, `ragdoll.ts`, `locomotion.ts` (`packages/presentation`) | The mannequin's bones (two of 0.36 m in a leg, 0.28 m to the elbow), its clips' strides | F5: a creature brings its rig's numbers as data, as the games' character brings its hit parts; a quadruped's legs are the simulation's (0032: kinematic, from its state) and drawn from them |
| The camera's distances           | `camera.ts`                                                                    | A body about 1.6 m tall: where it looks from and how far behind                         | F6: the mount, the first body the player drives that is not the mannequin, frames by its body's height                                                                                       |
| The model                        | `character.mannequin`, `@manifold/character`                                   | The games' character's look                                                             | F3's knight is a new model on the same skeleton (0032), so nothing changes for it                                                                                                            |
| The guard                        | `packages/arms/src/guard.ts`                                                   | A guard is the mannequin in dark red                                                    | Nothing to change: a guard is a games' character by design; the forest's creatures are new kinds, not guards                                                                                 |

Nothing in the simulation's hash assumes the mannequin any more except through the games' character's own numbers,
which are data in its spec. What is left is the view's rig and the navigation's one body, both planned where 0032
puts them.
