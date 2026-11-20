"""
THE GUARDIAN STAG (the forest's F3d, decision 0032: "two giant stags of moss and light ... guardian stags of about
4.5 m at the withers whose bellies one walks under"): made by this script, run by Blender without a screen (`npm run
art:stag`), never by hand. It writes `packages/forest/assets/stag.glb`, the stag standing still (its gait is the
creatures', F5), and beside it `stag.json`: its legs' boxes, what collides (its body is over a walking character's
head: one walks under it), in its own frame.

- Its frame (the engine's): its origin on the ground between its hooves, looking at −Z.
- Moss on its back, its antlers of pale wood, and spots of light along its flanks and antlers (emissive: they glow).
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

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "packages/forest/assets/stag.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb(hex_color):
    c = [int(hex_color[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def material(name, hex_color, roughness=0.85, glow=None):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*srgb(hex_color), 1)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*srgb(hex_color), 1)
    bsdf.inputs["Roughness"].default_value = roughness
    if glow:
        bsdf.inputs["Emission Color"].default_value = (*srgb(glow), 1)
        bsdf.inputs["Emission Strength"].default_value = 2.5
    return m


FUR = material("fur", "6b5a45")
MOSS = material("moss", "4f7a3a")
ANTLER = material("antler", "cfc2a4", 0.7)
GLOW = material("glow", "9fe8d8", 0.5, glow="8fe0d0")

mesh = bpy.data.meshes.new("stag")
obj = bpy.data.objects.new("stag", mesh)
bpy.context.collection.objects.link(obj)
for mat in (FUR, MOSS, ANTLER, GLOW):
    obj.data.materials.append(mat)
bm = bmesh.new()

# In Blender's frame: engine (x, y, z) is Blender (x, −z, y); its front, the engine's −Z, is Blender's +Y.


def box(center, half, mat_index, turn_x=0.0):
    """A box at an engine point, its half extents, turned about the engine's x (a neck)."""
    made = bmesh.ops.create_cube(bm, size=1.0)
    c, s = math.cos(turn_x), math.sin(turn_x)
    for v in made["verts"]:
        x, y, z = v.co.x * 2 * half[0], v.co.z * 2 * half[1], -v.co.y * 2 * half[2]
        y, z = y * c - z * s, y * s + z * c
        ex, ey, ez = center[0] + x, center[1] + y, center[2] + z
        v.co.x, v.co.y, v.co.z = ex, -ez, ey
    for f in {f for v in made["verts"] for f in v.link_faces}:
        f.material_index = mat_index


def tube(a, b, r0, r1, mat_index, sides=6):
    """A tapered tube between two engine points (antlers)."""
    import mathutils

    pa = mathutils.Vector((a[0], -a[2], a[1]))
    pb = mathutils.Vector((b[0], -b[2], b[1]))
    axis = pb - pa
    q = axis.to_track_quat("Z", "Y")
    rings = []
    for p, r in ((pa, r0), (pb, r1)):
        ring = []
        for k in range(sides):
            t = 2 * math.pi * k / sides
            ring.append(bm.verts.new(p + q @ mathutils.Vector((r * math.cos(t), r * math.sin(t), 0))))
        rings.append(ring)
    for k in range(sides):
        f = bm.faces.new((rings[0][k], rings[0][(k + 1) % sides], rings[1][(k + 1) % sides], rings[1][k]))
        f.material_index = mat_index


# Its legs: four, from the ground up to its body (3 m: under its belly, a character walks).
LEGS = []
for x in (-0.55, 0.55):
    for z in (-1.6, 1.6):
        LEGS.append({"center": [x, 1.6, z], "half": [0.2, 1.6, 0.2]})
        box((x, 1.6, z), (0.18, 1.6, 0.18), 0)
        box((x, 0.12, z), (0.22, 0.12, 0.24), 0)
# Its body, its moss on its back, its chest.
box((0, 3.75, 0), (0.85, 0.75, 2.2), 0)
box((0, 4.55, 0.1), (0.75, 0.12, 1.9), 1)
box((0, 3.6, -2.0), (0.7, 0.8, 0.5), 0)
# Its neck, leaning forward and up, and its head.
box((0, 4.9, -2.55), (0.4, 1.0, 0.45), 0, turn_x=math.radians(-35))
box((0, 5.75, -3.25), (0.32, 0.32, 0.65), 0)
box((0, 5.95, -2.8), (0.33, 0.12, 0.3), 1)
# Its antlers: two, each a beam with three tines.
for side in (-1, 1):
    base = (0.22 * side, 6.0, -2.95)
    tip = (1.1 * side, 7.6, -2.6)
    tube(base, tip, 0.09, 0.05, 2)
    for k, (t, out, up) in enumerate(((0.35, 0.4, 0.7), (0.6, 0.5, 0.8), (0.85, 0.3, 0.9))):
        p = tuple(base[i] + (tip[i] - base[i]) * t for i in range(3))
        tube(p, (p[0] + out * side, p[1] + up, p[2] - 0.25 + 0.15 * k), 0.05, 0.02, 2)
    # Light along its antler, and along its flank.
    box((0.8 * side, 7.25, -2.7), (0.08, 0.08, 0.08), 3)
    for k in range(4):
        box((0.86 * side, 3.6 + 0.25 * (k % 2), -1.4 + 0.9 * k), (0.03, 0.12, 0.12), 3)

bm.normal_update()
bm.to_mesh(mesh)
bm.free()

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
with open(os.path.join(os.path.dirname(OUT), "stag.json"), "w") as f:
    json.dump({"legs": LEGS, "withers": 4.5, "triangles": sum(len(p.vertices) - 2 for p in mesh.polygons)}, f, indent=2, sort_keys=True)
    f.write("\n")
print(f"STAG written: {OUT}")
