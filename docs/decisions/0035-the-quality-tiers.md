# 0035. The quality tiers: the floor smoothed in one pass, its budget measured on the Iris Plus

- **Status:** accepted (2026-11-20), under the author's instruction to go through the forest following these
  recommendations
- **Date:** 2026-11-20 (the forest's F1, from F0e's sweep; refines decision 0026's budget)

## Context

Decision 0032 asked for two tiers, a **floor** (the author's Iris Plus, which the tests guard) and a **high** tier
on a reference machine chosen in F0, with numbers measured by F0's budget sweep, and wrote hypotheses for them: on the
floor 300 draw calls, 150,000 to 250,000 triangles if the sweep allowed it, six lights, a frame within 16 ms.

F0e swept the engine's own stage on the Iris Plus at 1440 × 900 (a frame drawn and waited for, in Chromium on Metal):

- **The look was the cost, not the scene.** The games' look (5j's atmosphere: the finished image's passes, the glow,
  the vignette, the tone) took 27.9 ms a frame with nothing drawn; without the look, 3.4 ms. Of the 27.9, about 18
  were the four samples a pixel: three's composer makes its second target a copy of the first, so every pass after
  the scene read and wrote multisampled targets and paid their resolve.
- **The scene is cheap:** about 3 µs a draw call and 1.5 ns an instanced triangle on top of the look (300 calls and
  250,000 triangles, about 1.5 ms).
- **Fixed in F1, in the layer it lived in** (`post.ts`): the scene's pass alone is multisampled, into a target of its
  own, and the chain's targets have none. The look with four samples now takes about 15 ms with nothing drawn, and
  with no samples and FXAA (one pass over the finished image, after the tone) about 10.4 (measured twice; the runs
  differ by about 1.5 ms).

No machine with a dedicated GPU was at hand in F0: the high tier's machine is still to be chosen.

## Decision

### The floor (the Iris Plus)

| Knob          | The floor                                                                            |
| ------------- | ------------------------------------------------------------------------------------ |
| Anti-aliasing | No samples a pixel; FXAA, one pass after the tone                                    |
| Resolution    | The screen's pixels, 1×                                                              |
| Glow          | On (the lamps, the shield's light: about 2.5 to 4.5 ms of the look)                  |
| Lights        | 6 real ones; what is decorative glows by emission and halos                          |
| Shadows       | None, as today; F3 measures a small map that follows the character before adding one |
| Draw calls    | ≤ 300 a frame (about 1 ms)                                                           |
| Triangles     | ≤ 250,000 a frame (instanced where repeated: about 0.4 ms)                           |
| Frame         | ≤ 16 ms: the look about 10.5, the scene about 1.5, room for the rest                 |

What `quality.ts` says today: `samples: 0, fxaa: true`, and the budget's numbers move from 0026's 300 calls and
50,000 triangles to 300 and 250,000 when F3's drawing at scale brings the instancing and the levels of detail that
keep a frame within them (until then the games' levels, which are within 50,000, are checked against 50,000).

F3 makes the look cheaper still: its passes after the scene (what cannot be a colour, the vignette, the output) are
one shader (the roadmap's R4), and the copy of the multisampled scene goes when there are no samples.

### The high tier

The floor's look with four samples a pixel on the scene alone, shadows (4096 or cascades, ± 60 m), twice the ground
cover, the far view's levels of detail out to the rim: 0032's targets (≤ 700 draw calls, ≤ 1,000,000 triangles, ≤ 8 ms
on its machine). Its machine is chosen when one with a dedicated GPU is at hand; until then its numbers say "to be
measured", and nothing is designed that only it can show.

### How a tier is measured

The lab page `laboratorio/presupuesto` and `perf/gpu-sweep.mjs` (F0e): the engine's stage, a frame drawn and waited
for, the look's knobs one by one. Each tier's numbers are re-measured when the look changes (F3, F8).

## Alternatives considered

- **Four samples at 75 % of the resolution** (about 9.4 ms): smooth edges, a softer picture; FXAA at full resolution
  keeps the floor's detail for about the same cost.
- **No glow on the floor:** saves 2.5 to 4.5 ms, but the forest's light (the shield, the spring, the night) is its
  look and its gameplay; it stays.
- **Keeping four samples and dropping the look on the floor:** the floor is a look of its own (0032), designed first.

## Consequences

- Every game today gets the floor's change at once: the view only, no bit of any simulation.
- `Tier` gains `fxaa`; the chain's scene pass owns its multisampled target.
- F3 brings the budget's triangles to 250,000 with the instancing, and merges the look's passes.
