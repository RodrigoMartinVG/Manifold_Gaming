"""
THE ARCHITECT'S SURFACES (the forge's S2, decision 0038): what a structure's faces are drawn with, made by this script,
run by Blender without a screen (`npm run art:surfaces`), never by hand. It writes `packages/architect/assets/surfaces.glb`,
one small square a surface, each with its material (its colour's picture, its relief's, how rough and how metal it is,
what of it glows), and beside it `surfaces.json`: each surface's picture size in the world (`tile`, meters: the faces are
mapped a meter a meter, so a picture covers `tile` × `tile` m and runs on across faces), its roughness, its metal, its glow.

Every picture is made here with numpy, periodic by construction, from a fixed seed: the same bytes on every run (as the
kit's: Blender's noise and brick nodes do not wrap, and Cycles' baking adds its own noise). Each surface is a height
(its relief) and a colour; the relief's slopes make its normal map (tangent space, +x along the picture's u, +y along
its v, as the architect maps a face: along a wall to the right and up; on a floor by x and −z).
"""

import json
import os
import sys

import bpy
import numpy as np

# The Blender these bytes come from (stage 5.5d): another version may write other bytes for the same script,
# and `npm run art:check` compares them with the committed files. Bumped by hand, with every asset made again.
BLENDER = (4, 5)
if tuple(bpy.app.version[:2]) != BLENDER:
    sys.exit(f"{os.path.basename(__file__)}: made with Blender {BLENDER[0]}.{BLENDER[1]}, and this is {bpy.app.version_string}")

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "packages/architect/assets/surfaces.glb"

bpy.ops.wm.read_factory_settings(use_empty=True)

rng = np.random.default_rng(3801)
SIZE = 512


# ---------------------------------------------------------------- noise that wraps


def noise(size, cells_u, cells_v=None):
    """Value noise that wraps: a lattice of cells_u × cells_v random values, eased between (0 to 1)."""
    cells_v = cells_v or cells_u
    lattice = rng.random((cells_v, cells_u))

    def axis(cells):
        t = np.arange(size) * cells / size
        i0 = np.floor(t).astype(int)
        f = t - i0
        return i0, (i0 + 1) % cells, f * f * (3 - 2 * f)

    v0, v1, sv = axis(cells_v)
    u0, u1, su = axis(cells_u)
    sv, su = sv[:, None], su[None, :]
    top = lattice[np.ix_(v0, u0)] * (1 - su) + lattice[np.ix_(v0, u1)] * su
    bottom = lattice[np.ix_(v1, u0)] * (1 - su) + lattice[np.ix_(v1, u1)] * su
    return top * (1 - sv) + bottom * sv


def fbm(size, cells=(4, 8, 16, 32, 64), stretch=1):
    """Noise of several sizes, each half as strong as the last (0 to 1, about 0.5)."""
    total, weight, amp = np.zeros((size, size)), 0.0, 1.0
    for c in cells:
        total += amp * noise(size, c * stretch, c)
        weight += amp
        amp *= 0.5
    return total / weight


def grid(size):
    """Each pixel's u and v (0 to 1, across and up)."""
    t = (np.arange(size) + 0.5) / size
    return t[None, :].repeat(size, 0), t[:, None].repeat(size, 1)


def courses(size, rows, stones, jitter=0.18, lean=0.0):
    """Stones laid in `rows` courses, `stones` a course, each course cut at its own places (the cuts wrap). Each pixel's
    stone tint (about 1), its stone's index, and how far it is from a joint (in parts of the picture)."""
    u, _ = grid(size)
    u = u[0]
    tint = np.ones((size, size))
    away = np.ones((size, size))
    ids = np.zeros((size, size))
    height = 1 / rows
    for r in range(rows):
        lo, hi = int(r * size / rows), int((r + 1) * size / rows)
        offset = rng.random() if lean == 0 else (r * lean) % 1
        cuts = np.sort((offset + (np.arange(stones) + rng.uniform(-jitter, jitter, stones)) / stones) % 1)
        index = np.searchsorted(cuts, u) % stones
        tints = 1 + rng.normal(0, 0.08, stones)
        across = np.min(np.abs(((u[:, None] - cuts[None, :]) + 0.5) % 1 - 0.5), axis=1)
        v = (np.arange(lo, hi) + 0.5) / size - r * height
        up = np.minimum(v, height - v)
        tint[lo:hi, :] = tints[index][None, :]
        ids[lo:hi, :] = (r * stones + index)[None, :]
        away[lo:hi, :] = np.minimum(up[:, None], across[None, :])
    return tint, ids, away


def color(hex_color):
    return np.array([int(hex_color[i : i + 2], 16) / 255 for i in (0, 2, 4)])


def mix(a, b, t):
    return a[None, None, :] * (1 - t[..., None]) + b[None, None, :] * t[..., None]


def bevel(away, joint, width):
    """A stone's height from its distance to a joint: 0 in the joint, rising over `width` to 1."""
    return np.clip((away - joint / 2) / width, 0, 1) ** 0.7


# ---------------------------------------------------------------- the surfaces: (colour sRGB, height 0..1, glow sRGB or None)


def stone():
    # Courses a third of a meter high in a picture of 2 m (six courses), two stones a meter, worn, joints recessed.
    tint, ids, away = courses(SIZE, 6, 4)
    h = bevel(away, 0.012, 0.03)
    grain = fbm(SIZE)
    pits = np.clip((noise(SIZE, 96) - 0.78) * 4, 0, 1)
    height = h * (0.85 + 0.15 * grain) - 0.25 * pits * h
    shade = tint * (0.78 + 0.4 * grain) * (0.8 + 0.2 * h)
    rgb = mix(color("5a544b"), color("8f877a"), np.clip(shade - 0.3, 0, 1)) * (0.92 + 0.08 * h)[..., None]
    return rgb, height, None


def flagstone():
    # Flagstones of 0.5 to 0.7 m, rows shifted, their faces uneven; the joints dark and deep.
    tint, ids, away = courses(SIZE, 3, 3, jitter=0.25)
    h = bevel(away, 0.016, 0.04)
    grain = fbm(SIZE)
    tilt = noise(SIZE, 6) - 0.5
    height = h * (0.8 + 0.2 * grain + 0.15 * tilt)
    rgb = mix(color("3e3a33"), color("847c6f"), np.clip(tint * (0.7 + 0.5 * grain), 0, 1) * h)
    return rgb, height, None


def plaster():
    grain = fbm(SIZE, (4, 8, 16, 32, 64, 128))
    stains = np.clip((fbm(SIZE, (2, 4, 8)) - 0.45) * 2.5, 0, 1)
    cracks = np.clip(1 - np.abs(noise(SIZE, 12) - 0.5) * 40, 0, 1) * np.clip((noise(SIZE, 4) - 0.55) * 4, 0, 1)
    height = 0.5 + 0.15 * grain - 0.3 * cracks
    rgb = color("b8ae9d")[None, None, :] * (0.92 + 0.12 * grain - 0.12 * stains - 0.25 * cracks)[..., None]
    return rgb, height, None


def brick():
    # Bricks of 0.25 × 0.075 m in a picture of 2 m: 24 courses, 8 a course, each course half a brick on.
    tint, ids, away = courses(SIZE, 24, 8, jitter=0.0, lean=0.5 / 8)
    h = bevel(away, 0.004, 0.006)
    grain = fbm(SIZE, (16, 32, 64))
    burnt = (np.sin(ids * 12.9898) * 43758.5453) % 1
    shade = tint * (0.85 + 0.3 * grain)
    brick_rgb = mix(color("6e3a2a"), color("a35d43"), np.clip(shade - 0.4 + 0.2 * burnt, 0, 1))
    mortar = color("8a8274")[None, None, :] * (0.85 + 0.2 * grain[..., None])
    rgb = np.where(h[..., None] > 0.05, brick_rgb, mortar)
    return rgb, h * (0.9 + 0.1 * grain), None


def metal():
    # Plates of a meter, their seams, a row of rivets along each; brushed and worn at the edges.
    u, v = grid(SIZE)
    pu, pv = (u * 2) % 1, (v * 2) % 1
    seam = np.minimum(np.minimum(pu, 1 - pu), np.minimum(pv, 1 - pv))
    plate = np.clip(seam / 0.006, 0, 1)
    rivet_u = np.minimum(np.abs(pu - 0.04), np.abs(pu - 0.96))
    rivet_along = np.abs(((pv * 8) % 1) - 0.5) / 8
    rivets = np.clip(1 - np.hypot(rivet_u, rivet_along) / 0.012, 0, 1)
    rivet_v = np.minimum(np.abs(pv - 0.04), np.abs(pv - 0.96))
    rivet_across = np.abs(((pu * 8) % 1) - 0.5) / 8
    rivets = np.maximum(rivets, np.clip(1 - np.hypot(rivet_v, rivet_across) / 0.012, 0, 1))
    brushed = noise(SIZE, 256, 4)
    wear = np.clip((fbm(SIZE, (4, 8, 16)) - 0.5) * 2, 0, 1)
    height = 0.5 * plate + 0.35 * rivets ** 0.5 + 0.03 * brushed
    shade = 0.8 + 0.15 * brushed + 0.2 * wear * (1 - plate) + 0.1 * rivets
    rgb = color("6c737a")[None, None, :] * shade[..., None]
    return rgb, height, None


def rust():
    grain = fbm(SIZE, (4, 8, 16, 32, 64, 128))
    patches = np.clip((fbm(SIZE, (3, 6, 12)) - 0.42) * 3, 0, 1)
    flakes = np.clip((noise(SIZE, 160) - 0.7) * 5, 0, 1) * patches
    height = 0.5 + 0.2 * patches + 0.15 * flakes - 0.1 * grain
    base = mix(color("5e6266"), color("7a4127"), patches)
    rgb = base * (0.8 + 0.35 * grain - 0.25 * flakes)[..., None]
    return rgb, height, None


def grate():
    # Bars every 4 cm across, every 8 cm along: a grid of metal over darkness, a meter a picture.
    u, v = grid(SIZE)
    bu = np.abs(((u * 25) % 1) - 0.5) * 2
    bv = np.abs(((v * 12.5) % 1) - 0.5) * 2
    bar = np.maximum(np.clip((bu - 0.72) / 0.1, 0, 1), np.clip((bv - 0.82) / 0.08, 0, 1))
    grain = fbm(SIZE, (8, 16, 32))
    height = 0.1 + 0.8 * bar
    rgb = mix(color("111214"), color("6a6f74") * 1.0, bar * (0.8 + 0.3 * grain))
    return rgb, height, None


def timber():
    # Planks of 0.2 m along the picture's v (a floor's along x, a wall's up), their grain, the gaps between them.
    u, v = grid(SIZE)
    planks = 10
    index = np.floor(u * planks).astype(int)
    tints = 1 + rng.normal(0, 0.1, planks)
    shift = rng.random(planks)
    grain = fbm(SIZE, (2, 4, 8, 16), stretch=1)
    rings = np.sin((u * planks * 7 + noise(SIZE, 8, 2) * 3) * 6.2831) * 0.5 + 0.5
    ends = np.abs((((v + shift[index]) * 2) % 1) - 0.5) * 2
    edge = np.abs((u * planks) % 1 - 0.5) * 2
    gap = np.clip((1 - edge) / 0.05, 0, 1) * np.clip((1 - ends) / 0.01, 0, 1)
    height = 0.6 * gap + 0.05 * rings
    shade = tints[index] * (0.75 + 0.3 * grain + 0.12 * rings) * (0.55 + 0.45 * gap)
    rgb = mix(color("3d2a1b"), color("8a643f"), np.clip(shade - 0.25, 0, 1))
    return rgb, height, None


def concrete():
    # Cast in boards of 0.5 m (their lines faint), pocked, stained down from the top of each pour.
    u, v = grid(SIZE)
    grain = fbm(SIZE, (8, 16, 32, 64, 128))
    pocks = np.clip((noise(SIZE, 200) - 0.82) * 6, 0, 1)
    board = np.abs(((v * 8) % 1) - 0.5) * 2
    lines = np.clip((board - 0.93) / 0.07, 0, 1)
    stain = np.clip((fbm(SIZE, (2, 4, 8)) - 0.4) * 2, 0, 1) * ((v * 8) % 1)
    height = 0.5 + 0.1 * grain - 0.4 * pocks - 0.2 * lines
    rgb = color("8e8c85")[None, None, :] * (0.85 + 0.2 * grain - 0.2 * pocks - 0.08 * lines - 0.12 * stain)[..., None]
    return rgb, height, None


def tiles():
    # Tiles of 0.25 m, their grout, a few cracked, a meter a picture.
    u, v = grid(SIZE)
    tu, tv = (u * 4) % 1, (v * 4) % 1
    seam = np.minimum(np.minimum(tu, 1 - tu), np.minimum(tv, 1 - tv))
    h = np.clip((seam - 0.01) / 0.02, 0, 1)
    ids = np.floor(u * 4) + 4 * np.floor(v * 4)
    tint = 1 + 0.06 * (((np.sin(ids * 7.13) * 951.7) % 1) - 0.5)
    grain = fbm(SIZE, (16, 32, 64))
    rgb = mix(color("4d4f4c"), color("a9b0aa"), h * tint * (0.9 + 0.15 * grain))
    return rgb, h * (0.95 + 0.05 * grain), None


def rock():
    grain = fbm(SIZE, (2, 4, 8, 16, 32, 64))
    ridges = 1 - np.abs(fbm(SIZE, (3, 6, 12, 24)) - 0.5) * 2
    cracks = np.clip(1 - np.abs(noise(SIZE, 10) - 0.5) * 30, 0, 1)
    height = 0.6 * grain + 0.4 * ridges ** 3 - 0.3 * cracks
    rgb = mix(color("3b352e"), color("7a7064"), np.clip(height, 0, 1))
    return rgb, height, None


def slag():
    # Black glassy slag, its cracks still glowing.
    grain = fbm(SIZE, (4, 8, 16, 32, 64))
    cells = 1 - np.abs(fbm(SIZE, (4, 8, 16)) - 0.5) * 2
    vein = np.clip((cells - 0.93) / 0.04, 0, 1)
    height = 0.6 - 0.5 * vein + 0.2 * grain
    rgb = mix(color("17120f"), color("3a2b24"), grain) * (1 - vein[..., None]) + color("ff7a1a")[None, None, :] * vein[..., None]
    glow = color("ff6a10")[None, None, :] * (vein ** 1.5)[..., None]
    return rgb, height, glow


def door():
    # A door's leaf: a frame round it, two panels, rivets at the panels' corners; dark steel.
    u, v = grid(SIZE)
    pu, pv = (u * 2) % 1, (v * 2) % 1
    frame = np.minimum(np.minimum(pu, 1 - pu), np.minimum(pv, 1 - pv))
    panel = np.clip((frame - 0.08) / 0.02, 0, 1)
    inner = np.clip((frame - 0.14) / 0.02, 0, 1)
    brushed = noise(SIZE, 4, 256)
    wear = np.clip((fbm(SIZE, (4, 8, 16)) - 0.55) * 3, 0, 1)
    height = 0.6 - 0.3 * panel + 0.15 * inner + 0.02 * brushed
    shade = 0.75 + 0.15 * brushed + 0.25 * wear * (1 - panel) - 0.08 * panel
    rgb = color("5a6066")[None, None, :] * shade[..., None]
    return rgb, height, None


def platform():
    # Diamond plate: raised lozenges in rows, each row turned the other way.
    u, v = grid(SIZE)
    n = 24
    cu, cv = (u * n) % 1 - 0.5, (v * n) % 1 - 0.5
    row = np.floor(u * n) + np.floor(v * n)
    flip = (row % 2) * 2 - 1
    a = (cu + flip * cv) / 1.41421356
    b = (cu - flip * cv) / 1.41421356
    lozenge = np.clip(1 - (np.abs(a) / 0.32 + np.abs(b) / 0.06), 0, 1)
    grain = fbm(SIZE, (8, 16, 32))
    height = 0.3 + 0.6 * lozenge ** 0.5
    rgb = color("666c71")[None, None, :] * (0.8 + 0.15 * grain + 0.15 * lozenge)[..., None]
    return rgb, height, None


def trim():
    # A builder's moulding: dark stone, smooth, a groove along it.
    u, v = grid(SIZE)
    grain = fbm(SIZE, (8, 16, 32), stretch=4)
    groove = np.clip(1 - np.abs(((v * 16) % 1) - 0.5) / 0.08, 0, 1)
    height = 0.6 - 0.3 * groove + 0.05 * grain
    rgb = color("3e3a35")[None, None, :] * (0.85 + 0.25 * grain - 0.2 * groove)[..., None]
    return rgb, height, None


# Each surface: how it is made, its picture's size in the world (m), its roughness, its metal, how far its relief stands.
SURFACES = {
    "stone": (stone, 2.0, 0.9, 0.0, 0.035),
    "flagstone": (flagstone, 2.0, 0.85, 0.0, 0.03),
    "plaster": (plaster, 2.0, 0.95, 0.0, 0.008),
    "brick": (brick, 2.0, 0.9, 0.0, 0.015),
    "metal": (metal, 2.0, 0.45, 0.75, 0.01),
    "rust": (rust, 2.0, 0.8, 0.35, 0.01),
    "grate": (grate, 1.0, 0.5, 0.8, 0.02),
    "timber": (timber, 2.0, 0.75, 0.0, 0.01),
    "concrete": (concrete, 4.0, 0.92, 0.0, 0.02),
    "tiles": (tiles, 1.0, 0.35, 0.0, 0.006),
    "rock": (rock, 4.0, 0.95, 0.0, 0.08),
    "slag": (slag, 2.0, 0.6, 0.1, 0.03),
    "door": (door, 2.0, 0.5, 0.7, 0.012),
    "platform": (platform, 2.0, 0.5, 0.75, 0.006),
    "trim": (trim, 1.0, 0.4, 0.0, 0.004),
}


def normal_map(height, tile, depth):
    """The relief's normal map: the height's slopes (its finite differences, wrapping) over the picture's meters."""
    meters = tile / height.shape[0]
    hu = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) / (2 * meters)
    hv = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) / (2 * meters)
    n = np.stack([-hu * depth, -hv * depth, np.ones_like(height)], axis=-1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def image(name, rgb, colorspace):
    """A picture for Blender from an array (rows from the bottom), packed into the file."""
    size = rgb.shape[0]
    img = bpy.data.images.new(name, size, size, alpha=False)
    img.colorspace_settings.name = colorspace
    rgba = np.concatenate([np.clip(rgb, 0, 1), np.ones((size, size, 1))], axis=2)
    img.pixels.foreach_set(rgba.astype(np.float32).ravel())
    img.pack()
    return img


meta = {}
for i, (name, (make, tile, roughness, metal_, depth)) in enumerate(SURFACES.items()):
    rgb, height, glow = make()
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    bsdf = nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metal_
    base = nodes.new("ShaderNodeTexImage")
    base.image = image(f"{name}_color", rgb, "sRGB")
    links.new(base.outputs["Color"], bsdf.inputs["Base Color"])
    relief = nodes.new("ShaderNodeTexImage")
    relief.image = image(f"{name}_normal", normal_map(height, tile, depth * 20), "Non-Color")
    bump = nodes.new("ShaderNodeNormalMap")
    links.new(relief.outputs["Color"], bump.inputs["Color"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    if glow is not None:
        lit = nodes.new("ShaderNodeTexImage")
        lit.image = image(f"{name}_glow", glow, "sRGB")
        links.new(lit.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 1.0
    # One square a surface, a meter, side by side, its UVs the picture's.
    bpy.ops.mesh.primitive_plane_add(size=1, location=(i * 1.2, 0, 0))
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(m)
    meta[name] = {"tile": tile, "roughness": roughness, "metalness": metal_, "glow": glow is not None}

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format="GLB",
    export_image_format="JPEG",
    export_jpeg_quality=90,
    export_apply=True,
    export_yup=True,
)
with open(os.path.join(os.path.dirname(OUT), "surfaces.json"), "w") as f:
    json.dump({"surfaces": meta}, f, indent=2, sort_keys=True)
    f.write("\n")
print(f"{OUT}: {len(meta)} surfaces")
