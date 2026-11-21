# 0038. The forge: a classic shooter, done with care, before networking

- **Status:** accepted (2026-11-21), on the author's request to make it and to decide doubts by my recommendations (as
  for the forest: "en caso de duda considerá tus recomendaciones"); each recommendation is said as one below, open to
  the author's revision at any stage.
- **Date:** 2026-11-21

## Context

The forest is done (F0 to F10). The author, the same day:

> por ahora dejémoslo así... pero antes de la fase de networking... quiero crear un shooter clásico 2.0 incorporando
> todo lo que hemos aprendido y desarrollado... pero esta vez tiene que tener mejores gráficos y cuidar cada detalle,
> los niveles tienen que ser realmente mucho más complejos, del estilo del Doom 2, o del Quake o incluso del Unreal...
> busca información sobre niveles y mapas para crear unos cuantos niveles avanzados. Las armas también tienen que tener
> muchos detalles cuidados. Los bots tienen que ser de varios tipos con diferentes comportamientos y diferentes formas,
> incluso por qué no algunos monstruos. Tiene que haber cosas que se destruyan. etc, etc, etc...

and, after: "investigá también qué otras cosas o características tienen los shooters que nosotros hemos omitido". "Por
ahora dejémoslo así" answers the two questions F10 left: the edge jump stays as it is, and phase 6 waits.

**What exists** (read from the code on 2026-11-21). Phase 5's shooter, the wall (`games/wall`), is a good start and a
low ceiling. It has four levels of floors over floors, keys and their doors, secrets, a recap, ten weapons with magazines,
ammunition and slots, the feel of 5i to 5o (kick, shake, flash, hit markers), and four enemy roles with fair-bot rules.
Its ceiling is in three places:

- **The levels are made of the kit:** walls 3 or 6 m high on a grid of a meter, drawn as ASCII plans
  (`levelFromPlan`). No room can have its own height, no wall an angle, no window a sill; every picture repeats each
  meter.
- **Every enemy is the mannequin:** one body, one brain (`arms.guard`) with four sets of numbers.
- **The look is flat:** colours and one picture a material, real lights only (six at once on the floor tier), no light
  that stays where a lamp puts it.

**What the research found** ([the research](../research/classic-shooters.md), two passes, its sources there): the
classics' levels are built on a few rules that can be learned and kept (contrast; landmarks; what is seen can be reached;
keys and locks; loops that bring the player back; windows over what comes later; height; ambushes that are telegraphed;
secrets that pay; the weapon placed before the fight it is for), and on numbers that translate to ours by body scale and
by seconds, not by copying. And a list of what a classic shooter has that we do not; ten of them essential.

## Decision

### A world of its own, before networking: the forge

**The forge** is a phase of its own between the forest and phase 6, named and not numbered, as the forest is. Its stages
are **S0 to S10** (below). It starts now; phase 6 waits for it.

**The game: _La forja_ (the forge).** Deep inside a mountain, the forge-city of a guild of makers who are gone. Its
machines still keep it. Something woke in its first furnace: living slag, which crawls up out of the deep and takes over
what it touches. The player goes down into it, level by level, to put out the Heart. An original world: no level, monster,
weapon or name is any game's; the research gives the principles, the game is Manifold's own. One person, first person,
six levels in one descent, each its own place and its own palette (my recommendation; the world, its story and its names
are open to the author).

### What it makes the engine do

As the forest was, the game is the vehicle, and each capability is built for the levels that need it.

| Capability                                 | What it is                                                                                                                                                                                                                                                                                                                                                                                                                                             | Where it lives                                        |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| **The architect** (S1)                     | Levels drawn as the classics drew them: rooms of air, each a polygon with its own floor and ceiling at any height (Doom's sectors), and solids inside them (Quake's and Unreal's brushes: bridges, pillars, ramps, catwalks); the walls come out where two rooms' air differ (a riser, a lintel, a sill). Stairs, doors whose leaf rises, lifts, windows, room over room. One mesh that collides and is drawn.                                         | A library, `@manifold/architect`; the engine's `mesh` |
| **A mesh of triangles** in the engine (S1) | A shape kind, `mesh`, its numbers by reference (a resource, as the terrain's heights); and a level line, `structure`, whose lines a library reads (level format 12). Rapier's triangle mesh, oriented, its seams mended.                                                                                                                                                                                                                               | The engine                                            |
| **The look** (S2)                          | Surfaces made by script (Blender bakes their pictures: colour, relief, roughness, glow), mapped by the world's coordinates (no repetition a piece); trims the architect adds (a baseboard, a step's nose, a door's frame); **light that stays**: each level's lamps and rooms' light computed into the faces when it loads (as Quake's light maps), with the corners' shade; real lights only for what moves (a shot's flash, a rocket, an explosion). | The architect's view; `art/`                          |
| **Bodies of every shape** (S4 to S9)       | Enemies that are not the mannequin: small and fast, big and slow, flying, fixed to a wall; each its own model and clips by script, its own collision, its navigation for its size (or none: a flyer steers in 3D, as the forest's swarms).                                                                                                                                                                                                             | `bots`, a library of the forge's pieces               |
| **Arms 2** (S3 on)                         | Alternate fire on every weapon; a beam; grenades that bounce; a charged shot; hands in view and every weapon's animations; casings, smoke, decals and impacts by surface.                                                                                                                                                                                                                                                                              | `arms`, its version up                                |
| **Destruction** (S4 on)                    | Barrels that blow and set off each other, crates that break with what they held, glass, cracked walls only a blast opens, supports and bridges that fall, machines and pipes that break; what breaks stays (debris, decals).                                                                                                                                                                                                                           | The engine's breakables, `arms`, the view             |
| **The encounter kit** (S4 on)              | Monsters that wait deaf until they see; sound that travels through the rooms' open air and stops at shut doors (the architect knows both); closets that open; arrivals.                                                                                                                                                                                                                                                                                | `bots`, the architect                                 |

### The levels

Six levels, a descent: each a place, a palette and **one trick** used and dropped (Titanfall 2's lesson), its monsters
and its weapon new to it, shown before they are fought. My recommendation on their measure, from the research: a first
player's **6 to 12 minutes** (Quake's are 5 to 10), a reference run of **2 to 4 minutes**; footprints of **80 to 140 m**
on two to four heights; corridors 2 to 4 m wide, ceilings from 3 m, halls from 8 m; the lengths sized by the seconds it
takes to cross them (our character runs at 7.5 m/s, a third of Doom's); **3 to 6 secrets** each, each with a tell and a
real reward; **two or three keys**; **25 to 60 monsters** on the middle skill. Each level drawn first as a plan on paper
(its zones, its keys and gates, its loops, where it is seen from), then built.

| Level                                       | The place and its trick                                                                                                                                                                                                                                                                                                                                                                                                                      | New: monsters · weapon                                                |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 1. **La boca** (the pithead)                | At dusk, on the mountain: a walled yard (open sky) with the headframe's tower always in sight, the way down; the gatehouse (the yellow key seen through a window from the yard, reached by its gallery and the wall-walk); the sorting shed. A gate barred from inside opens a shortcut back. The weapon on a lit pedestal in the armory, and those who come when it is taken (Petersen's sign, telegraphed). Its exit: the cage going down. | Sentries, crawlers · the scattergun (hammer and riveter at the start) |
| 2. **Los talleres** (the workshops)         | A hub: the crane bay, three floors of catwalks, three wings off it (the boilers and their steam, the press line and its crushers, the foundry pit with metal running under the catwalks); the foreman's office over the bay, its glass seen from the first minute and reached last. A bridge of the catwalks extends once a wing is done (a loop that grows).                                                                                | Turrets, drones · the double, the rotary                              |
| 3. **La cisterna** (the cistern)            | Vaults half drowned; **the water's level is the trick**: pumps lower it in stages, and each stage opens ways that were under it and closes others (the same halls, changed, walked again). Swimming, breath, an underwater way to a secret.                                                                                                                                                                                                  | Spitters, nests, slag walkers · the launcher                          |
| 4. **La catedral de hornos** (the furnaces) | A nave 30 m high with galleries on three floors round a lift shaft (the hub), chapels as its wings; molten metal in channels and pools; a bridge over the nave that falls when crossed; the finale an arena seen from above first, then entered by a way that does not go back.                                                                                                                                                              | Brutes · the arc                                                      |
| 5. **Las galerías** (the galleries)         | Caves, not rooms: polygons of rock, crystals as the only light, the dark between them; teleporting stones that link the galleries; a great cavern where the colossus waits.                                                                                                                                                                                                                                                                  | The colossus · the core                                               |
| 6. **El corazón** (the heart)               | Where the slag and the forge are one: the approach through the fused machines, then the Heart's chamber: its pylons to break, its phases, its arrivals.                                                                                                                                                                                                                                                                                      | The Heart (the boss)                                                  |

### The bestiary

Nine monsters and a boss, in two families that look and sound nothing alike, each with a **role** (the research's
table), a **silhouette**, its sounds (sight, attack, pain, death) and **a tell** before it attacks. Health in multiples of
the scattergun's close blast (about 80). A monster hurt by another turns on it (**infighting**), across the families and
within them; each kind's **chance to flinch** is its own and is rolled each hit (many pellets stagger more; the boss
hardly ever).

| Monster                    | Family   | Role                 | What it does                                                                                                     |
| -------------------------- | -------- | -------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Centinela** (sentry)     | Machines | Hitscan fodder       | A riveting automaton, the guild's guard: short bursts, its eye lit before it fires; the many.                    |
| **Torreta** (turret)       | Machines | Fixed guard          | On walls and ceilings; armoured shut, it opens to fire (and only then can be hurt); breaks into parts.           |
| **Zángano** (drone)        | Machines | Flyer                | Hovers and strafes, slow bolts that can be stepped out of; falls burning when it breaks.                         |
| **Coloso** (colossus)      | Machines | Tank, mini-boss      | A walker of 3.5 m: lobbed shells, a sweep of flame up close; armour in front, its furnace a weak point behind.   |
| **Rastrero** (crawler)     | Slag     | Fast melee, in packs | Low and quick; circles and leaps (the forest's packs, made monsters).                                            |
| **Escupidor** (spitter)    | Slag     | Lobbed projectile    | Keeps its distance and backs away; its glob arcs, and leaves a burning puddle a few seconds.                     |
| **Escoria** (slag walker)  | Slag     | Slow, comes back     | Shambles; struck down it melts into a puddle and rises again unless a blast or the hammer finishes it.           |
| **Bruto** (brute)          | Slag     | Charging tank        | Lowers its head (the tell), charges in a line, smashes; hard to stop from the front.                             |
| **Nido** (nest)            | Slag     | Spawner              | Grows on walls; a crawler out of it every few seconds until it is broken.                                        |
| **El Corazón** (the Heart) | Both     | The boss             | The first furnace, taken by the slag: shielded by its pylons, in phases, calling arrivals; a bar for its health. |

### The arsenal

Eight weapons on four kinds of ammunition (rivets, shells, rockets, cells), **each with an alternate fire** that costs
more or does another job (Unreal's lesson), **each modelled and animated in detail**: hands in view, the draw, the idle,
the shot, the reload where it is a decision (the research: the classics have none; we keep it where it is one), casings,
smoke, the flash and its light, decals and impacts by surface, layered sound.

| Weapon                              | Fire                                                                 | Alternate                                                    |
| ----------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------ |
| **Martillo** (the pneumatic hammer) | A blow                                                               | Held and let go: a slam that throws back what is round       |
| **Remachadora** (the riveter)       | A rivet, true, quick                                                 | Three at once (three rivets)                                 |
| **Escopeta** (the scattergun)       | Eight pellets; loaded shell by shell                                 | A slug: one heavy shot, far                                  |
| **La doble** (the double)           | Both barrels: twenty pellets                                         | One barrel; broken open and loaded two at a time             |
| **Rotativa** (the rotary)           | Rivets poured, after it spins up; it heats                           | Spun without firing (ready)                                  |
| **Lanzador** (the launcher)         | A rocket (and the explosion jump)                                    | A grenade that bounces, two seconds' fuse                    |
| **Arco** (the arc)                  | A beam of lightning that leaps to a second                           | A burst round the bearer (in water, it takes everyone in it) |
| **Núcleo** (the core)               | Charged a second: a slow orb that strikes all it passes, then bursts | —                                                            |

Power-ups (the research's third essential): **Ardor** (three times the damage, 20 s), **Égida** (nothing hurts, 20 s),
**Puño** (the hammer five times as strong, health full), **Velo** (half seen: their aim worse), **Traje** (no harm from
metal or acid, 30 s), **Alma** (+100 health, up to 200, draining back to 100), **Mochila** (twice the ammunition carried).

### The ten essentials, and where each lands

From the research's second pass; each in the stage that first needs it, then in every level.

| Essential                                                | Stage |
| -------------------------------------------------------- | ----- |
| Pain chance per kind and infighting                      | S4    |
| A bestiary of distinct bodies, and a boss                | S4–S9 |
| Power-ups and health over 100                            | S6    |
| Skill levels that change the level (in the replay)       | S4    |
| An automap (drawn from the architect's rooms)            | S7    |
| Where a hit came from; hit stop (in the view)            | S3    |
| Bodies that break, and what stays (decals, debris)       | S3–S5 |
| The remasters' options (keys, field of view, crosshair…) | S10   |
| Quicksave, quickload, autosave, restart; a timer         | S3    |
| The encounter kit (deaf, sound through rooms, closets)   | S4    |

And, of the rest: alternate fire (S3), quick melee and last weapon (S3), the tally (kills, items, secrets, time against
par) (S4), a set piece at the start of each level, HRTF panning and reverb by room (S10), projectiles that light their way
(S3). A horde mode, the editor and maps to share wait for phase 6.

### What is kept

- **Determinism and replays:** every level played to its end by its reference run, the same in Node and the three
  browsers; what changes a hash goes up a version on purpose (`architect`, `arms`, the game's own).
- **The floor tier:** designed for the author's integrated GPU first (decision 0035); light that stays is computed when
  a level loads and costs nothing a frame.
- **Art by script** (decision 0015), Blender without a screen, every asset's bytes checked.
- **Mechanism and policy:** the engine and the libraries give the mechanism, the forge its numbers.
- **Features as modules** (decision 0036): what is new is born as a module.
- **Each stage:** its tests (one that failed before each fix), its Bitácora report (Spanish), its line in the roadmap,
  committed by name; never pushed unless the author asks.

### The stages

- **S0 — The plan:** this decision, the research, the roadmap.
- **S1 — The architect:** rooms of air and solids, one mesh; the engine's `mesh` and `structure` (format 12); its faces
  drawn; a room of the Dojo to measure it in.
- **S2 — The look:** surfaces by script, trims, light that stays, decals; the forge's reference picture.
- **S3 — The forge and its arms:** the game born (`jugar/forja/`), its range; hands, animations, alternate fire,
  impacts, casings, decals; the hammer, the riveter, the scattergun; where a hit came from, hit stop; quicksave and restart.
- **S4 — La boca:** the sentries and the crawlers; doors, lifts and keys from the architect; the encounter kit, skills,
  infighting, the tally; barrels and crates; played to its end.
- **S5 — Los talleres:** turrets and drones; the double and the rotary; crushers, conveyors, glass, steam.
- **S6 — La cisterna:** spitters, nests, slag walkers; the launcher; water that changes its level; cracked walls;
  power-ups.
- **S7 — La catedral de hornos:** brutes; the arc; molten metal; the bridge that falls; the arena; the automap.
- **S8 — Las galerías:** caves, the colossus, the core, teleporting stones.
- **S9 — El corazón:** the Heart.
- **S10 — The close:** the remasters' options, HRTF and reverb by room, music for each level, the bestiary on the site,
  a secret level if the measure allows, a playing pass, the closing report.

## Alternatives considered

- **The wall, grown.** Its plans, its kit and its one body are the ceiling the author named; growing it would keep them.
  Its pieces that work (keys, secrets, magazines, fair bots) are carried into the forge instead.
- **Plans with heights.** The ASCII plans could take a height per cell: still a grid of a meter, no angles, no sills, no
  room over room except as stacked grids. Sectors are what the classics used, and they say more with fewer lines.
- **Levels modelled in Blender.** Art by script allows it, but a level in a script is harder to read and change than
  rooms in text, its collision would be another file, and the editor of phase 6 edits text. The architect's mesh can take
  Blender's props (machines, statues) beside it.
- **Boxes instead of a mesh.** A compound of boxes (the trees') cannot make a triangle or a sloping polygon; a mesh is
  exactly the faces drawn.
- **Real lights only.** Six at once on the floor tier; a level has dozens of lamps. Light computed into the faces is
  what made Quake look as it did, and it is free each frame.

## Consequences

- The engine gains a shape and a level format (12), neither of which changes any replay before them.
- A library, `@manifold/architect`, and later the forge's own pieces, enter `layers.js`.
- `arms` goes up a version when its weapons change (S3); the wall and the fortress keep theirs where they do not use
  what changed, and their references are recorded again where they do.
- The roadmap gains a section, "The forge", between the forest and phase 6; phase 6's demonstration (the shooter, online)
  becomes the forge online.
