"""
THE CANOPY'S PIECES (the forest's F4d, decision 0032: "branches as paths, their collision from the same script as
their mesh"): what the canopy's levels are built with, made by this script, run by Blender without a screen (`npm run
art:canopy`), never by hand. It writes `packages/forest/assets/canopy.glb`, every piece a node, and beside it
`canopy.json`: each piece's boxes (what it collides with, in its own frame, a box turned about the vertical if it
says), its size and its triangles, as the kit's (decision 0026): what is drawn and what collides come from the same
numbers here.

- `crown`: the old tree's crown, a walkway of planks round its trunk 24 m up (its frame's origin at the walkway's
  top, the trunk going 44 m down into the ground under it), its leaves above, and the branch a liana hangs from.
- `pillar`: a trunk of bark to climb, its top at its frame's origin (a crown's walkway beside it, at that height,
  is climbed onto from it), 30 m down.
- The pieces are all of bark (a game gives them its climbable material): only their sides are climbed.

Built in Blender's frame (Z up, −Y forward): an engine point (x, y, z) is Blender's (x, −z, y). The same bytes on every
run (`npm run art:check`).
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

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "packages/forest/assets/canopy.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb(hex_color):
    c = [int(hex_color[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def material(name, hex_color, roughness=0.85):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*srgb(hex_color), 1)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*srgb(hex_color), 1)
    bsdf.inputs["Roughness"].default_value = roughness
    return m


BARK = material("bark", "5a4636", 0.95)
PLANK = material("plank", "8a6a48", 0.8)
LEAVES = material("leaves", "4f7a3a", 0.85)

# The walkway: an octagon of 9 m across (two squares, one turned 45°), 0.6 m thick, its top at y = 0.
WALK = 4.5
TRUNK = 1.3
PIECES = {
    "crown": [
        {"center": [0, -0.3, 0], "half": [WALK, 0.3, WALK]},
        {"center": [0, -0.3, 0], "half": [WALK, 0.3, WALK], "turn": 45},
        {"center": [0, -22.6, 0], "half": [TRUNK, 22, TRUNK]},
    ],
    "pillar": [{"center": [0, -15, 0], "half": [1.2, 15, 1.2]}],
}


def piece(name):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for m in (BARK, PLANK, LEAVES):
        obj.data.materials.append(m)
    return obj, mesh


def add_box(bm, center, half, mat, turn=0.0):
    made = bmesh.ops.create_cube(bm, size=1.0)
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    for v in made["verts"]:
        x, y, z = v.co.x * 2 * half[0], v.co.z * 2 * half[1], -v.co.y * 2 * half[2]
        x, z = x * c + z * s, -x * s + z * c
        ex, ey, ez = center[0] + x, center[1] + y, center[2] + z
        v.co.x, v.co.y, v.co.z = ex, -ez, ey
    for f in {f for v in made["verts"] for f in v.link_faces}:
        f.material_index = mat


def add_cylinder(bm, x, z, y0, y1, r0, r1, mat, sides=12):
    rings = []
    for y, r in ((y0, r0), (y1, r1)):
        ring = [bm.verts.new((x + r * math.cos(2 * math.pi * k / sides), -(z + r * math.sin(2 * math.pi * k / sides)), y)) for k in range(sides)]
        rings.append(ring)
    for k in range(sides):
        f = bm.faces.new((rings[0][k], rings[0][(k + 1) % sides], rings[1][(k + 1) % sides], rings[1][k]))
        f.material_index = mat


def add_mass(bm, center, radius):
    made = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=radius)
    for v in made["verts"]:
        x, y, z = v.co.x, v.co.y, v.co.z * 0.7
        v.co.x, v.co.y, v.co.z = center[0] + x, -center[2] + y, center[1] + z
    for f in {f for v in made["verts"] for f in v.link_faces}:
        f.material_index = 2


objects = {}
# The crown: its walkway's planks, its trunk (wider at its foot), its branch out to +X where a liana hangs, its leaves.
obj, mesh = piece("crown")
bm = bmesh.new()
for b in PIECES["crown"][:2]:
    add_box(bm, b["center"], b["half"], 1, b.get("turn", 0.0))
add_cylinder(bm, 0, 0, -44.6, 14, TRUNK * 1.6, TRUNK * 0.6, 0)
add_box(bm, (5, 9.6, 0), (4.8, 0.35, 0.35), 0)
for k in range(6):
    a = 2 * math.pi * k / 6
    add_mass(bm, (5.5 * math.cos(a), 13 + (k % 2) * 2, 5.5 * math.sin(a)), 4.2)
add_mass(bm, (0, 17, 0), 5)
bm.normal_update()
bm.to_mesh(mesh)
bm.free()
objects["crown"] = obj
# The pillar: a trunk of bark, its top a little rounded with moss.
obj, mesh = piece("pillar")
bm = bmesh.new()
add_cylinder(bm, 0, 0, -30, 0, 1.35, 1.2, 0, sides=10)
add_mass(bm, (0, 0.3, 0), 1.4)
bm.normal_update()
bm.to_mesh(mesh)
bm.free()
objects["pillar"] = obj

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


def size(boxes):
    lo = [min(b["center"][k] - b["half"][k] * (1.42 if b.get("turn") and k != 1 else 1) for b in boxes) for k in range(3)]
    hi = [max(b["center"][k] + b["half"][k] * (1.42 if b.get("turn") and k != 1 else 1) for b in boxes) for k in range(3)]
    return [round(hi[k] - lo[k], 4) for k in range(3)]


data = {
    "pieces": {
        name: {"boxes": PIECES[name], "size": size(PIECES[name]), "triangles": sum(len(p.vertices) - 2 for p in objects[name].data.polygons)}
        for name in PIECES
    },
    # Where a crown's liana hangs from, in its frame: its branch's end.
    "branch": [9.5, 9.6, 0],
}
with open(os.path.join(os.path.dirname(OUT), "canopy.json"), "w") as f:
    json.dump(data, f, indent=2, sort_keys=True)
    f.write("\n")
print(f"CANOPY written: {OUT}")
