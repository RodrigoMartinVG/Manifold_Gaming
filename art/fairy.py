"""
THE FAIRY (the forest's F9, decision 0037: "a second body the player drives, not the mannequin: her own size, small in
the knight's valley ... wings drawn in the view"): made by this script, run by Blender without a screen (`npm run
art:fairy`), never by hand. It writes `packages/forest/assets/fairy.glb` and beside it `fairy.json` (her height, her
wings' shoulders, her triangles).

- **Her frame** (the engine's): the origin on the ground between her feet, looking at -Z; 0.6 m tall.
- **Her body** is one node (`fairy`): a dress of pale leaves, her head and hair, her arms; **her four wings** are its
  children (`fairy_wing_l`, `fairy_wing_r` above, `fairy_wing_l2`, `fairy_wing_r2` below), each wing's origin at its
  shoulder, spread along x (the left ones along -x): the view turns them about their y to beat them.
- Her wings' material glows a little (`wing`): the view makes it glow with her light.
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

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "packages/forest/assets/fairy.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb(hex_color):
    c = [int(hex_color[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def material(name, hex_color, roughness=0.8, glow=None, strength=1.5):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*srgb(hex_color), 1)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*srgb(hex_color), 1)
    bsdf.inputs["Roughness"].default_value = roughness
    if glow:
        bsdf.inputs["Emission Color"].default_value = (*srgb(glow), 1)
        bsdf.inputs["Emission Strength"].default_value = strength
    return m


SKIN = material("skin", "e8c9a8")
DRESS = material("dress", "9fc77a")
HAIR = material("hair", "e0a64a")
WING = material("wing", "cfeff0", 0.3, glow="bff0e8", strength=0.8)
MATERIALS = [SKIN, DRESS, HAIR, WING]
INDEX = {m.name: k for k, m in enumerate(MATERIALS)}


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


def add_box(bm, center, half, mat):
    made = bmesh.ops.create_cube(bm, size=1.0)
    for v in made["verts"]:
        x, y, z = v.co.x * 2 * half[0], v.co.z * 2 * half[1], -v.co.y * 2 * half[2]
        v.co.x, v.co.y, v.co.z = to_blender((center[0] + x, center[1] + y, center[2] + z))
    for f in {f for v in made["verts"] for f in v.link_faces}:
        f.material_index = INDEX[mat.name]


def add_ball(bm, center, radius, mat, squash=1.0):
    made = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=radius)
    for v in made["verts"]:
        x, y, z = v.co.x, v.co.z * squash, -v.co.y
        v.co.x, v.co.y, v.co.z = to_blender((center[0] + x, center[1] + y, center[2] + z))
    for f in {f for v in made["verts"] for f in v.link_faces}:
        f.material_index = INDEX[mat.name]


def add_cone(bm, base_y, top_y, r0, r1, mat, sides=8):
    """A dress: a cone from `base_y` (radius r0) to `top_y` (radius r1), round the vertical axis."""
    rings = []
    for y, r in ((base_y, r0), (top_y, r1)):
        rings.append([bm.verts.new(to_blender((r * math.cos(2 * math.pi * k / sides), y, r * math.sin(2 * math.pi * k / sides)))) for k in range(sides)])
    for k in range(sides):
        bm.faces.new((rings[0][k], rings[0][(k + 1) % sides], rings[1][(k + 1) % sides], rings[1][k])).material_index = INDEX[mat.name]


def add_wing(bm, side, length, width, droop, mat):
    """A wing in its own frame, from its shoulder at the origin out along x (+x on the right, -x on the left): a leaf
    of four points, both faces."""
    pts = [
        (0, 0, 0),
        (side * length * 0.45, droop * 0.4 + width * 0.5, 0.02),
        (side * length, droop, 0.0),
        (side * length * 0.5, droop * 0.6 - width * 0.4, -0.02),
    ]
    vs = [bm.verts.new(to_blender(p)) for p in pts]
    bm.faces.new(vs).material_index = INDEX[mat.name]
    bm.faces.new(list(reversed([bm.verts.new(to_blender(p)) for p in pts]))).material_index = INDEX[mat.name]


body = new_object("fairy")
bm = bmesh.new()
# Her legs, the dress of leaves, her waist and chest, her arms, her head and hair.
for side in (-1, 1):
    add_box(bm, (0.025 * side, 0.08, 0), (0.012, 0.08, 0.012), SKIN)
add_cone(bm, 0.12, 0.3, 0.1, 0.045, DRESS)
add_box(bm, (0, 0.34, 0), (0.045, 0.05, 0.03), DRESS)
for side in (-1, 1):
    add_box(bm, (0.065 * side, 0.32, 0), (0.01, 0.06, 0.01), SKIN)
add_ball(bm, (0, 0.45, 0), 0.06, SKIN)
add_ball(bm, (0, 0.475, 0.015), 0.068, HAIR, squash=0.85)
add_box(bm, (0, 0.42, 0.05), (0.05, 0.05, 0.015), HAIR)
bm.normal_update()
bm.to_mesh(body.data)
bm.free()

SHOULDERS = {}
for key, side, y, length, width, droop in (
    ("l", -1, 0.37, 0.26, 0.14, 0.06),
    ("r", 1, 0.37, 0.26, 0.14, 0.06),
    ("l2", -1, 0.32, 0.18, 0.1, -0.06),
    ("r2", 1, 0.32, 0.18, 0.1, -0.06),
):
    at = (0.02 * side, y, 0.035)
    wing = new_object(f"fairy_wing_{key}", body, at)
    bm = bmesh.new()
    add_wing(bm, side, length, width, droop, WING)
    bm.normal_update()
    bm.to_mesh(wing.data)
    bm.free()
    SHOULDERS[key] = [round(c, 4) for c in at]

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
triangles = sum(len(p.vertices) - 2 for o in [body, *body.children] for p in o.data.polygons)
with open(os.path.join(os.path.dirname(OUT), "fairy.json"), "w") as f:
    json.dump({"height": 0.6, "shoulders": SHOULDERS, "triangles": triangles}, f, indent=2, sort_keys=True)
    f.write("\n")
print(f"FAIRY written: {OUT}")
