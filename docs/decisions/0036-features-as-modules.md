# 0036. Features as modules: what is new is born as one; what is in the core moves when a stage touches it

- **Status:** accepted (2026-11-20), under the author's instruction to go through the forest following these
  recommendations (the roadmap's R5, "a decision of its own first, after R1 and R2; before F5")
- **Date:** 2026-11-20

## Context

The engine's architecture map (`docs/architecture.md`) and the roadmap's R5 proposed that the core's features (zones,
signals, light, the story, projectiles, history) each become a module with all that is its own: its components and
their makers, its system, its level lines, its commands, its piece of the view. Today each is spread over five or six
places: its type in `types.ts`, its maker in `components.ts`, its system in `systems/`, its phase in `PHASES`, its
line in `level/lines.ts`, its commands, its piece in `packages/presentation`.

R1 and R2 made it possible: a system asks for what it works on (`world.with`), and a system can be put in a named place
of the step without editing the world (`schedule.ts`, `Cartridge.systems`). F4 then added three features the old way
and two the new: the liana (a core component, a way of moving: the old way, since a way of moving is the character's
own record), the climbable material (a field of a material), the wind (`wind.ts`, a function of the place), and, the new
way, the forest's trees (a library's resource kind, `addResourceMaker`) and the canopy's lianas (zones a game turns
into anchors).

Moving the six features now would touch every phase of the step and every reference replay's proof at once, for no
behavior anyone sees; their order in the step is part of every hash.

## Decision

- **What is new is born as a module.** A feature the forest adds that runs at every step is a system a library
  declares and a game puts in its place (`Cartridge.systems`), its state a game's components (`setComponent`), its
  large data a resource kind (`addResourceMaker`), its look a piece of the view. The engine gives the mechanisms R1
  and R2 gave it; nothing is added to `PHASES` for the forest.
- **What is in the core moves when a stage touches it,** one at a time, keeping every hash (its system in the same
  place of the schedule, the same order of entities): light first, when F5 gives the shield its beam, reflection and
  "lit"; the others when a stage changes them. A feature that moves gathers its pieces into one folder of the core
  (`core/src/features/<name>/`) with an index that registers them; the core's `PHASES` keep their names.
- **The proof stays the replays:** a move changes no bit, or it is not a move.

## Alternatives considered

- **All six now.** The largest change of the forest for no behavior, every proof at stake at once.
- **Never.** The forest's features would keep arriving as one more phase and one more field of `types.ts`: the shape
  5.5 left would wear down.

## Consequences

- F5's beam, reflection and "lit" are the first: a library system and components, beside the core's light, which moves
  into `features/light/` in the same stage.
- The roadmap's R5 becomes this rule, applied stage by stage, its pilot the beam.
