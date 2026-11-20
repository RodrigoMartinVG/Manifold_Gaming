# 0037. The fairy: flight as a way of moving, light as her fuel, a second body the player drives

- **Status:** accepted (2026-11-20), the author choosing "the fairy first" over phase 6, under the standing
  instruction to go through the forest following these recommendations ("en caso de duda considera tus
  recomendaciones")
- **Date:** 2026-11-20 (the forest's F9, after F8's close)

## Context

Decision 0032 wrote the fairy down before the knight's three games, so they would leave her seams where they were
cheap, and gave her a decision of her own once F8 closed. It already says most of what flight is: a way of moving with
weight, not a free camera, v ← v + Δt·(g + F/m + L) − Δt·k·|v − w|·(v − w), the wind w carrying her, a wing beat a push
F that spends light, gliding lifting by her speed through the air, light as her fuel (e ← e + (αL − β)·Δt), a second
body the player drives, small in the knight's valley, a character's size as data, a camera in the air, and levels
that flight does not undo.

What the knight's games left her, read from the code:

- **The light at a character** is the simulation's: the light system writes `character.light` every step (the ambient
  and every lamp that sees it, through what attenuates). The forest's levels say no `ambient`, so all of the valley is
  lit as 1: her levels must say how dark they are.
- **The wind** is a function of the place (`airAt`, F4): the game's prevailing wind and the air the relief lifts.
- **Ways of moving are records** (5.5e's S1), and the forest added three (`swing`, `swim`, `ride`) without changing a
  hash before them: a mode may own its motion (`own`) and its velocity up (`vertical`, F6).
- **A character's size is data** in the simulation (the F1 audit: its frame, its controller's settings, its mass, its
  hit parts, its poses). Two places still assume the mannequin: the camera's distances (the head 0.6 m over the middle,
  5.5 m behind, 2.2 m up), which F6 was to change for the mount and did not (its rider is the knight), and the view's
  rig (the mannequin's bones and clips).
- **What chases light flies** (F7's swarms), and the beam aims in three dimensions.

## Decision

- **Flight is a way of moving of the engine, `fly`,** chosen where the modes are chosen, for a character that can fly
  (`can.fly`) and is not standing. Its own motion, each step, in vectors and square roots:
  - its velocity through the air, v − w, where w is the air at its place (`airAt`: the wind and the relief's lift; none
    without a wind);
  - gravity, and the air's drag on that, −k·|v − w|·(v − w);
  - with its wings out, the lift of its speed through the air along the ground, min(|g|, c·|v<sub>h</sub> − w<sub>h</sub>|²)
    up: fast, it glides level; slow, it sinks;
  - crouching, its wings folded: no lift, less drag; it dives;
  - a jump pressed is a wing beat: a push up and along what is asked, if it has the light for it, and it spends it;
  - what is asked along the ground steers it a little between beats.
    Standing, it walks; a jump off the ground takes it into the air, where it flies. Its numbers are its game's
    (`movement.fly`), the engine's when it says none.
- **Light is her fuel, and the engine keeps it,** because the mode must know whether a beat can be given: `fuel`, from
  0 to its most, filling by α·L − β a second with the light L the simulation computes at her (`character.light`, of
  the step before) and draining in the dark. What running out does is only that she cannot beat: she glides down.
  What the game does with it (a light carried, a beacon) is its own.
- **Her direction is where she looks and what she asks along the ground;** pitch is the view's (a bank, a tilt of her
  body). 0032's "face and pitch as one direction" is not needed for a flyer whose height is beats and dives: it stays
  open for a game that aims in the air.
- **A second body the player drives:** her own size (a capsule 0.6 m tall: small in a valley of 30 m trees, the one
  reason to shrink a body being a world shared at another scale), her controller's own step, her own mass; drawn by a
  view piece of the forest's library, not the mannequin's rig (her wings beat with her beats and spread to glide, as
  the creatures' legs follow their state, F5).
- **The camera frames a body by its height:** the head's height over its middle and its distances behind and above
  scale with the body's height against the mannequin's 1.6 m, never under 0.6 of them (a 0.6 m fairy is framed from
  3.3 m, not 2). The mannequin's are unchanged.
- **Her game, the fourth of the forest** (`games/fairy`), with 0031's recipe and 0032's rule: levels made of what
  flight does not undo: the dark (no fuel), the wind against her, light that has to be reached in time. Designed in
  F9a from what flight measures first.
- **It goes in the stage's three parts** (0032): its design with flight measured first, its rooms (the mode, the fuel,
  her body, the camera), the game.

## Alternatives considered

- **A free camera, or flight without weight.** 0032 refused it: flight would undo every level.
- **Flight as a system of the forest's library, its fuel the game's.** A way of moving is the character's own record
  (as swimming and riding are, F6), and the mode must know the fuel to give a beat; the fuel's numbers stay the game's.
- **Her pitch as part of her direction** (0032's first version). Climbing is beats and diving is folded wings: one more
  axis to hold would make flight harder to play and to drive, for nothing her levels need.
- **The mannequin, shrunk.** Its rig and clips are a walker's; a fairy's wings are her state, drawn.

## Consequences

- No hash of a world before her changes: `can.fly`, `movement.fly`, `fuel` are absent there, and the mode applies to
  no one else. The guard that lists the ways of moving names `fly`.
- The camera's change is the view's only; the mannequin's distances are the same numbers.
- The knight and the fairy together stays where 0032 put it: after phase 6.
