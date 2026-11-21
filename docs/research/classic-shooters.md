# Classic shooters: how their levels are made, and what they have that we did not

Research for [decision 0038](../decisions/0038-the-forge.md), the shooter 2.0, done on 2026-11-21 at the author's
request: "busca información sobre niveles y mapas para crear unos cuantos niveles avanzados" and "investigá también qué
otras cosas o características tienen los shooters que nosotros hemos omitido". Two passes, each read from the pages at
the end (interviews and postmortems, the Level Design Book, the Quake and Unreal wikis, analyses on Game Developer and
eev.ee's blog). What is ours to keep is the **principles and structures**: every level, monster and weapon of the game is
designed as Manifold's own. Marks: **[x]** a fact known only from a search result's summary (Doom Wiki, Doomworld and
Fandom refuse automated reading); **[mem]** general knowledge not checked against a page; **[est]** an estimate or our own
arithmetic.

## 1. The principles, game by game

**Doom and Doom 2 (Romero, Petersen).** From Romero's rules as the Doom Wiki lists them (quoted by eev.ee) and from his
book (via the icastlight blog) and interviews (Shacknews):

- A change of floor material comes with a change of floor height; borders between wall segments and at doorways;
  textures aligned.
- Contrast everywhere: light and dark, cramped and open, loud and quiet, fighting and exploring.
- What the player sees outside, the player can reach.
- Several secrets a level (Romero: at least four, by the level's size); every area off the path pays (health, ammunition,
  armour or a weapon).
- Flow that brings the player back through areas several times; recognisable landmarks.
- The start offers a choice or impresses; it teaches, or it scares.
- Once a piece of the puzzle is solved, the player already knows where to go next.
- Build the first level last; bring in features gradually; show, don't tell (a corpse says danger without an event);
  every map winnable from its start with the starting weapon.
- Locks and keys are the backbone (Romero's own summary of his levels).
- Petersen: theme first; one section at a time, tested before the next; **telegraph** (his signature, a strong weapon on
  a lit pedestal that releases monsters when taken, and an uneasy feeling before the trap); a locked door near the start,
  so the player comes back; rewards shown through windows.
- The horseshoe (Hamish Todd, reporting Romero): the path curves so the player sees every wall and the goal before
  looping round to it; Romero later said it describes a whole level.
- Spaces are abstract, suggestive of a place rather than a model of one (Game Developer, a history of level design).

**Quake (Romero, McGee, Willits, Petersen).**

- Design every surface, ceilings and the undersides of platforms included; windows across spaces; and the test Romero
  set his team: a room that could have been made with Doom's technology is a failure.
- McGee: small rooms built as islands, each round one challenge or trap, then linked; scripted triggers.
- Willits: the level itself is an opponent; traps and hazards are part of its design.
- Petersen: health, armour and ammunition withheld, strong weapons delayed, to set the pace; water as a real volume.
- Its loops keep the action moving forward; the best maps join loops with changes of height (a "jaquaying" analysis of
  Quake's maps).

**Unreal (Bleszinski).** The player always knows what to do, where to go and why: a lure that draws them on, with no
aimless wandering (Quarter to Three). Connected levels with cinematic moments, believable outdoor landscapes, built by
subtraction (carving rooms out of solid space). Threats are teased before they are fought (the Skaarj seen fleeing in its
first level); wayfinding and story come from numbered doors and logs read with a translator.

## 2. Structures to reuse

- **Hub and spoke.** A central space with wings that come back to it: Doom 2's ring of MAP11 and the octagon of MAP08 (a
  trick at each point); Unreal's Sunspire, a lift shaft with balconies and labelled wings that loop back; Quake's start,
  where the path taken chooses the difficulty.
- **Loops and shortcuts that open.** Quake's E2M3 extends bridges that close loops as the player learns the map. A rule
  (Yoder): every one-way drop or door that closes behind is paired with a new way back or a loop.
- **Keys and locks.** Doom's three colours, Quake's two [mem]. A strict chain (blue, then red, then yellow) is the linear
  form; loops in moderation [x]. The problem (the door) is seen before its solution (the key).
- **See it before you reach it.** Windows across spaces; a weapon behind glass; a switch whose effect is seen through a
  window; a key reached by running off a ledge and jumping through a window (Doom 2 MAP02).
- **Height.** Doom cannot put a room over a room, so it uses lifts, ledges, pits and balconies; Quake can, and shows it
  (E1M1's catwalks and a spiral ramp that passes over itself). At most three floor planes an area; a drop commits the
  player (Level Design Book). Height differences hold a monster to its island; Quake's Ogre cannot aim up, so height is
  safety.
- **Closets and ambushes.** Taking an item in plain view sets off an ambush (Doom); taking Quake's first nailgun changes
  the light and moves walls; closets open behind the player. Not from nowhere: a sense that something is wrong comes
  first (Petersen). Quake keeps its waiting monsters in sealed boxes and teleports them in [x]. Overused, players save
  before every obvious trigger.
- **Arenas** (Level Design Book): the player ambushes enemies who have not seen them; or the room starts empty and the
  enemies come past its middle; or a view over the arena first, then a one-way entrance. Split it so no spot sees all of
  it; convex corners as cover; health and ammunition behind cover.
- **Gauntlet and set piece.** Small fights while exploring, harder ones placed, usually a map's last [x].
- **Reveals.** Switches raise stairs, release monsters, extend bridges over slime; floors rise, bridges sink, lights go
  out. A lift of 320 units is about three seconds' wait (eev.ee).
- **Backtracking with the world changed.** The locked door near the start; bars that open when the platforms' Ogres die
  (Quake E1M3); a dead end that becomes a lift once the player has a weapon (Sunspire).
- **Hazards.** Slime with a suit nearby; lava with protection; a secret through lava to a power-up (Quake E1M8); slime
  taught first with two pools easy to leave (E1M1); crushers [mem].
- **Teleporters** (Doom's pad is 64 × 64 units); **exits** as a gate with a message (Quake), a set piece (Unreal: break
  the glass, drop through), a switch (Doom) [mem].

## 3. Encounters

- **Roles** (Emil Glans): hitscan enemies are weak because they always hit; projectile enemies hit harder and can be
  dodged; melee enemies do middling damage and take more. Melee needs open ways to you, ranged needs sight lines and
  distance; too much cover makes the ranged useless.
- **How many kinds at once** (Level Design Book): one is a lesson or a rest, two the normal fight, three complex, four a
  brawl, five or more a slaughter.
- **A tell and its answer:** the Shambler raises its hands with lightning between them before its bolt, and without
  lightning, wider, before its claw; the Arch-vile raises its arms.
- **Height:** an enemy that cannot aim up; one that throws grenades put on high ground so it does not set off infighting
  below.
- **Infighting:** a monster hurt by another turns on it; an encounter the player can solve only by luring them into each
  other fails [x].
- **The weapon before its fight:** the nailgun is the trigger of Quake's first ambush; strong monsters only after strong
  weapons, ammunition only once its weapon is found (Jokey's guide).
- **Economy:** 20 bullets ≈ 2 shells ≈ 1 rocket ≈ 10 cells (eev.ee); generous padding; Quake gives more ammunition than
  Doom; Petersen starved Quake's fourth episode on purpose.
- **Pace:** fight, then explore; a calm first room; contrast. Skill changes the counts: Quake's E1M1 has 10, 23 and 42
  monsters on easy, normal and hard.
- **Doom (2016):** tokens cap how many attack at once; enemies miss on purpose when the player moves at full speed;
  ranged enemies seek open places near cover, where the player can see them.

## 4. Numbers

A Doom unit is about 3.2 cm by its 56-unit-tall player (32 units ≈ 1 m [x]); eev.ee measures Doom's world at about
twice real scale, with no single conversion that fits everything.

| Doom             | Units                 | Metres (3.2 cm a unit) |
| ---------------- | --------------------- | ---------------------- |
| The player       | 32 wide × 56 tall     | 1.0 × 1.8              |
| The highest step | 24                    | 0.77                   |
| The usual stair  | 16                    | 0.51                   |
| Doors            | 64×72, 64×128, 128×96 | 2.0×2.3 to 4.1×3.1     |
| Corridors        | rarely under 64; 128  | 2.0 to 4.1             |
| Rooms' heights   | 72–128; a hall 256    | 2.3–4.1; 8.2           |
| Running (eev.ee) | about 583 a second    | about 18.7 m/s         |

| Quake (Level Design Book) | Units                     | Metres          |
| ------------------------- | ------------------------- | --------------- |
| The player                | 32 × 32 × 56, eye at 46   | 1.0 × 1.8, 1.47 |
| The highest step          | 18                        | 0.58            |
| A jump                    | 43                        | 1.38            |
| Running                   | 320 a second              | about 10 m/s    |
| Corridors                 | 33 at least; 128 and more | 1.1; 4.1+       |
| Ceilings                  | 128; 256 and more tall    | 4.1; 8.2+       |
| Rooms                     | 256 / 512 / 1024+         | 8 / 16 / 33+    |

**For us [est]:** our character walks at about 5 m/s and runs at 7.5, two to four times slower than the classics. Their
heights and widths translate at body scale (corridors 2 to 4 m, ceilings 3 to 4 m and up, halls 8 m and up); their
**lengths** must be scaled by the seconds it takes to cross them, not copied. Our jump (1.1 to 1.2 m) is close to
Quake's, so its gaps translate.

**Play time:** Quake's levels 5 to 10 minutes; Doom 2 about 13 minutes a map on average [est, from about 7 hours for
the game [x]]; par times are speed targets, not a first player's time. **Secrets:** Doom's E1M1 3; Quake's E1M1 6,
E1M3 3, E1M8 2, E2M1 7; Doom 2's Downtown 8, Industrial Zone 11 [x]. **Monsters** (easy / normal / hard): Quake E1M1
10 / 23 / 42, E1M3 31 / 47 / 65, E2M1 18 / 33 / 46; late Doom 2 maps often over a hundred [est]. **Size:** Industrial
Zone about 140 × 234 m [x]; a Quake map about 8,000 units across.

## 5. Celebrated levels, by their shape

- **Doom E1M1** (built last): a horseshoe start; rooms of varied heights and widths; items as a trail of crumbs to the
  exit; an Imp early, to show its fireball; three secrets, two easy and one that takes thought; views to the outside.
- **Quake E1M1:** a tutorial without words (a gap to jump, buttons pressed by touch, an exploding box beside a patrolling
  grunt); an optional water cave with a mega-health; the nailgun's ambush; two forgiving pools of slime; a door that
  needs three buttons; catwalks and a ramp that spirals over itself. Six secrets, hinted by flickering lights, marked
  walls and screens you shoot.
- **Quake E1M3 (the Necropolis):** a crypt of zombies; the gold key on an island in a lake; drops that switch between
  sections; a swim under the deep water to a ring of shadows; killing the platforms' Ogres opens bars to armour.
- **Doom 2's Downtown:** an open city block with no fixed route; keys inside buildings, hidden passages; Doom 2's maps
  meant to disorient [x].
- **Unreal's opening pair:** a prison ship (start at 12% health, unarmed, cells, lifts and ducts; the alien seen only as
  a fleeing figure; the first weapon late), then the release into an outdoor plateau with a waterfall, a camp to explore
  first, the first real fight in a bunker, a flyer patrolling the open air.
- **Unreal's Sunspire:** a climb inside a spire; its lift shaft the hub; labelled dark wings with ceiling ambushers; the
  main lift can skip the lower rooms; secret weapons in pipes and altars; a climb along its outside to the summit exit.

## 6. Bestiaries

| Role              | Doom                                    | Quake                             | Unreal                             |
| ----------------- | --------------------------------------- | --------------------------------- | ---------------------------------- |
| Hitscan fodder    | Zombieman 20, Shotgun guy 30            | Grunt                             | Krall guards                       |
| Steady projectile | Imp 60                                  | Ogre 200 (lobbed grenades)        | Gasbag (fire from above)           |
| Melee charger     | Pinky 150, Spectre (half invisible)     | Fiend 300 (leaps)                 | Skaarj (agile, dodges projectiles) |
| Flyer             | Cacodemon 400, Lost Soul 100            | Scrag 80                          | Manta (swoops)                     |
| Spawner           | Pain Elemental 400                      | —                                 | —                                  |
| Homing / priority | Revenant 300, Arch-vile 700 (revives)   | Vore 400 (homing pods)            | —                                  |
| Tank              | Hell Knight 500 … Baron 1000            | Shambler 600 (half from blasts)   | Brute (rockets), Titan             |
| Ambusher          | —                                       | Zombie (only blasts keep it down) | Pupae and Tentacles (ceilings)     |
| Boss              | Spider Mastermind 3000, Cyberdemon 4000 | bosses as puzzles                 | —                                  |

Health in multiples of the standard burst (eev.ee counts point-blank double-shotgun blasts per monster, from 1 to 20).
Readable by colour, an alert sound, a raised-arms tell, loud footsteps.

## 7. Weapons and their feel

Roles: melee (saves ammunition, pins melee enemies), the weak start, the shotgun (the workhorse; Quake's is hitscan with
a long reach), the double shotgun (a close burst), sustained fire (chaingun, nailgun), splash (rockets straight,
grenades that bounce), high damage per second (plasma, lightning), a room-clearer. Each weapon a distinct job (Doom
Eternal); no simple best-to-worst order (Unreal). **Unreal's alternate fire** gives each gun a second range or a second
delivery: a charged shot; a stream or a spread; a beam or a slow core the beam detonates (a combo); a spread or a lobbed
burst; rockets loaded up to six, or lobbed as grenades; blades or guided blades.

**Feel** (The Astronauts' "Making the gun come to life"; Vlambeer): the hands move, not only the gun; a short shake each
shot; recoil up, its sideways part settling faster than its vertical; a flash that dazzles for a moment; muzzle smoke
that fades fast, impact smoke denser and slower (so they read apart); decals by surface and enemy; shake against the
direction of fire; debris and smoke that linger; the shotgun a sharp crack, not a thud; pain reactions that say how well
a weapon works (Doom 2016).

## 8. What shooters have that we had not (the second pass)

Checked against our code (`git grep` of `packages/`, `games/`, `site/src`): none of these were there.

**The ten essentials** for a classic shooter done with care, by the second pass's judgment:

1. **Pain chance per type, rolled each hit, and infighting** (Doom): many pellets stagger more, bosses hardly ever.
2. **A bestiary and bosses:** distinct silhouettes and bodies (flyers, swarms, a summoner, a resurrector), each with
   its sight, attack and pain sounds; a boss with a health bar and phases.
3. **Power-ups and health over the top:** a damage multiplier, invulnerability, a berserk fist, invisibility, a suit
   against hazards; a sphere that raises health past 100, draining slowly back.
4. **Skill levels that change the map itself:** each thing placed carries the skills it appears on, plus factors of
   damage and ammunition, faster monsters; and the modern sliders (damage taken and dealt, aggression, projectile
   speed). The skill goes in the replay.
5. **An automap** that shows what was seen, keys and found secrets.
6. **Where a hit came from:** a mark round the screen, its strength, health or armour; a warning of what is off
   screen; **hit stop** of 10 to 20 ms on heavy hits (in the view, never the step).
7. **Gibs and permanence:** overkill past a threshold breaks a body apart; holes, scorches and stains stay; bodies and
   debris stay.
8. **The remasters' options:** keys rebound in a menu; field of view in horizontal degrees; the crosshair's style, size,
   colour; sensitivity by axis; toggle or hold; always run; brightness; a switch for flashes; colour-blind filters.
9. **Quicksave, quickload, autosave, an instant restart**; a speedrun timer; a bestiary to read.
10. **The encounter kit:** monsters that wait deaf until they see; sound that travels through open space and stops at
    shut doors; closets and teleported arrivals.

**Next, by value:** alternate fire (it should cost more ammunition, or it cancels the weapon's own job); quick melee
and grenade without switching, last-weapon toggle, auto-switch as a setting, a wheel for the gamepad; a backpack that
raises the ammunition limits; tally screens (kills, items, secrets, time against par), episodes and a secret level;
a set piece to start with a bang; logs and environmental story; one trick per level used and dropped (Titanfall 2);
weak points and armour that breaks off; enemies that dodge slow projectiles (not hitscan, which gives the choice
weight); squad tactics that say what they do out loud (F.E.A.R.); Quake's air control (strafe jumping); mantling;
ladders; low-health and empty-weapon cues; roll on strafing, a dip on landing, weapon lag and sway; burning deaths;
projectiles that light what they pass; flicker and strobe lights; casings; the weapon held left, right or centred;
**HRTF** panning (ours only pans left and right: behind sounds like in front), occlusion that bends round doors, reverb
by room; music by the fight's intensity; a horde mode; a level editor and maps to share.

**Ours that is weaker than the genre's:** one humanoid body for every enemy; the field of view labelled in vertical
degrees (three's) where players think horizontally; stereo panning only; options at about half of a modern remaster's;
reload on every weapon (Doom, Quake and Serious Sam have none: keep it where it is a decision, as a double barrel or a
shotgun loaded shell by shell).

## Sources

Level design: [icastlight on Romero's book](https://icastlight.blogspot.com/2024/01/lessons-from-hell-john-romeros-level.html) ·
[eev.ee, make a Doom level 2](https://eev.ee/blog/2015/12/30/you-should-make-a-doom-level-part-2/) ·
[eev.ee, Doom's scale](https://eev.ee/blog/2016/10/10/doom-scale/) ·
[Shacknews on Doom](https://shacknews.com/article/99662/stairway-to-badass-the-making-and-remaking-of-doom?page=6) ·
[Shacknews on Quake 4](https://www.shacknews.com/article/101156/rocket-jump-quake-and-the-golden-age-of-first-person-shooters?page=4),
[9](https://www.shacknews.com/article/101156/rocket-jump-quake-and-the-golden-age-of-first-person-shooters?page=9) ·
[Doom's horseshoe](https://gamedeveloper.com/design/level-design-doom-s-quot-horseshoe-quot-) ·
[Romero dissects Doom](https://gameinformer.com/b/news/archive/2015/01/23/john-romero-dissects-doom-s-design-while-playing-it.aspx) ·
[lessons from classic Doom](https://gamedeveloper.com/design/what-lessons-can-action-games-learn-from-classic-doom-) ·
[history of level design 1](https://www.gamedeveloper.com/disciplines/educational-feature-a-history-and-analysis-of-level-design-in-3d-computer-games---pt-1),
[2](https://www.gamedeveloper.com/design/educational-feature-a-history-and-analysis-of-level-design-in-3d-computer-games---pt-2) ·
[Kill Screen on Doom II](https://www.killscreen.com/doom-ii-and-descent-into-chaos/) ·
[classicdoom, level 2](https://classicdoom.com/level2.htm) ·
[Doom's monsters (Wikibooks)](https://en.wikibooks.org/wiki/Doom/Monster_descriptions) ·
[Bleszinski and Levelord](https://quartertothree.com/features/doubletime/cliffyB_and_levelord/on_level_design.shtml) ·
[jaquaying Quake's maps](https://psionicblastfromthepast.blogspot.com/2020/07/jaquaying-quake-maps-analysis-of-quake.html) ·
[a return to Quake](https://www.gamedeveloper.com/game-platforms/a-return-to-quake-retrospective) ·
QuakeWiki: [E1M1](<https://quakewiki.org/wiki/E1M1:_The_Slipgate_Complex_(Quake)>), [E1M3](<https://quakewiki.org/wiki/E1M3:_The_Necropolis_(Quake)>),
[E1M8](<https://quakewiki.org/wiki/E1M8:_Ziggurat_Vertigo_(Quake)>), [E2M1](<https://quakewiki.org/wiki/E2M1:_The_Installation_(Quake)>),
[Shambler](https://quakewiki.org/wiki/Shambler), [Ogre](https://quakewiki.org/wiki/Ogre), [map metrics](https://www.quakewiki.org/wiki/Map_metrics) ·
[Jokey's guide](https://dondeq2.com/2017/07/29/jokeys-guide-to-quake-level-design/) ·
Level Design Book: [Quake metrics](https://book.leveldesignbook.com/process/blockout/metrics/quake), [combat](https://book.leveldesignbook.com/process/combat),
[encounters](https://book.leveldesignbook.com/process/combat/encounter), [layout](https://book.leveldesignbook.com/process/layout),
[circulation](https://book.leveldesignbook.com/process/layout/flow/circulation), [verticality](https://book.leveldesignbook.com/process/layout/flow/verticality) ·
[the door problem of combat](https://gamedeveloper.com/design/the-door-problem-of-combat-design) ·
[on monster design](https://gamedeveloper.com/design/on-monster-design) ·
Liandri Archives: [Vortex Rikers](https://unrealarchive.org/wikis/the-liandri-archives/Vortex_Rikers.html), [NyLeve's Falls](https://unrealarchive.org/wikis/the-liandri-archives/NyLeve's_Falls.html),
[Sunspire](https://unrealarchive.org/wikis/the-liandri-archives/The_Sunspire.html), [Unreal](https://unrealarchive.org/wikis/the-liandri-archives/Unreal.html) ·
[Unreal's aliens (Kotaku)](https://kotaku.com/how-the-original-unreal-got-aliens-right-1609240119) ·
[DUSK and the 90s](https://gamedeveloper.com/design/more-than-a-throwback-how-i-dusk-i-nails-the-best-parts-of-90s-fps-games) ·
[making the gun come to life](https://www.theastronauts.com/2019/03/making-gun-come-to-life/) ·
[Vlambeer's advice](https://gamedeveloper.com/design/vlambeer-co-founder-shares-advice-on-building-better-action-games) ·
[push-forward combat](https://www.gamedeveloper.com/game-platforms/pushing-push-forward-combat-with-gameplay) ·
[Doom 2016's AI](https://www.gamedeveloper.com/design/cyber-demons-the-ai-of-doom-2016-) ·
[Doom: flow through level design](https://gamedeveloper.com/design/doom---flow-through-level-design).

What we lack: [Doom's design elements](https://www.gamedeveloper.com/design/the-devil-s-in-the-details-analyzing-doom-s-design-elements-and-nuances) ·
[Doom Eternal's resources](https://www.gamedeveloper.com/design/the-aggressive-resource-management-of-i-doom-eternal-i-) ·
[the AI of Doom (1993)](https://gamedeveloper.com/blogs/the-ai-of-doom-1993) ·
[7 suggestions for weapons](https://gamedeveloper.com/design/7-suggestions-for-having-interesting-weapons-in-shooters) ·
[Titanfall 2's Effect and Cause](https://gamedeveloper.com/design/a-close-analysis-of-i-titanfall-2-s-i-level-effect-and-cause) ·
[Ion Fury, by its developers](https://blog.playstation.com/?p=224424) ·
[DOOM + DOOM II accessibility](https://slayersclub.bethesda.net/en-AU/news/doom-doomii-accessibility-guide) ·
[DOOM: The Dark Ages accessibility](https://slayersclub.bethesda.net/en-EU/article/doom-the-dark-ages-accessibility-guide) ·
[Quake II Enhanced accessibility](https://bethesda.net/en-US/news/quake-ii-enhanced-accessibility-options) ·
[Dusk](<https://en.wikipedia.org/wiki/Dusk_(video_game)>) · [Ion Fury](https://en.wikipedia.org/wiki/Ion_Fury) ·
[PannerNode's panning model](https://developer.mozilla.org/en-US/docs/Web/API/PannerNode/panningModel).
