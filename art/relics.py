"""
THE RELICS OF POWER (the forge's S6, decision 0038: "power-ups"): the guild's seven relics, each a power for a while,
made by this script, run by Blender without a screen (`npm run art:relics`), never by hand. It writes
`games/forge/assets/relics.glb` and beside it `relics.json` (each one's triangles). Each a node centred on its origin,
some 0.35 m across, turning in the air where it lies (the forge's rules give it its spin):

- **ardor**: a flame of red fire in a cage of brass, two rings and four bars;
- **aegis** (égida): a round shield of gold, its boss and a ring of runes that glow;
- **fist** (puño): a gauntlet of iron, its cuff, its plated fingers, its knuckles studded with red fire;
- **veil** (velo): a lantern of brass whose glass glows a cold blue, a cloth hung over it;
- **suit** (traje): a diver's helmet of copper, its round window lit green, its bolts and its collar;
- **soul** (alma): a white-blue orb in two crossing rings of brass;
- **pack** (mochila): a pack of leather, its flap and buckle, its straps, two pouches, rounds along its top.

Every piece built from boxes, lumps, tubes and rings in a bmesh, by numbers (no randomness, no modifier): the same file on
every run. In the engine's frame (y up, its front −Z), turned into Blender's for the export.
"""

import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

BLENDER = (4, 5)
if tuple(bpy.app.version[:2]) != BLENDER:
    sys.exit(f"{os.path.basename(__file__)}: made with Blender {BLENDER[0]}.{BLENDER[1]}, and this is {bpy.app.version_string}")

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "games/forge/assets/relics.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb(hex_color):
    c = [int(hex_color[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def material(name, hex_color, roughness=0.6, metallic=0.0, glow=None, strength=2.5):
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


BRASS = material("brass", "b08a3e", 0.3, 0.9)
GOLD = material("gold", "d8b04a", 0.25, 1.0)
IRON = material("iron", "3a3d42", 0.5, 0.8)
COPPER = material("copper", "a8643a", 0.35, 0.9)
LEATHER = material("leather", "5a3a22", 0.8)
CLOTH = material("cloth", "4a5260", 0.9)
FIRE = material("fire", "ff5a2a", 0.4, glow="ff3a10", strength=4.0)
RUNE = material("rune", "ffe08a", 0.4, glow="ffc040", strength=3.0)
COLD = material("cold", "9fc8ff", 0.3, glow="7fb0ff", strength=2.5)
SEA = material("sea", "8affc0", 0.3, glow="4affa0", strength=2.5)
SOUL = material("soul", "e8f4ff", 0.3, glow="c8e4ff", strength=4.0)
MATERIALS = [BRASS, GOLD, IRON, COPPER, LEATHER, CLOTH, FIRE, RUNE, COLD, SEA, SOUL]
INDEX = {m.name: k for k, m in enumerate(MATERIALS)}

# In Blender's frame: engine (x, y, z) is Blender (x, −z, y).
TO_BLENDER = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def turned(turn):
    """A turn (degrees about the engine's x, then y, then z) as a matrix in the engine's frame."""
    return Matrix.Rotation(math.radians(turn[2]), 4, "Z") @ Matrix.Rotation(math.radians(turn[1]), 4, "Y") @ Matrix.Rotation(math.radians(turn[0]), 4, "X")


def place(verts, matrix, mat):
    full = TO_BLENDER @ matrix
    for v in verts:
        v.co = full @ v.co
    for f in {f for v in verts for f in v.link_faces}:
        f.material_index = INDEX[mat.name]


def add_box(bm, center, half, mat, turn=(0, 0, 0)):
    made = bmesh.ops.create_cube(bm, size=2.0)
    place(made["verts"], Matrix.Translation(center) @ turned(turn) @ Matrix.Diagonal((*half, 1)), mat)


def add_tube(bm, a, b, radius, mat, radius_b=None, sides=10):
    """A tube (a cone if `radius_b`) from engine point `a` to `b`."""
    a, b = Vector(a), Vector(b)
    d = b - a
    made = bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=radius, radius2=radius if radius_b is None else radius_b, depth=d.length)
    q = d.normalized().to_track_quat("Z", "Y")
    place(made["verts"], Matrix.Translation((a + b) / 2) @ q.to_matrix().to_4x4(), mat)


def add_lump(bm, center, half, mat, subdivisions=2, rough=0.0, phase=0.0):
    made = bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0)
    for k, v in enumerate(made["verts"]):
        v.co *= 1 + rough * math.sin(2.3 * k + phase) * math.cos(1.7 * k)
    place(made["verts"], Matrix.Translation(center) @ Matrix.Diagonal((*half, 1)), mat)


def add_ring(bm, center, radius, thickness, mat, turn=(0, 0, 0), segments=18):
    """A ring of `segments` short tubes round `center`, in the plane its turn puts it in (unturned: the x–y plane)."""
    full = Matrix.Translation(center) @ turned(turn)
    for k in range(segments):
        a0 = 2 * math.pi * k / segments
        a1 = 2 * math.pi * (k + 1) / segments
        p0 = full @ Vector((radius * math.cos(a0), radius * math.sin(a0), 0))
        p1 = full @ Vector((radius * math.cos(a1), radius * math.sin(a1), 0))
        add_tube(bm, tuple(p0), tuple(p1), thickness, mat, sides=6)


def node(name, build):
    """A relic's node: its mesh built by `build(bm)`, its triangles in an order of their own places."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for m in MATERIALS:
        mesh.materials.append(m)
    bm = bmesh.new()
    build(bm)
    bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method="FIXED", ngon_method="EAR_CLIP")
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    return obj


def ardor(bm):
    add_lump(bm, (0, -0.02, 0), (0.06, 0.12, 0.06), FIRE, subdivisions=2, rough=0.12)
    add_lump(bm, (0, 0.06, 0), (0.035, 0.07, 0.035), FIRE, subdivisions=1, rough=0.1, phase=1.0)
    for y in (-0.15, 0.15):
        add_ring(bm, (0, y, 0), 0.1, 0.008, BRASS, turn=(90, 0, 0))
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        add_tube(bm, (0.1 * math.cos(a), -0.15, 0.1 * math.sin(a)), (0.1 * math.cos(a), 0.15, 0.1 * math.sin(a)), 0.008, BRASS, sides=6)
    add_tube(bm, (0, 0.15, 0), (0, 0.2, 0), 0.012, BRASS, sides=8)
    add_ring(bm, (0, 0.22, 0), 0.025, 0.006, BRASS)


def aegis(bm):
    # Its face toward −Z: a disc of gold, a rim, a boss, a ring of runes.
    add_tube(bm, (0, 0, 0.02), (0, 0, -0.02), 0.17, GOLD, sides=24)
    add_ring(bm, (0, 0, -0.022), 0.165, 0.012, BRASS, segments=24)
    add_lump(bm, (0, 0, -0.03), (0.05, 0.05, 0.03), BRASS, subdivisions=2)
    for k in range(8):
        a = k * math.pi / 4
        add_box(bm, (0.11 * math.cos(a), 0.11 * math.sin(a), -0.024), (0.012, 0.02, 0.004), RUNE, turn=(0, 0, math.degrees(a)))
    add_box(bm, (0, -0.04, 0.03), (0.08, 0.015, 0.01), IRON)


def fist(bm):
    # A gauntlet, its fingers closed, its knuckles forward (−Z).
    add_tube(bm, (0, -0.14, 0.03), (0, -0.02, 0.02), 0.065, IRON, radius_b=0.06, sides=12)
    add_ring(bm, (0, -0.13, 0.03), 0.067, 0.01, BRASS, turn=(90, 0, 0))
    add_box(bm, (0, 0.05, 0), (0.07, 0.07, 0.05), IRON)
    for k in range(4):
        x = -0.05 + k * 0.033
        add_box(bm, (x, 0.1, -0.035), (0.015, 0.035, 0.03), IRON)
        add_lump(bm, (x, 0.12, -0.07), (0.012, 0.012, 0.012), FIRE, subdivisions=1)
    add_box(bm, (0.075, 0.04, -0.02), (0.02, 0.04, 0.025), IRON, turn=(0, 0, -20))


def veil(bm):
    # A lantern: its base and cap of brass, its four posts, its glass glowing cold; a cloth hung over one side of it.
    add_tube(bm, (0, -0.15, 0), (0, -0.12, 0), 0.08, BRASS, sides=12)
    add_tube(bm, (0, 0.1, 0), (0, 0.14, 0), 0.08, BRASS, radius_b=0.03, sides=12)
    add_tube(bm, (0, -0.12, 0), (0, 0.1, 0), 0.06, COLD, sides=12)
    for k in range(4):
        a = k * math.pi / 2
        add_tube(bm, (0.075 * math.cos(a), -0.12, 0.075 * math.sin(a)), (0.075 * math.cos(a), 0.1, 0.075 * math.sin(a)), 0.007, BRASS, sides=6)
    add_ring(bm, (0, 0.17, 0), 0.03, 0.006, BRASS)
    add_box(bm, (0.04, 0.08, -0.03), (0.06, 0.08, 0.008), CLOTH, turn=(20, 0, 15))


def suit(bm):
    # A diver's helmet: its dome, its window ahead (−Z) lit green, its bolts, its collar.
    add_lump(bm, (0, 0.02, 0), (0.13, 0.13, 0.13), COPPER, subdivisions=3)
    add_tube(bm, (0, 0.02, -0.12), (0, 0.02, -0.14), 0.06, BRASS, sides=16)
    add_tube(bm, (0, 0.02, -0.135), (0, 0.02, -0.142), 0.048, SEA, sides=16)
    for k in range(6):
        a = k * math.pi / 3
        add_lump(bm, (0.062 * math.cos(a), 0.02 + 0.062 * math.sin(a), -0.142), (0.008, 0.008, 0.008), BRASS, subdivisions=1)
    add_tube(bm, (0, -0.15, 0), (0, -0.1, 0), 0.12, BRASS, radius_b=0.1, sides=16)
    for x in (-0.13, 0.13):
        add_tube(bm, (x, 0.02, 0), (x * 1.12, 0.02, 0), 0.03, BRASS, sides=10)


def soul(bm):
    add_lump(bm, (0, 0, 0), (0.075, 0.075, 0.075), SOUL, subdivisions=3)
    add_ring(bm, (0, 0, 0), 0.13, 0.008, BRASS, turn=(90, 0, 25), segments=24)
    add_ring(bm, (0, 0, 0), 0.13, 0.008, BRASS, turn=(90, 0, -25), segments=24)
    add_ring(bm, (0, 0, 0), 0.105, 0.005, RUNE, turn=(0, 90, 0), segments=24)


def pack(bm):
    # A pack: its body of leather, its flap and buckle, two pouches at its sides, its straps behind (+Z), rounds on top.
    add_box(bm, (0, 0, 0), (0.12, 0.15, 0.07), LEATHER)
    add_box(bm, (0, 0.09, -0.075), (0.12, 0.07, 0.01), LEATHER, turn=(-8, 0, 0))
    add_box(bm, (0, 0.03, -0.088), (0.02, 0.02, 0.006), BRASS)
    for x in (-0.14, 0.14):
        add_box(bm, (x, -0.05, 0), (0.025, 0.06, 0.05), LEATHER)
        add_box(bm, (x, 0.0, -0.035), (0.026, 0.012, 0.012), BRASS)
    for x in (-0.06, 0.06):
        add_box(bm, (x, 0, 0.078), (0.02, 0.15, 0.008), LEATHER)
    for k in range(5):
        add_tube(bm, (-0.08 + k * 0.04, 0.15, 0), (-0.08 + k * 0.04, 0.2, 0), 0.012, BRASS, radius_b=0.006, sides=8)


RELICS = {"ardor": ardor, "aegis": aegis, "fist": fist, "veil": veil, "suit": suit, "soul": soul, "pack": pack}
objects = {name: node(name, build) for name, build in RELICS.items()}

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=os.path.abspath(OUT),
    export_format="GLB",
    export_apply=True,
    export_yup=True,
    export_texcoords=False,
    export_animations=False,
    export_cameras=False,
    export_lights=False,
)
with open(os.path.join(os.path.dirname(OUT), "relics.json"), "w") as f:
    json.dump({name: {"triangles": len(o.data.polygons)} for name, o in objects.items()}, f, indent=2, sort_keys=True)
    f.write("\n")
print(f"RELICS written: {OUT}")
