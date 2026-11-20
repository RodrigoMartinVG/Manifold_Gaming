"""
THE FOREST'S TREES (the forest's F3b, decision 0032): the old trees of the valley, made by this script, run by
Blender without a screen (`npm run art:trees`), never by hand. It writes `packages/forest/assets/trees.glb`, every
variant two nodes (`tree_<n>`, near; `tree_<n>_far`, far: its level of detail), and beside it `trees.json`: each
variant's collision (its trunk, in its own frame), its height, how wide its crown is and its triangles. What is
drawn and what collides come from the same numbers here, so they cannot drift apart.

- Big, as the forest is built around the engine's character (decision 0032: trees of 30 to 40 m): a trunk 1.4 to
  1.8 m thick at its foot, tapering, its roots flaring into the ground (sunk 0.6 m, so a variant stands on gentle
  slopes), a few heavy branches leaning out, and a crown of leafy masses.
- Near, under 1,400 triangles; far, under 160 (a trunk of six faces and three masses): what the floor's budget
  of 250,000 triangles takes for hundreds of trees in sight (decision 0035).
- Two materials, the palette's: bark and leaves (the floor's look: its colors, no pictures yet).
- Its collision: the trunk as one box, its foot to where its branches start (what a character walks into); the
  roots and the branches are drawn only (the canopy's, F4, will add what it climbs and stands on).

Built in Blender's frame (Z up, −Y forward): an engine point (x, y, z) is Blender's (x, −z, y). Seeded, so the same
script gives the same trees, and the same bytes (`npm run art:check`).
"""

import json
import math
import os
import random
import sys

import bmesh
import bpy

BLENDER = (4, 5)
if tuple(bpy.app.version[:2]) != BLENDER:
    sys.exit(f"{os.path.basename(__file__)}: made with Blender {BLENDER[0]}.{BLENDER[1]}, and this is {bpy.app.version_string}")

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "packages/forest/assets/trees.glb"

bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb(hex_color):
    c = [int(hex_color[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def material(name, hex_color, roughness):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*srgb(hex_color), 1)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*srgb(hex_color), 1)
    bsdf.inputs["Roughness"].default_value = roughness
    return m


BARK = material("bark", "5a4636", 0.95)
LEAVES = material("leaves", "4f7a3a", 0.85)

# The variants: height (m), trunk's radius at its foot, where the crown starts (of the height), its masses, its lean.
VARIANTS = [
    {"height": 32.0, "radius": 0.8, "crown": 0.55, "masses": 7, "seed": 11},
    {"height": 36.0, "radius": 0.9, "crown": 0.6, "masses": 8, "seed": 23},
    {"height": 28.0, "radius": 0.7, "crown": 0.5, "masses": 6, "seed": 37},
]
SUNK = 0.6


def tapered(bm, base, top, r0, r1, sides, mat_index, flare=0.0):
    """A tapered tube from base to top (Blender points), its foot flared out by `flare` (roots)."""
    rings = []
    steps = 3 if flare else 1
    for k in range(steps + 1):
        t = k / steps
        p = [base[i] + (top[i] - base[i]) * t for i in range(3)]
        r = r0 + (r1 - r0) * t
        if flare and k == 0:
            r *= 1.0 + flare
        ring = []
        for s in range(sides):
            a = 2 * math.pi * s / sides
            ring.append(bm.verts.new((p[0] + r * math.cos(a), p[1] + r * math.sin(a), p[2])))
        rings.append(ring)
    for k in range(steps):
        for s in range(sides):
            a, b = rings[k][s], rings[k][(s + 1) % sides]
            c, d = rings[k + 1][(s + 1) % sides], rings[k + 1][s]
            f = bm.faces.new((a, b, c, d))
            f.material_index = mat_index
    cap = bm.faces.new(list(reversed(rings[-1])))
    cap.material_index = mat_index
    return rings


def mass(bm, center, radius, subdiv, mat_index, squash=0.7):
    """A leafy mass: an icosphere, squashed a little, its corners pushed in and out (seeded) so it is not a ball."""
    made = bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=radius)
    for v in made["verts"]:
        jitter = 1.0 + 0.18 * (random.random() - 0.5)
        v.co.x = center[0] + v.co.x * jitter
        v.co.y = center[1] + v.co.y * jitter
        v.co.z = center[2] + v.co.z * jitter * squash
    for f in {f for v in made["verts"] for f in v.link_faces}:
        f.material_index = mat_index


def tree(name, v, far):
    random.seed(v["seed"])
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(BARK)
    obj.data.materials.append(LEAVES)
    bm = bmesh.new()
    h = v["height"]
    r = v["radius"]
    crown = h * v["crown"]
    sides = 6 if far else 10
    lean = (random.uniform(-0.6, 0.6), random.uniform(-0.6, 0.6))
    # The trunk: from under the ground to its top, its foot flared (roots), leaning a little.
    tapered(bm, (0, 0, -SUNK), (lean[0], lean[1], h * 0.92), r, r * 0.25, sides, 0, flare=0.0 if far else 0.8)
    if not far:
        # Its roots: four low wedges out from its foot.
        for k in range(4):
            a = math.pi / 2 * k + random.uniform(-0.3, 0.3)
            out = (math.cos(a) * r * 2.6, math.sin(a) * r * 2.6, -SUNK)
            tapered(bm, (math.cos(a) * r * 0.6, math.sin(a) * r * 0.6, 0.4), out, r * 0.45, r * 0.12, 5, 0)
        # Its heavy branches, leaning out from where the crown starts.
        for k in range(4):
            a = 2 * math.pi * k / 4 + random.uniform(-0.4, 0.4)
            z0 = crown + random.uniform(0, h * 0.15)
            reach = h * random.uniform(0.18, 0.26)
            tip = (lean[0] * z0 / h + math.cos(a) * reach, lean[1] * z0 / h + math.sin(a) * reach, z0 + reach * 0.6)
            tapered(bm, (lean[0] * z0 / h, lean[1] * z0 / h, z0), tip, r * 0.3, r * 0.08, 5, 0)
    # The crown: masses round the top and on the branches' ends.
    count = 3 if far else v["masses"]
    for k in range(count):
        a = 2 * math.pi * k / count + random.uniform(-0.3, 0.3)
        out = h * (0.12 if far else random.uniform(0.1, 0.22))
        z = crown + (h - crown) * (0.45 if far else random.uniform(0.25, 0.85))
        size = h * (0.2 if far else random.uniform(0.12, 0.17))
        mass(bm, (lean[0] * z / h + math.cos(a) * out, lean[1] * z / h + math.sin(a) * out, z), size, 1 if far else 2, 1)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    return obj


def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


objects = {}
for n, v in enumerate(VARIANTS, start=1):
    objects[f"tree_{n}"] = tree(f"tree_{n}", v, far=False)
    objects[f"tree_{n}_far"] = tree(f"tree_{n}_far", v, far=True)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=os.path.abspath(OUT),
    export_format="GLB",
    export_apply=True,
    export_yup=True,
    export_animations=False,
    export_cameras=False,
    export_lights=False,
)

data = {
    "variants": {
        f"tree_{n}": {
            "height": v["height"],
            # Its trunk's box in its own frame (the engine's: y up): from its foot, under the ground, to where its crown starts.
            "trunk": {
                "center": [0, round((v["height"] * v["crown"] - SUNK) / 2, 4), 0],
                "half": [round(v["radius"] * 0.85, 4), round((v["height"] * v["crown"] + SUNK) / 2, 4), round(v["radius"] * 0.85, 4)],
            },
            "crown": round(v["height"] * 0.35, 4),
            "triangles": triangles(objects[f"tree_{n}"]),
            "far": triangles(objects[f"tree_{n}_far"]),
        }
        for n, v in enumerate(VARIANTS, start=1)
    },
    "sunk": SUNK,
}
with open(os.path.join(os.path.dirname(OUT), "trees.json"), "w") as f:
    json.dump(data, f, indent=2, sort_keys=True)
    f.write("\n")
print(f"trees: {len(VARIANTS)} variants, near {[d['triangles'] for d in data['variants'].values()]}, far {[d['far'] for d in data['variants'].values()]} triangles -> {OUT}")
