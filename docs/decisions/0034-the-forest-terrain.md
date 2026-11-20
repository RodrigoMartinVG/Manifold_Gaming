# 0034. The forest's terrain: a height field by reference, generated from a layout, its own navigation

- **Status:** accepted (2026-11-20), under the author's instruction to go through the forest following these
  recommendations ("avanza hasta terminar, en caso de duda considera tus recomendaciones")
- **Date:** 2026-11-20 (the forest's F1, from F0's measures)

## Context

Decision 0032 listed the valley's terrain as eleven pieces and left four choices to F1, once F0 had measured: the
terrain's format, its generator, its navigation and its caves. F0 measured (its report, `etapa-f0`):

- A height field behind the physics boundary (`heightfield`, F0a) steps to the same hash in Node, Chromium, Firefox
  and WebKit, with its cells' edges as they come and fixed. Fixed, a ball or a box crossing a cell's edge no longer
  hops (22 and 55 cm as they come, under 1 cm fixed); the character's controller is unaffected either way (F0b). A
  step on 501 × 501 heights with fifty things and a character costs 0.66 to 0.75 ms fixed (3.8 times a box floor's).
- With the heights inside an entity, as every shape's numbers are, the world's hash takes 27 to 30 ms; Rapier's own
  snapshot carries the field as 1.26 MB, and the entities as text 4.7 MB.
- The character on slopes of 5° to 28° behaves as on a box turned as much, never leaves the ground, and goes at the
  plan's speed asked for across and down a slope; up it, the velocity is slid along the surface (cos² θ over the
  plan).
- Today's navigation cannot build the valley: it samples the tops of boxes only and refuses more than 90,000 cells,
  and a capsule cast against a height field costs 20 to 30 µs (ten times one against a box): about 155 s for the
  valley's million cells. With the terrain answering for its own cells and the physics asked only near the other
  things, with the terrain left out of the question (7 µs), the whole valley takes 3.6 s and a region of 32 m 13 ms.
- Trees as compound bodies weigh 19 KB each in Rapier's snapshot (39 MB for 2,000), against 0.7 KB a box.

## Decision

### The shape: a height field, its edges fixed

The valley's ground is one `heightfield` body with `fixEdges` (Rapier's `FIX_INTERNAL_EDGES`): what rolls and slides
on it does not hop at a cell's edge, it costs less than the edges as they come, and the four runtimes agree on both.

### The format: a `terrain` line, the heights by reference

- **A resource by reference** (the roadmap's R3): large data that never changes is kept once in the world, named by
  its hash (`world.resources`), and what an entity holds is the name. The world's hash and its snapshots carry the
  name, never the numbers: the hash of a valley costs what the hash of a reference costs. The physics gets the
  numbers when the body is made. A resource is plain data (an array of numbers and their sizes), so any part of the
  simulation can read it (the navigation, the wind from the relief, the water's level).
- **The height field's shape refers to its heights** (`{ kind: 'heightfield', heights: <resource name>, … }`); the
  form with the heights inline stays for small fields and the tests.
- **A `terrain` line in the level** (level format, the next version): the generator's name and its parameters, or
  later a file, its size, its cells and where it is; `level.export` writes the line back, never the heights. The
  world makes the resource from the line when the level is built, so a replay, a save and a joined match rebuild it
  from the same line, and its hash is checked against the one the level records.
- **Snapshots carry the reference.** Rapier's snapshot still holds the field's collider (1.26 MB). A snapshot
  without the static collision is the physics snapshot's own decision, due before phase 6 (joining a started match),
  where F0's numbers are its context: the field's 1.26 MB, and 19 KB a compound tree.

### The generator: from a seed and a layout, in the engine's arithmetic

- **In the simulation, not a file,** while it is fast enough: a valley's heights are made from its line in the step's
  arithmetic (integer-hash value noise, sums and products, no `sin` or `pow`), the same bits in every runtime, as
  3k's dungeons are made. A file comes only if a generated valley stops being fast enough or a script has to shape
  it; then it is made by a script (decision 0015), named by its hash.
- **A layout as data:** octaves of noise for the relief, places flattened (a center, a radius, a height, a blend),
  a creek carved along a curve (its points, its width and depth: the curve is data for the water and the navigation
  too), and a rim of hills rising toward the edge. Its module lives in the engine (`terrain` in the core): any outdoor
  level uses it; the valley's own layout is the forest's library's.
- **h and ∇h are the engine's,** read from the resource by bilinear interpolation over the field's cells (what the
  physics uses between corners is the cells' two triangles; the difference is under the controller's gap for the
  valley's slopes, and nothing in the simulation depends on it but the navigation's sampling).

### The navigation: the terrain answers for its own cells, by regions

- **Terrain cells are computed:** a cell's height from h, walkable where |∇h| ≤ tan θ_max, with θ_max = 30° (the
  gym's standing slope, which the controller holds: F0b), and the physics asked only where something else stands
  near it, with the terrain left out of the question. The rest of a level (boxes, kit pieces, maps) is sampled as
  today.
- **By regions of 32 m** (64 × 64 cells), each built when a brain first needs it, within the navigation's budget per
  step (a region took 13 ms); a path across the valley is planned over the regions first, through portals (the
  walkable cells along a region's border with the next), then inside the few it crosses.
- **One grid per size of body:** the mannequin's first; a creature's when F5 brings it.
- **Today's builder stays for levels of boxes,** with its limit; a level with a terrain line is navigated the new way.

### Caves: rock pieces over cuts in the field

A height field has no ceilings and Rapier 0.21 cannot hole one. A cave's mouth is a kit piece of rock (its collision
from its script, as the kit's) set over a steep cut in the field; its inside is pieces too. The valley stays one world:
no load between levels (0032's piece 11: the simulation keeps the whole valley).

### Slopes: the controller's law stays

Across and down a slope, the plan's speed asked for; up it, slid along the surface. It is the engine's mechanism; a
game that wants another (the canopy may) asks for it as a parameter of its movement (a speed by slope), never a fork
of the controller.

## Alternatives considered

- **The heights in the entity, as now.** 27 to 30 ms of hash every time the world's hash is taken (every few steps
  in a match, every replay's end): out of the step's budget by itself.
- **A file from the start.** A script-made file is what 0032 allows; generating in the step is smaller to ship (the
  line, not a megabyte), checked by the same hash, and enough while it is fast.
- **Navigation through the physics, at scale.** 155 s for the valley, and ten times the cost per question near the
  ground; the terrain knows its heights.
- **Caves as loads between levels.** The valley is one world, and the simulation keeps it whole.

## Consequences

- R3 is built in F2 with the `terrain` line; the level format goes up a version, the simulation's only where the
  height field is (no reference replay has one, so none changes).
- `packages/bots` gains terrain cells, regions and portals, and grids by body size; `NAV_BODY` stays the first body.
- The physics snapshot's decision (before phase 6) inherits F0's numbers.
