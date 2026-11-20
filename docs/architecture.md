# The engine's architecture: the target, and where Manifold stands

A map, written on 2026-11-19 at the author's request, after stage 5.5 closed and the forest's F0a: what a **modular
3D engine** is made of, how its parts talk, and, for each part, where Manifold is and what it should keep, adapt or
change. It is not a decision: a change that this map suggests and that is long in the tail gets its own decision first
(the next would be 0034).

**The target in one sentence:** an engine of parts behind contracts. Each part starts as an existing library where
one is good, and is replaced by our own where a measure says we can do better or where no library can do what we need
(the forest's terrain, phase 7's strange worlds). A replacement is safe because every part has a proof that tells
whether it changed what it promised: the reference replays for the simulation, the budgets for the cost, and (still to
build) reference pictures for the view.

**Verdicts used below:** ✅ keep · 🔧 adapt (the same idea, another shape) · ♻️ refactor (rewritten inside, the same
contract) · 🔁 a backend to replace later · 🆕 missing, to build.

## 1. The parts, in one picture

```mermaid
flowchart TB
  subgraph HOST["Host: the page, the machine"]
    SITE["Site and book<br/>(site/)"]
    SHELL["Shell: a game's page, menus, progress<br/>(packages/shell)"]
    INPUT["Input devices<br/>keys, mouse, pad, touch"]
    NET["Transport<br/>in the page, between tabs, later sockets"]
  end

  subgraph SESSION["Session: the clock and the doors in"]
    CLOCK["Fixed step, 60 Hz"]
    CMDS["Commands, recipes, console<br/>(packages/commands)"]
    SAVE["Save and load, replays"]
  end

  subgraph CORE["Simulation core: deterministic, headless (packages/core)"]
    WORLD["World: entities and their components"]
    SYS["Systems, in fixed phases"]
    EVT["Events of the step"]
    HASH["Hash, snapshot, versions"]
  end

  subgraph PORTS["Ports: what the core asks of a backend"]
    PHYS["PhysicsBackend<br/>bodies, step, queries, contacts"]
    NAV["Navigation<br/>(packages/bots)"]
    RES["Resources by reference 🆕<br/>height fields, navigation, meshes"]
  end

  subgraph BACK["Backends: libraries today, ours where it pays"]
    RAPIER["Rapier 0.21, deterministic build (WASM)"]
    GRID["Our grid, sampled by queries"]
  end

  subgraph GAME["Games: rules on the engine"]
    CART["Cartridges<br/>(games/*)"]
    LIB["The games' library<br/>character, kit, arms, shell/run"]
    BRAIN["Brains: bots<br/>any arithmetic, they output inputs"]
  end

  subgraph VIEW["View: reads, never writes (packages/presentation)"]
    STAGE["Stage: renderer, scene, camera pipeline, quality tier"]
    PIECES["Pieces: bodies, lights, particles, sky, HUD, story…"]
    ASSETS["Assets: models, textures (meshopt, KTX2)"]
    AUDIO["Audio: synthesized sounds, music, voices"]
  end

  INPUT -->|PlayerInput| SESSION
  NET <-->|inputs, ticks, hashes| SESSION
  SHELL --> SESSION
  CMDS -->|set, goto, load…| WORLD
  CLOCK --> SYS
  SYS --> WORLD
  SYS --> EVT
  WORLD --> HASH
  SYS <--> PHYS
  PHYS --> RAPIER
  NAV --> GRID
  GRID -.->|queries| PHYS
  CART <-->|hooks: onStart, beforeStep, onStep| CORE
  LIB --> CART
  BRAIN -->|PlayerInput| SESSION
  WORLD -.->|read| BRAIN
  WORLD -.->|read every frame| VIEW
  EVT -.->|events| VIEW
  ASSETS --> STAGE
  PIECES --> STAGE
```

Solid arrows write; dotted arrows only read. The line that matters most is the one around the core: **inside it,
every bit is the same in every browser and in Node**; outside it (the view, the brains, the tools), any arithmetic is
allowed, because nothing outside writes the world except through inputs and commands.

## 2. The rules that make the parts replaceable

| Rule                                  | What it means                                                                                         | Where it is held                                                                |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Dependencies go one way               | foundation → simulation → services → library → cartridges → site; the view beside, reading            | `layers.js`, the linter's boundaries, `layers.test.ts` (decision 0003, amended) |
| Data across a boundary, never objects | the core keeps a body's handle (a number), never Rapier's body; a shape is plain data                 | `types.ts` (`Body.handle`, `Shape`), decision 0004                              |
| One way into the world                | a player's inputs and the commands (console, recipes, links); a cartridge writes only inside the step | `Session`, `Registry`, `Cartridge`                                              |
| The simulation is deterministic       | no `Math.sin`, `pow`, clock or page in a rules file; the engine's own trigonometry                    | the linter; `sinCosDegrees`, `quat.look`                                        |
| Mechanism and policy                  | the engine measures, the game decides; a game sets parameters, never forks a mechanism                | review; the library's versions                                                  |
| Every part has its proof              | replays and their hash for the simulation; budgets for the cost; pictures for the view (🆕)           | `games/*/replays`, "La misma huella", `perf/`                                   |

The last rule is what turns "modular" from a drawing into a practice: swap a part of the simulation, and the 21
reference replays say to the bit whether it still does what the old one did (or the version goes up on purpose).

## 3. How the parts talk

### 3.1 One step (60 times a second, the same everywhere)

```mermaid
sequenceDiagram
  participant P as Player / Brain
  participant S as Session
  participant C as Cartridge
  participant W as World (systems)
  participant R as PhysicsBackend (Rapier)
  participant V as View, audio, network
  P->>S: PlayerInput (only when it changes)
  S->>C: beforeStep(world): a bot's inputs, a mechanism's target
  S->>W: step()
  W->>W: spin, kinematics
  W->>R: characters: moveCharacter (controller, settings per call)
  W->>R: physics: step()
  R-->>W: readBack: poses, velocities, contacts, what struck what
  W->>W: breaks, history, projectiles, zones, light, signals, story
  W-->>S: stepEvents (bodies made and gone, notices, sounds…)
  S->>C: onStep(world, events): the game's rules
  S-->>V: events, every few steps, the hash
```

### 3.2 One frame (as often as the screen draws)

```mermaid
sequenceDiagram
  participant Page as Page (client.ts)
  participant M as Match (a server, even alone)
  participant Pc as Pieces
  participant St as Stage
  Page->>M: what the player asks for
  M->>M: the steps due by the clock (0, 1 or more)
  M-->>Pc: beforeStep / afterStep, event(ev, world)
  Page->>Pc: frame(f): alpha, between the last two steps
  Pc->>St: meshes moved, lights chosen, camera effects asked for
  St->>St: render once: effects applied, then settled for the next frame
  Page->>Pc: afterRender(f)
```

Even alone, the page plays through a server in the page (`match.ts`, `packages/net`): the server decides at which step
each input enters, every copy simulates the same, and the hash every few steps tells a desync from latency. It is
lockstep; prediction and reconciliation (decision 0016) are phase 6's.

### 3.3 The boundaries, and what crosses each

| Boundary           | What crosses it                                                                                          | Direction                 | In the code                                               |
| ------------------ | -------------------------------------------------------------------------------------------------------- | ------------------------- | --------------------------------------------------------- |
| Host → Session     | `PlayerInput` per player; command lines                                                                  | in                        | `Session.setInput`, `Registry.run`                        |
| Session ↔ World    | `step()`; `save()`/`load()`; the birth recipe                                                            | both                      | `session.ts`                                              |
| World ↔ Physics    | shapes and body specs (data), handles, `step`, queries, poses and contacts read back, a snapshot's bytes | both                      | `PhysicsBackend` (`physics.ts`), `RapierPhysics`          |
| World ↔ Cartridge  | hooks (`onStart`, `beforeStep`, `onStep`, `filterDamage`, `kit`); the world's API inside them            | both                      | `cartridge.ts`                                            |
| World → Brains     | what a bot perceives (queries, its memory) → its `PlayerInput`                                           | read, then in as a player | `Brain`, `BotHost` (decision 0023)                        |
| World → View       | entities, components, events, last poses                                                                 | read only                 | `Piece` hooks (`page.ts`), `page.index`                   |
| View → World       | nothing, but a command the game allows (`show.*`, `view.*` are the view's own)                           | —                         | decision 0010                                             |
| Session ↔ Session  | `ToServer` / `ToClient`: hello, input, change, restart, ticks with hashes                                | both                      | `packages/net/src/protocol.ts`                            |
| Tests → everything | a replay: the birth recipe, the inputs by step, the end hash                                             | in, then compared         | `replay.ts`, `checkReplays`, `@manifold/shell/references` |

## 4. The parts, one by one: the target, where we are, and the verdict

### 4.1 Foundation

| Part                | The target                                                      | Today                                                                  | Verdict                       |
| ------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------- |
| Deterministic math  | one math module, the same bits everywhere, its own trigonometry | `packages/common` (`vec3`, `quat`, `sinCosDegrees`), the linter's bans | ✅                            |
| Random numbers      | in the world's state, seeded                                    | `common/random.ts`, the world's dice                                   | ✅                            |
| Commands and values | one registry for console, recipes, links and tests              | `packages/commands`                                                    | ✅ (rare in engines; keep it) |

### 4.2 The simulation core

| Part                    | The target                                                                 | Today                                                                                                                                | Verdict                                                                              |
| ----------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Entities and components | stored by component (columns), so thousands cost what they hold            | objects with optional components in a map; one table of components (`components.ts`, `defaults.ts`)                                  | 🔧 when a measure asks (F0d's swarm, F5's creatures)                                 |
| Component index         | the core asks "every X" without walking the world                          | `world.with` in the core, kept where components are given and taken (`give`, `take`, the one way in); the view's index is the core's | ✅ R1 (2026-11-20)                                                                   |
| Systems                 | an explicit schedule: a backend or a game adds its system in a named place | the engine's twelve systems (`schedule.ts`), a game's put after or before a named one (`Cartridge.systems`)                          | ✅ R2 (2026-11-20)                                                                   |
| Events                  | each step's list, read by rules and view                                   | `stepEvents`                                                                                                                         | ✅                                                                                   |
| Hash and snapshot       | every number of the state, fast; large data by its hash                    | `hash.ts` walks every number of every entity                                                                                         | 🔧 F0a measured 27–30 ms with a 501 × 501 field inside an entity: see 4.3, resources |
| Versions                | the engine's and each game's, so one change rewrites only its replays      | `SIMULATION_VERSION`, `Cartridge.versions`                                                                                           | ✅                                                                                   |
| Replays and references  | the proof of every part                                                    | 21 replays, the same in Node and three browsers                                                                                      | ✅ the most valuable piece                                                           |
| Level format            | one registry of line kinds                                                 | `level/` (`LINES`)                                                                                                                   | ✅ 🆕 a `terrain` line (F1, F2)                                                      |
| Character               | ways of moving as records, contributions as a list                         | `core/src/character/`                                                                                                                | ✅                                                                                   |
| Gravity                 | fields by region (planets, tori)                                           | one uniform field (`gravity.ts`)                                                                                                     | 🔧 phase 7                                                                           |

### 4.3 Ports and backends

| Part                   | The target                                                                                               | Today                                                                                                            | Verdict                                                                                  |
| ---------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Physics port           | an interface a second backend could fill                                                                 | `PhysicsBackend`, filled by `RapierPhysics`; shapes in one table (`SHAPES`: the height field was one entry, F0a) | ✅ the port; 🔧 its snapshot is Rapier's own bytes, which no other backend can read      |
| Physics backend        | a library while it does what we need                                                                     | Rapier 0.21's deterministic build                                                                                | 🔁 our own pieces where Rapier cannot: queries and contacts across glued seams (phase 7) |
| Character controller   | ours, on the backend's sweeps                                                                            | Rapier's controller, our settings and modes around it                                                            | ✅                                                                                       |
| Spatial queries        | through the world, with a cheap test before the backend                                                  | `castRay`, `castShape`, `mayTouch` (5.5e)                                                                        | ✅                                                                                       |
| Resources by reference | large, immutable data kept once, named by its hash: the hash and snapshots carry the name, not the bytes | none: a shape's numbers live in its entity                                                                       | 🆕 first need: the terrain (F1)                                                          |
| Navigation             | regions joined by portals, one grid per body size, the terrain answering for its own cells               | a grid sampled by physics queries (`packages/bots`)                                                              | ♻️ F2                                                                                    |
| Terrain                | a height field from a file or a generator, drawn by patches with levels of detail                        | the shape (`heightfield`, F0a), the same hash in every browser                                                   | ✅ the shape; 🆕 its resource, generator, drawing (F1–F3)                                |

### 4.4 Games

| Part               | The target                                                          | Today                                                        | Verdict                                                             |
| ------------------ | ------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------- |
| Cartridge          | a game is its rules, levels, words and music                        | `Cartridge` hooks; a fixture game in a test proves it (5.5h) | ✅                                                                  |
| The games' library | what several games share, versioned                                 | `character`, `kit`, `arms`, `shell/run`, `shell/drive`       | ✅ 🔧 G3 (scores), G4 and G6 (arms as tables with options), G7, G10 |
| Brains             | think where the match is hosted; output inputs, recorded in replays | `BotHost`, decision 0023                                     | ✅                                                                  |

### 4.5 Host

| Part              | The target                                                                                             | Today                                                                                                                               | Verdict                                                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Session and clock | a fixed step, inputs, save and load                                                                    | `Session`                                                                                                                           | ✅                                                                                                                      |
| Network           | a transport port (in the page, tabs, WebRTC, sockets); prediction and reconciliation; lag compensation | lockstep through a server in the page or between tabs, behind a transport's port already (`Channel`, `packages/net/src/channel.ts`) | ✅ the port; 🔧 phase 6 (decision 0016): prediction, reconciliation, a channel over WebRTC or sockets                   |
| Threads           | the simulation off the page's thread                                                                   | everything on the main thread                                                                                                       | 🆕 a worker for the simulation, by messages: GitHub Pages cannot send the headers that shared memory needs (COOP, COEP) |
| Input             | devices → one `PlayerInput`                                                                            | keys, mouse, pad, touch                                                                                                             | ✅                                                                                                                      |
| A game's page     | one place that mounts a game, its options grouped, a registry of games                                 | `startGame`, `campaign`, a list of mount options                                                                                    | 🔧 G11 and the grouped options                                                                                          |
| Site and book     | the engine's home and its teaching                                                                     | Astro (the tutorial's session owns the book)                                                                                        | ✅                                                                                                                      |

### 4.6 View

| Part                | The target                                                              | Today                                                                                    | Verdict                                                                           |
| ------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Stage and renderer  | a render graph on WebGPU, with WebGL2 as the floor's fallback if needed | three.js's WebGL renderer; the stage owns the tier, the look, the camera pipeline (5.5g) | ✅ the stage's shape; 🔁 the backend to WebGPU (three's own renderer first) in F3 |
| Drawing many things | instancing, culling on the GPU, levels of detail                        | a scene object per entity; still pieces batched by square                                | ♻️ F3 (`BatchedMesh`, cells); the wall already passes the floor's triangles       |
| Lights              | many, by clusters, in the high tier                                     | a pool of six, chosen per frame                                                          | ✅ the floor; 🆕 clusters for the high tier                                       |
| Pieces              | small parts with hooks, each one giving back what it added              | `Piece` hooks, scopes, services built once (5.5g)                                        | ✅                                                                                |
| Assets              | one loader, a cache, release                                            | `assets.ts`, meshopt, KTX2 ready                                                         | ✅                                                                                |
| Animation           | rigs only where they animate, detail by distance                        | `models.ts`, locomotion, IK, bands (5.5g)                                                | ✅                                                                                |
| Audio               | voices with a budget, sounds as recipes                                 | `synth.ts`, `audio.ts`                                                                   | ✅ 🆕 occlusion by the world, later                                               |
| Quality tiers       | a floor (the Iris Plus) and a high tier, measured                       | `quality.ts`, the floor only                                                             | 🔧 F1, F3                                                                         |
| The view's proof    | reference pictures, compared in CI                                      | budgets read in the browser; no pictures                                                 | 🆕 F8's series                                                                    |

### 4.7 Tooling

| Part                   | The target                                                     | Today                                                                                                           | Verdict                                                       |
| ---------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Tests                  | units, levels played to their end, references in every runtime | 904 fast, about 950 in all; 153 in Chromium; the determinism checks and the physics tests in Firefox and WebKit | ✅                                                            |
| Continuous integration | at most 12 min a push                                          | 14.75 min: the Chromium job alone                                                                               | 🔧 Chromium in two or three shards                            |
| Type check             | at most 30 s from nothing                                      | 42 s                                                                                                            | 🔧 project references (the assets' JSON exported another way) |
| Performance budgets    | each scenario against Rapier's step, numbers kept              | `perf/` (level, light, stress, terrain)                                                                         | ✅                                                            |
| Art                    | by scripts only, its bytes checked                             | Blender headless, `art:check`                                                                                   | ✅                                                            |
| Editor                 | a level editor over the commands                               | none                                                                                                            | 🆕 phase 6                                                    |

## 5. Where we stand well

- **The proofs.** Determinism checked in four runtimes, versions as parts, every level played to its end in the tests:
  the base that makes replacing parts safe, and that most engines do not have.
- **The boundaries exist and are guarded.** The core does not know Rapier; the view never writes the world; a new
  file is guarded from its first line.
- **Additive by tables.** A shape, a level line, a component, a way of moving: each is one entry of one table. The
  height field went in as one entry of `SHAPES` and one appearance (F0a).
- **The cartridge model.** A game is its rules, levels, words and music (5.5h's fixture).
- **The commands.** One registry for the console, recipes, links and tests: debugging, sharing and testing are one tool.

## 6. What to change, in order

Each is tied to the stage that first needs it, so it is done when a measure asks for it, not before. The forest's share is in [the roadmap](../ROADMAP.md) as R1 to R5 (2026-11-20), with 2 split in two and done first (R1, R2), as they change no bit and every later stage leans on them.

1. **Resources by reference** (F1, for the terrain): immutable data kept once, named by its hash; the world's hash and
   snapshots carry the name. F0a's numbers: 27–30 ms of hash and 22 MB of snapshot with the heights inside.
2. ✅ **An explicit schedule of systems and an index by component in the core** (R1 and R2, done 2026-11-20): the forest adds a rope,
   water, flight and creatures; each should be a system put in a named place, not a new fixed phase.
3. **The physics snapshot as ours** (before phase 6, a decision): the bodies' state written by the core, or Rapier's
   bytes kept as the backend's with its version. Today a second backend could not read a saved world.
4. **The view's drawing at scale** (F3): instancing, cells, levels of detail; then the renderer's backend to WebGPU,
   the pieces' contract unchanged. The view's proof (reference pictures) with it.
5. **Navigation by regions** (F2): portals, a grid per body size, the terrain answering for its cells.
6. **The environment's times** (any time): Chromium sharded in CI, project references for the type check, each level
   played once in the tests (0033's corrected targets).
7. **The network's transports and the simulation in a worker** (phase 6), with prediction and reconciliation. The
   transport's port exists (`Channel`): what phase 6 adds is a channel over WebRTC or sockets behind it.
8. **Our own physics pieces where the library cannot go** (phase 7): gravity by regions, queries and contacts across
   glued seams.
9. **A core in Rust compiled to WebAssembly, and a native build** (phase 8, if the measures say so; a decision first).
   The simulation's step costs 0.3–0.75 ms today; what does not fit the floor is what is drawn, so the GPU comes first.

## 7. Libraries now, ours when

| Part                      | The library today                       | Ours when, and why                                                             | What makes the swap safe                              |
| ------------------------- | --------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------- |
| Physics                   | Rapier (deterministic)                  | phase 7: seams and fields no library has                                       | the 21 replays; a version up if it changes on purpose |
| Character controller      | Rapier's sweeps, our modes              | already ours where it is felt                                                  | the gym's metrics (5a), the replays                   |
| Navigation                | ours                                    | F2: regions and body sizes                                                     | the guards' tests, the levels played to their end     |
| Renderer                  | three.js (WebGL)                        | its WebGPU renderer in F3; a render graph of ours only if it is the bottleneck | budgets; reference pictures (🆕)                      |
| Model and texture loading | three.js's loaders, meshopt, Basis      | never: nothing to gain                                                         | the assets' hashes                                    |
| Audio output              | Web Audio                               | never; the sounds are already ours                                             | the sound tests                                       |
| Terrain                   | none in Rapier's sense beyond the shape | F1–F3: the resource, generator, drawing, navigation                            | "La misma huella"; F0's measures                      |
| Network transport         | in the page, between tabs               | phase 6: WebRTC or sockets behind one port                                     | the desync check by hash                              |

## 8. Not decided here

- Whether the core moves to Rust (and when), and whether the renderer goes to `wgpu` or stays on three.js's WebGPU
  renderer: each a decision with its measures, when one is due.
- Hosting: on GitHub Pages, WebAssembly runs on one thread (no shared memory without COOP and COEP headers). A native
  build, or another host, is where threads would pay.
- The forest's format for terrain and its quality tiers: F1, from F0's numbers.
