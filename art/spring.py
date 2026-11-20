"""
THE SPRING'S PIECES (the forest's F5, decision 0032: "creatures of four legs ... light as a system: a cone, reflection,
a signal for lit"): made by this script, run by Blender without a screen (`npm run art:spring`), never by hand. It
writes `packages/forest/assets/spring.glb` and beside it `spring.json` (each creature's hips, stride and size, each
piece's size, in its own frame):

- **the wolf,** **the fox** and (F6) **the young stag** the knight rides, each a node (`wolf`, `fox`, `stag`) whose
  children are its four legs and its tail (`wolf_leg_fl`, ..., `wolf_tail`), each leg's origin at its hip: the view
  swings them by the distance walked (its legs kinematic from its state, 0032). Their frame: the origin on the ground
  between their paws, looking at -Z.
- **a mirror** in a frame of stone, **a crystal** on its plinth (its material `crystal`, which the view makes glow when
  the beam is on it), **a stone** the Rot is on, and **the shard** of light: each centered on its origin, as the box
  of the level line that draws it is.
"""

import json
import math
import os
import sys

import bmesh
import bpy

BLENDER = (4, 5)
if tuple(bpy.app.version[:2]) != BLENDER:
    sys.exit(f"{os.path.basename(__file__)}: made with Blender {BLENDER[0]}.{BLENDER[1]}, and this is {bpy.app.version_string}")

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "packages/forest/assets/spring.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb(hex_color):
    c = [int(hex_color[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def material(name, hex_color, roughness=0.85, glow=None, strength=2.5, metallic=0.0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*srgb(hex_color), 1)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*srgb(hex_color), 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if glow:
        bsdf.inputs["Emission Color"].default_value = (*srgb(glow), 1)
        bsdf.inputs["Emission Strength"].default_value = strength
    return m


GREY = material("wolf_fur", "6a6670")
PALE = material("wolf_pale", "a49fa6")
FOX = material("fox_fur", "d8823a")
STAG = material("stag_fur", "8a6a48")
CREAM = material("stag_cream", "d9c7a4")
HOOF = material("hoof", "3a2a20")
ANTLER = material("antler", "cfc2a4", 0.7)
WHITE = material("fox_white", "eee6da")
BLACK = material("fox_black", "2a2420")
EYE = material("eye", "ffd27a", 0.4, glow="ffc861", strength=1.5)
STONE = material("stone", "8a8478")
MOSS = material("moss", "4f7a3a")
SILVER = material("mirror", "cfdde6", 0.15, glow="7f9aa8", strength=0.5)
CRYSTAL = material("crystal", "bfeef0", 0.2, glow="9fe8e8", strength=0.4)
SHARD = material("shard", "fff1c4", 0.3, glow="ffe9a8", strength=4.0)
MATERIALS = [GREY, PALE, FOX, STAG, CREAM, HOOF, ANTLER, WHITE, BLACK, EYE, STONE, MOSS, SILVER, CRYSTAL, SHARD]
INDEX = {m.name: k for k, m in enumerate(MATERIALS)}

# In Blender's frame: engine (x, y, z) is Blender (x, -z, y); its front, the engine's -Z, is Blender's +Y.


def to_blender(p):
    return (p[0], -p[2], p[1])


def new_object(name, parent=None, at=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for m in MATERIALS:
        obj.data.materials.append(m)
    obj.location = to_blender(at)
    if parent is not None:
        obj.parent = parent
    return obj


def add_box(bm, center, half, mat, turn_x=0.0, turn_y=0.0):
    """A box at an engine point, its half extents, turned about the engine's x (a neck, a tail), then about its y."""
    made = bmesh.ops.create_cube(bm, size=1.0)
    cx, sx = math.cos(math.radians(turn_x)), math.sin(math.radians(turn_x))
    cy, sy = math.cos(math.radians(turn_y)), math.sin(math.radians(turn_y))
    for v in made["verts"]:
        x, y, z = v.co.x * 2 * half[0], v.co.z * 2 * half[1], -v.co.y * 2 * half[2]
        y, z = y * cx - z * sx, y * sx + z * cx
        x, z = x * cy + z * sy, -x * sy + z * cy
        v.co.x, v.co.y, v.co.z = to_blender((center[0] + x, center[1] + y, center[2] + z))
    for f in {f for v in made["verts"] for f in v.link_faces}:
        f.material_index = INDEX[mat.name]


def add_lump(bm, center, radius, squash, mat, subdivisions=2):
    """A rough lump: an icosphere squashed in y, its vertices pushed in and out by a fixed pattern (no randomness)."""
    made = bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=radius)
    for k, v in enumerate(made["verts"]):
        bump = 1 + 0.08 * math.sin(2.3 * k) * math.cos(1.7 * k)
        x, y, z = v.co.x * bump, v.co.z * squash * bump, -v.co.y * bump
        v.co.x, v.co.y, v.co.z = to_blender((center[0] + x, center[1] + y, center[2] + z))
    for f in {f for v in made["verts"] for f in v.link_faces}:
        f.material_index = INDEX[mat.name]


def add_gem(bm, center, radius, low, high, mat, sides=6):
    """A crystal: a ring of `sides` at `center`, a point `low` below it and one `high` above."""
    ring = [
        bm.verts.new(to_blender((center[0] + radius * math.cos(2 * math.pi * k / sides), center[1], center[2] + radius * math.sin(2 * math.pi * k / sides))))
        for k in range(sides)
    ]
    bottom = bm.verts.new(to_blender((center[0], center[1] - low, center[2])))
    top = bm.verts.new(to_blender((center[0], center[1] + high, center[2])))
    for k in range(sides):
        a, b = ring[k], ring[(k + 1) % sides]
        bm.faces.new((a, top, b)).material_index = INDEX[mat.name]
        bm.faces.new((b, bottom, a)).material_index = INDEX[mat.name]


def finish(obj, bm):
    bm.normal_update()
    bm.to_mesh(obj.data)
    bm.free()


def creature(name, s, fur, belly, sock, tail_tip, antlers=False):
    """A creature of four legs, `s` its scale against the wolf's: its body and head one node, its legs and tail its children."""
    body = new_object(name)
    bm = bmesh.new()
    if antlers:
        # A young stag's first antlers: two short beams, each with one tine.
        for side in (-1, 1):
            add_box(bm, (0.07 * side * s, 1.06 * s, -0.6 * s), (0.015 * s, 0.07 * s, 0.015 * s), ANTLER, turn_x=-15)
            add_box(bm, (0.1 * side * s, 1.12 * s, -0.63 * s), (0.012 * s, 0.035 * s, 0.012 * s), ANTLER, turn_x=-40)
    add_box(bm, (0, 0.62 * s, 0.05 * s), (0.17 * s, 0.15 * s, 0.42 * s), fur)
    add_box(bm, (0, 0.6 * s, -0.32 * s), (0.19 * s, 0.19 * s, 0.17 * s), fur)
    add_box(bm, (0, 0.5 * s, -0.3 * s), (0.13 * s, 0.08 * s, 0.14 * s), belly)
    add_box(bm, (0, 0.78 * s, -0.47 * s), (0.11 * s, 0.14 * s, 0.11 * s), fur, turn_x=-30)
    add_box(bm, (0, 0.88 * s, -0.6 * s), (0.13 * s, 0.11 * s, 0.14 * s), fur)
    add_box(bm, (0, 0.83 * s, -0.8 * s), (0.065 * s, 0.055 * s, 0.1 * s), belly)
    for side in (-1, 1):
        add_box(bm, (0.08 * side * s, 1.02 * s, -0.56 * s), (0.04 * s, 0.07 * s, 0.025 * s), fur)
        add_box(bm, (0.07 * side * s, 0.92 * s, -0.735 * s), (0.02 * s, 0.018 * s, 0.01 * s), EYE)
    finish(body, bm)
    hips = {}
    for key, x, z in (("fl", -0.11, -0.3), ("fr", 0.11, -0.3), ("bl", -0.11, 0.36), ("br", 0.11, 0.36)):
        hip = (x * s, 0.5 * s, z * s)
        leg = new_object(f"{name}_leg_{key}", body, hip)
        bm = bmesh.new()
        add_box(bm, (0, -0.22 * s, 0), (0.05 * s, 0.24 * s, 0.06 * s), fur)
        add_box(bm, (0, -0.4 * s, 0), (0.045 * s, 0.06 * s, 0.05 * s), sock)
        add_box(bm, (0, -0.475 * s, -0.025 * s), (0.055 * s, 0.025 * s, 0.075 * s), sock)
        finish(leg, bm)
        hips[key] = [round(c, 4) for c in hip]
    tail = new_object(f"{name}_tail", body, (0, 0.68 * s, 0.46 * s))
    bm = bmesh.new()
    add_box(bm, (0, -0.1 * s, 0.2 * s), (0.06 * s, 0.06 * s, 0.22 * s), fur, turn_x=-25)
    add_box(bm, (0, -0.21 * s, 0.42 * s), (0.055 * s, 0.055 * s, 0.07 * s), tail_tip, turn_x=-25)
    finish(tail, bm)
    return body, {"hips": hips, "leg": round(0.5 * s, 4), "shoulder": round(0.79 * s, 4), "length": round(1.3 * s, 4)}


objects = {}
CREATURES = {}
objects["wolf"], CREATURES["wolf"] = creature("wolf", 1.0, GREY, PALE, GREY, PALE)
objects["fox"], CREATURES["fox"] = creature("fox", 0.72, FOX, WHITE, BLACK, WHITE)
objects["stag"], CREATURES["stag"] = creature("stag", 1.9, STAG, CREAM, HOOF, CREAM, antlers=True)

# The mirror: a face of polished metal in a frame of stone, 1.4 x 1.6 m, as thick as its box (0.1 m).
obj = new_object("mirror")
bm = bmesh.new()
add_box(bm, (0, 0, 0), (0.6, 0.7, 0.02), SILVER)
for y in (-0.73, 0.73):
    add_box(bm, (0, y, 0), (0.7, 0.07, 0.05), STONE)
for x in (-0.63, 0.63):
    add_box(bm, (x, 0, 0), (0.07, 0.8, 0.05), STONE)
finish(obj, bm)
objects["mirror"] = obj

# The crystal: on a plinth of stone, a crystal that glows when lit (its material, `crystal`); its box 0.8 x 1.2 x 0.8.
obj = new_object("crystal")
bm = bmesh.new()
add_box(bm, (0, -0.47, 0), (0.36, 0.13, 0.36), STONE)
add_gem(bm, (0, 0.05, 0), 0.2, 0.38, 0.55, CRYSTAL)
add_gem(bm, (0.14, -0.15, 0.08), 0.08, 0.1, 0.25, CRYSTAL, sides=5)
finish(obj, bm)
objects["crystal"] = obj

# A stone: a boulder of 1.6 m with moss on its top (the Rot on it is the view's: a shadow that thins as it is cleaned).
obj = new_object("stone")
bm = bmesh.new()
add_lump(bm, (0, -0.05, 0), 0.85, 0.85, STONE)
add_lump(bm, (0.1, 0.55, -0.05), 0.5, 0.35, MOSS, subdivisions=1)
finish(obj, bm)
objects["stone"] = obj

# The shard: a sliver of the spring's light, 0.7 m tall, centered on its origin.
obj = new_object("shard")
bm = bmesh.new()
add_gem(bm, (0, 0, 0), 0.12, 0.3, 0.4, SHARD, sides=5)
finish(obj, bm)
objects["shard"] = obj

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


def triangles(obj):
    return sum(len(p.vertices) - 2 for o in [obj, *obj.children] for p in o.data.polygons)


data = {
    "creatures": {name: {**CREATURES[name], "triangles": triangles(objects[name])} for name in CREATURES},
    "pieces": {
        "mirror": {"half": [0.7, 0.8, 0.05], "triangles": triangles(objects["mirror"])},
        "crystal": {"half": [0.4, 0.6, 0.4], "triangles": triangles(objects["crystal"])},
        "stone": {"half": [0.8, 0.8, 0.8], "triangles": triangles(objects["stone"])},
        "shard": {"half": [0.12, 0.35, 0.12], "triangles": triangles(objects["shard"])},
    },
}
with open(os.path.join(os.path.dirname(OUT), "spring.json"), "w") as f:
    json.dump(data, f, indent=2, sort_keys=True)
    f.write("\n")
print(f"SPRING written: {OUT}")
