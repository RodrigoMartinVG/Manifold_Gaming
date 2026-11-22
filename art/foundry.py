"""
THE FOUNDRY'S PIECES (the forge's S4b, decision 0038: "algunos monstruos ... tiene que haber cosas que se destruyan"):
made by this script, run by Blender without a screen (`npm run art:foundry`), never by hand. It writes
`games/forge/assets/foundry.glb` and beside it `foundry.json` (the crawler's hips, its leg's reach, each piece's size and
triangles, in its own frame):

- **the crawler,** a thing of the slag: a node (`crawler`) of cooled plates cracked with the fire still in them, a low
  head with its three eyes and its two mandibles, a swollen back that glows at its vents; its six legs its children
  (`crawler_leg_l1`, ..., `crawler_leg_r3`), each leg's origin at its hip: the forge's view swings them by the distance
  walked, three at a time (the front and back of one side with the middle of the other). Its frame: the origin on the
  ground between its legs, looking at −Z.
- **the barrel** of the forge's fuel: rusted red, two ribs, its rims, its bung and its vent, a band of warning round its
  middle; **the crate:** planks with their gaps, a brace across each side, iron at its corners. Each centered on its
  origin, as its body's box is (`BARREL.half`, `CRATE.half` in `breakables.ts`).

- (S5) **the turret**, **the drone**, **a press's head**; (S6) **the spitter** (its neck, its jaw and its sac moving
  parts) and **the nest** (its mouth that opens).

Every piece built from boxes, lumps and tubes in a bmesh, by numbers (no randomness, no modifier): the same file on every
run.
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

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "games/forge/assets/foundry.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb(hex_color):
    c = [int(hex_color[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def material(name, hex_color, roughness=0.8, metallic=0.0, glow=None, strength=2.5):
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


SLAG = material("slag", "3e3430", 0.85)
CRUST = material("crust", "5e4a3c", 0.8)
EMBER = material("ember", "ff7a2a", 0.5, glow="e8500e", strength=2.2)
CLAW = material("claw", "15110f", 0.6)
PAINT = material("barrel_paint", "8a2a1c", 0.65, 0.2)
RUST = material("rust", "5a3424", 0.9, 0.3)
IRON = material("iron", "3a3d42", 0.5, 0.8)
WARN = material("warning", "d8a020", 0.6)
WARN_DARK = material("warning_dark", "1e1c1a", 0.7)
PLANK = material("plank", "8a6a44", 0.85)
PLANK_DARK = material("plank_dark", "6a4e32", 0.9)
# (S5) The machines': brass, soot, the turret's red sensor and the drone's blue charge.
BRASS = material("brass", "a8823a", 0.35, 0.9)
SOOT = material("soot", "1c1a19", 0.9)
SENSOR = material("sensor", "ff5a3a", 0.4, glow="ff3a1a", strength=2.5)
CHARGE = material("charge", "7fd8ff", 0.4, glow="4fc8ff", strength=2.5)
MATERIALS = [SLAG, CRUST, EMBER, CLAW, PAINT, RUST, IRON, WARN, WARN_DARK, PLANK, PLANK_DARK, BRASS, SOOT, SENSOR, CHARGE]
INDEX = {m.name: k for k, m in enumerate(MATERIALS)}

# In Blender's frame: engine (x, y, z) is Blender (x, −z, y); its front, the engine's −Z, is Blender's +Y.
TO_BLENDER = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def new_object(name, parent=None, at=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for m in MATERIALS:
        obj.data.materials.append(m)
    obj.location = TO_BLENDER @ Vector(at)
    if parent is not None:
        obj.parent = parent
    return obj


def turned(turn):
    """A turn (degrees about the engine's x, then y, then z) as a matrix in the engine's frame."""
    return Matrix.Rotation(math.radians(turn[2]), 4, "Z") @ Matrix.Rotation(math.radians(turn[1]), 4, "Y") @ Matrix.Rotation(math.radians(turn[0]), 4, "X")


def place(bm, verts, matrix, mat):
    """Moves new verts by `matrix` (in the engine's frame) into Blender's, and gives their faces `mat`."""
    full = TO_BLENDER @ matrix
    for v in verts:
        v.co = full @ v.co
    for f in {f for v in verts for f in v.link_faces}:
        f.material_index = INDEX[mat.name]


def add_box(bm, center, half, mat, turn=(0, 0, 0), bevel=0.0):
    """A box at an engine point, its half extents, turned (degrees about x, y, z); its edges cut by `bevel`."""
    if bevel <= 0:
        made = bmesh.ops.create_cube(bm, size=2.0)
        place(bm, made["verts"], Matrix.Translation(center) @ turned(turn) @ Matrix.Diagonal((*half, 1)), mat)
        return
    # Bevelled at its size (a bevel of a unit cube scaled would cut its edges unevenly), in a bmesh of its own, then
    # copied in, its corners and faces in the order they were made.
    own = bmesh.new()
    bmesh.ops.create_cube(own, size=2.0)
    bmesh.ops.scale(own, vec=half, verts=own.verts[:])
    bmesh.ops.bevel(own, geom=own.verts[:] + own.edges[:], offset=min(bevel, min(half) / 3), segments=1, affect="EDGES", profile=0.5)
    full = TO_BLENDER @ Matrix.Translation(center) @ turned(turn)
    own.verts.index_update()
    new = [bm.verts.new(full @ v.co) for v in own.verts]
    for f in own.faces:
        bm.faces.new([new[v.index] for v in f.verts]).material_index = INDEX[mat.name]
    own.free()


def add_tube(bm, a, b, radius, mat, radius_b=None, sides=8):
    """A tube (a cone if `radius_b`) from engine point `a` to `b`."""
    a, b = Vector(a), Vector(b)
    d = b - a
    made = bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=radius, radius2=radius if radius_b is None else radius_b, depth=d.length)
    # Its axis is z, from −depth/2 to +depth/2: turned onto a → b.
    q = d.normalized().to_track_quat("Z", "Y")
    place(bm, made["verts"], Matrix.Translation((a + b) / 2) @ q.to_matrix().to_4x4(), mat)


def add_cylinder(bm, center, radius, height, mat, sides=20, turn=(0, 0, 0)):
    """An upright cylinder (along the engine's y) at `center`."""
    made = bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=radius, radius2=radius, depth=height)
    place(bm, made["verts"], Matrix.Translation(center) @ turned(turn) @ Matrix.Rotation(math.radians(-90), 4, "X"), mat)


def add_lump(bm, center, half, mat, subdivisions=2, rough=0.08, phase=0.0):
    """A rough lump: an icosphere stretched to `half`, its vertices pushed in and out by a fixed pattern."""
    made = bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0)
    for k, v in enumerate(made["verts"]):
        v.co *= 1 + rough * math.sin(2.3 * k + phase) * math.cos(1.7 * k)
    place(bm, made["verts"], Matrix.Translation(center) @ Matrix.Diagonal((*half, 1)), mat)


def finish(obj, bm):
    """Its triangles in an order of their own places (the same file on every run), its normals."""
    bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method="FIXED", ngon_method="EAR_CLIP")
    bm.normal_update()
    bm.to_mesh(obj.data)
    bm.free()


def triangles(obj):
    """Its triangles, and all its parts' (its children's, theirs…)."""
    return sum(len(p.vertices) - 2 for o in [obj, *obj.children_recursive] if o.type == "MESH" for p in o.data.polygons)


# ---------------------------------------------------------------- the crawler

HIP_Y = 0.36
LEGS = {
    # key: (side, along z): its hip at (side · 0.2, HIP_Y, z)
    "l1": (-1, -0.2),
    "l2": (-1, 0.02),
    "l3": (-1, 0.24),
    "r1": (1, -0.2),
    "r2": (1, 0.02),
    "r3": (1, 0.24),
}
REACH = 0.62  # how far out from its hip a foot stands


def crawler():
    """
    The crawler: one mesh skinned to seven bones (its body's, and each leg's at its hip, upright), each part's corners
    all its bone's: one draw a material (four), its legs turned by the view as its bones.
    """
    bm = bmesh.new()
    deform = bm.verts.layers.deform.verify()
    groups = ["crawler_body"]

    def own(start, group):
        """The corners made since `start`, all `group`'s."""
        bm.verts.ensure_lookup_table()
        for v in bm.verts[start:]:
            v[deform][group] = 1.0

    # Its body: a low slab of slag, and over it the plates of its back, each overlapping the next, cracked between.
    add_lump(bm, (0, 0.4, 0.02), (0.26, 0.15, 0.36), SLAG, phase=0.3)
    for k in range(5):
        z = -0.24 + k * 0.13
        w = 0.27 - abs(k - 1.6) * 0.025
        # Each plate a shell of crust, arched over the back (a lump, flattened), the fire glowing in the crack behind it.
        add_lump(bm, (0, 0.5 + 0.012 * math.sin(k), z), (w, 0.07, 0.1), CRUST, subdivisions=2, rough=0.06, phase=0.7 * k)
        if k < 4:
            add_lump(bm, (0, 0.52, z + 0.07), (w * 0.82, 0.045, 0.02), EMBER, subdivisions=1, rough=0.0)
    # Its back swells behind: the vents of its fire.
    add_lump(bm, (0, 0.46, 0.43), (0.24, 0.2, 0.26), SLAG, phase=1.1)
    for k, (x, z) in enumerate(((-0.1, 0.36), (0.1, 0.36), (0.0, 0.5), (-0.12, 0.52), (0.12, 0.52))):
        add_lump(bm, (x, 0.63 - 0.05 * (z > 0.45), z), (0.035, 0.022, 0.035), EMBER, subdivisions=1, rough=0.0)
    # Spines along its back.
    for k in range(4):
        add_tube(bm, (0, 0.56, -0.12 + k * 0.14), (0, 0.66 - 0.01 * k, -0.08 + k * 0.14), 0.025, CLAW, radius_b=0.002, sides=5)
    # Its head: low in front, three eyes, two mandibles curved in.
    add_lump(bm, (0, 0.33, -0.4), (0.16, 0.11, 0.13), CRUST, phase=2.0)
    add_box(bm, (0, 0.41, -0.43), (0.13, 0.03, 0.08), SLAG, turn=(10, 0, 0), bevel=0.01)
    for x, y in ((-0.06, 0.38), (0.06, 0.38), (0.0, 0.405)):
        add_lump(bm, (x, y, -0.52), (0.022, 0.022, 0.018), EMBER, subdivisions=1, rough=0.0)
    for side in (-1, 1):
        add_tube(bm, (0.07 * side, 0.27, -0.5), (0.11 * side, 0.25, -0.62), 0.028, CLAW, radius_b=0.016, sides=6)
        add_tube(bm, (0.11 * side, 0.25, -0.62), (0.04 * side, 0.24, -0.7), 0.016, CLAW, radius_b=0.002, sides=6)
    # Its maw: the fire inside, between the mandibles.
    add_box(bm, (0, 0.28, -0.52), (0.05, 0.025, 0.02), EMBER)
    own(0, 0)
    hips = {}
    for key, (side, z) in LEGS.items():
        hip = (0.2 * side, HIP_Y, z)
        start = len(bm.verts)
        # Out and up to its knee, then out and down to the ground (in the leg's own frame, its origin at the hip).
        splay = 0.06 * (z - 0.02) / 0.22
        knee = (0.3 * side, 0.2, splay)
        foot = (REACH * side, -HIP_Y, splay * 2.2)
        add_lump(bm, (0, 0, 0), (0.05, 0.05, 0.05), CRUST, subdivisions=1, rough=0.0)
        add_tube(bm, (0, 0, 0), knee, 0.04, CRUST, radius_b=0.032, sides=6)
        add_lump(bm, knee, (0.04, 0.04, 0.04), SLAG, subdivisions=1, rough=0.0)
        add_tube(bm, knee, (foot[0] * 0.85, -HIP_Y * 0.65, foot[2]), 0.03, SLAG, radius_b=0.02, sides=6)
        add_tube(bm, (foot[0] * 0.85, -HIP_Y * 0.65, foot[2]), foot, 0.02, CLAW, radius_b=0.004, sides=5)
        # A crack of fire at the knee's joint.
        add_box(bm, (knee[0] * 0.92, knee[1] + 0.02, knee[2]), (0.012, 0.012, 0.03), EMBER)
        # (Built about its hip: moved to it.)
        bm.verts.ensure_lookup_table()
        to = TO_BLENDER @ Vector(hip)
        for v in bm.verts[start:]:
            v.co += to
        groups.append(f"crawler_leg_{key}")
        own(start, len(groups) - 1)
        hips[key] = [round(c, 4) for c in hip]
    # Its skeleton: the body's bone at its middle, each leg's at its hip, all upright (their frames the crawler's).
    armature = bpy.data.armatures.new("crawler")
    rig = bpy.data.objects.new("crawler", armature)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    root = armature.edit_bones.new("crawler_body")
    root.head, root.tail, root.roll = Vector((0, 0, 0.0)), Vector((0, 0, 0.3)), 0
    for key, (side, z) in LEGS.items():
        b = armature.edit_bones.new(f"crawler_leg_{key}")
        at = TO_BLENDER @ Vector((0.2 * side, HIP_Y, z))
        b.head, b.tail, b.roll = at, at + Vector((0, 0, 0.15)), 0
        b.parent = root
    bpy.ops.object.mode_set(mode="OBJECT")
    mesh = new_object("crawler_mesh", rig)
    for g in groups:
        mesh.vertex_groups.new(name=g)
    finish(mesh, bm)
    mod = mesh.modifiers.new("skeleton", "ARMATURE")
    mod.object = rig
    return rig, mesh, {"hips": hips, "reach": REACH, "leg": HIP_Y, "length": 1.4}



# ---------------------------------------------------------------- the barrel and the crate

BARREL_HALF = (0.3, 0.45, 0.3)
CRATE_HALF = (0.4, 0.4, 0.4)


def barrel():
    obj = new_object("barrel")
    bm = bmesh.new()
    r, h = 0.28, BARREL_HALF[1]
    add_cylinder(bm, (0, 0, 0), r, 2 * h - 0.04, PAINT, sides=24)
    # Its rims and its two ribs, a little proud of its sides; its lids.
    for y in (-h + 0.02, h - 0.02):
        add_cylinder(bm, (0, y, 0), r + 0.012, 0.04, RUST, sides=24)
    for y in (-0.15, 0.15):
        add_cylinder(bm, (0, y, 0), r + 0.01, 0.03, IRON, sides=24)
    add_cylinder(bm, (0, h - 0.015, 0), r - 0.02, 0.012, RUST, sides=24)
    # Its bung and its vent on the lid.
    add_cylinder(bm, (0.13, h + 0.005, 0.05), 0.04, 0.03, IRON, sides=12)
    add_cylinder(bm, (-0.12, h + 0.0, -0.06), 0.022, 0.02, IRON, sides=10)
    # A band of warning round its middle: gold, slanted dark stripes on it, each flat on the barrel's side, turned in it.
    add_cylinder(bm, (0, 0, 0), r + 0.004, 0.13, WARN, sides=24)
    stripes = 14
    for k in range(stripes):
        a = 2 * math.pi * k / stripes
        made = bmesh.ops.create_cube(bm, size=2.0)
        place(
            bm,
            made["verts"],
            Matrix.Translation(((r + 0.006) * math.sin(a), 0, (r + 0.006) * math.cos(a)))
            @ Matrix.Rotation(a, 4, "Y")
            @ Matrix.Rotation(math.radians(35), 4, "Z")
            @ Matrix.Diagonal((0.024, 0.05, 0.004, 1)),
            WARN_DARK,
        )
    # Where its paint wore off: patches of rust.
    for k, (a, y) in enumerate(((0.6, -0.3), (2.4, 0.3), (4.1, -0.05), (5.3, 0.33))):
        add_box(bm, ((r + 0.002) * math.sin(a), y, (r + 0.002) * math.cos(a)), (0.05 + 0.01 * k, 0.04, 0.004), RUST, turn=(0, math.degrees(a), 0))
    finish(obj, bm)
    return obj


def crate():
    obj = new_object("crate")
    bm = bmesh.new()
    s = CRATE_HALF[0]
    # Its core, dark between the planks.
    add_box(bm, (0, 0, 0), (s - 0.02, s - 0.02, s - 0.02), PLANK_DARK)
    # Each side: four planks with gaps, a frame round them, a brace across.
    sides = [((0, 0, 1), (0, 0, 0)), ((0, 0, -1), (0, 180, 0)), ((1, 0, 0), (0, 90, 0)), ((-1, 0, 0), (0, -90, 0)), ((0, 1, 0), (-90, 0, 0)), ((0, -1, 0), (90, 0, 0))]
    for n, (normal, turn) in enumerate(sides):
        rot = turned(turn)

        def on_side(u, v, w):
            """A point on this side: u across, v up, w out (in the side's frame), into the crate's."""
            p = rot @ Vector((u, v, w))
            return (p.x, p.y, p.z)

        for k in range(4):
            v = -0.27 + k * 0.18
            add_box(bm, on_side(0, v, s - 0.02), (s - 0.07, 0.08, 0.02), PLANK if (k + n) % 2 == 0 else PLANK_DARK, turn=turn)
        for u in (-1, 1):
            add_box(bm, on_side(u * (s - 0.045), 0, s - 0.005), (0.045, s - 0.005, 0.022), PLANK, turn=turn)
            add_box(bm, on_side(0, u * (s - 0.045), s - 0.003), (s - 0.09, 0.045, 0.022), PLANK, turn=turn)
        # The brace, corner to corner, turned in the side's own plane.
        brace = (0, 0, 45 if n % 2 == 0 else -45)
        made = bmesh.ops.create_cube(bm, size=2.0)
        place(
            bm,
            made["verts"],
            Matrix.Translation(on_side(0, 0, s + 0.012)) @ rot @ turned(brace) @ Matrix.Diagonal((0.05, (s - 0.06) * 1.35, 0.016, 1)),
            PLANK_DARK,
        )
    # Iron at its eight corners, a nail head on each.
    for x in (-1, 1):
        for y in (-1, 1):
            for z in (-1, 1):
                add_box(bm, (x * (s - 0.03), y * (s - 0.03), z * (s - 0.03)), (0.05, 0.05, 0.05), IRON, bevel=0.008)
    finish(obj, bm)
    return obj


# ---------------------------------------------------------------- (S5) the turret and the drone


def turret():
    """
    The turret: its root at its body's middle. `turret_mount`, the bracket to its wall behind it (+Z: the view turns it to
    where it was put facing); `turret_head`, which turns to its target; in the head, `turret_gun` (three short barrels in
    their housing, pitched by the view) and its two shells, `turret_shell_l` and `turret_shell_r`, each about its hinge at
    the back, swung apart as it opens.
    """
    root = new_object("turret")
    finish(root, bmesh.new())
    mount = new_object("turret_mount", root)
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.44), (0.26, 0.26, 0.03), IRON, bevel=0.012)
    add_box(bm, (0, 0, 0.3), (0.07, 0.07, 0.13), IRON, bevel=0.01)
    for x in (-0.19, 0.19):
        for y in (-0.19, 0.19):
            add_cylinder(bm, (x, y, 0.47), 0.022, 0.02, BRASS, sides=8, turn=(90, 0, 0))
    finish(mount, bm)
    head = new_object("turret_head", root)
    bm = bmesh.new()
    # Its yoke: a collar round the pivot, and the block behind where the shells hinge.
    add_cylinder(bm, (0, 0, 0.12), 0.11, 0.2, IRON, sides=12, turn=(90, 0, 0))
    add_box(bm, (0, 0, 0.2), (0.13, 0.12, 0.05), SOOT)
    # A sensor's red lamp on top, always lit.
    add_cylinder(bm, (0, 0.2, 0.12), 0.035, 0.03, SENSOR, sides=10)
    add_cylinder(bm, (0, 0.18, 0.12), 0.05, 0.02, BRASS, sides=10)
    finish(head, bm)
    gun = new_object("turret_gun", head)
    bm = bmesh.new()
    add_box(bm, (0, 0, -0.02), (0.1, 0.09, 0.15), IRON, bevel=0.012)
    for x, y in ((-0.035, 0.025), (0.035, 0.025), (0.0, -0.035)):
        add_tube(bm, (x, y, -0.16), (x, y, -0.42), 0.022, IRON, sides=10)
        add_tube(bm, (x, y, -0.42), (x, y, -0.45), 0.026, SOOT, sides=10)
    add_tube(bm, (0, 0, -0.2), (0, 0, -0.24), 0.07, BRASS, sides=12)
    add_box(bm, (0, 0.095, -0.06), (0.03, 0.012, 0.05), SENSOR)
    finish(gun, bm)
    for side, name in ((-1, "turret_shell_l"), (1, "turret_shell_r")):
        # A half of the armour, hinged at its outer back corner: shut, the two meet down the middle round the gun; open,
        # each swings forward and out as a door does.
        hinge = (0.25 * side, 0, 0.02)
        shell = new_object(name, head, hinge)
        bm = bmesh.new()
        add_box(bm, (-0.125 * side, 0, -0.26), (0.125, 0.17, 0.26), IRON, bevel=0.04)
        # A brass rim down its front edge, a band round it, rivets along its side.
        add_box(bm, (-0.24 * side, 0, -0.505), (0.012, 0.15, 0.012), BRASS)
        add_box(bm, (-0.125 * side, 0, -0.2), (0.128, 0.173, 0.02), BRASS)
        for k in range(3):
            add_cylinder(bm, (0.003 * side, -0.1 + k * 0.1, -0.36), 0.013, 0.012, BRASS, sides=6, turn=(0, 0, 90))
        finish(shell, bm)
    return root


def drone():
    """
    The drone: its root at its body's middle. Its hull, a band of brass, its lens ahead (−Z) and its charge under it (both
    glowing: the view brightens them as it winds up); four arms out to `drone_rotor_1` … `drone_rotor_4`, each spun by
    the view about its hub.
    """
    root = new_object("drone")
    bm = bmesh.new()
    add_cylinder(bm, (0, 0, 0), 0.2, 0.14, IRON, sides=16)
    add_lump(bm, (0, 0.08, 0), (0.16, 0.08, 0.16), IRON, subdivisions=2, rough=0.0)
    add_cylinder(bm, (0, -0.01, 0), 0.205, 0.04, BRASS, sides=16)
    add_cylinder(bm, (0, -0.1, 0), 0.06, 0.05, CHARGE, sides=12)
    add_cylinder(bm, (0, -0.08, 0), 0.085, 0.02, SOOT, sides=12)
    add_lump(bm, (0, 0.0, -0.2), (0.05, 0.04, 0.03), CHARGE, subdivisions=1, rough=0.0)
    add_box(bm, (0, 0.0, -0.19), (0.07, 0.05, 0.02), SOOT)
    rotors = [(0.29, 0.29), (-0.29, 0.29), (-0.29, -0.29), (0.29, -0.29)]
    for x, z in rotors:
        add_tube(bm, (0.12 * x / 0.29, 0.02, 0.12 * z / 0.29), (x, 0.04, z), 0.022, IRON, sides=6)
        add_cylinder(bm, (x, 0.02, z), 0.035, 0.05, SOOT, sides=10)
    finish(root, bm)
    for k, (x, z) in enumerate(rotors):
        rotor = new_object(f"drone_rotor_{k + 1}", root, (x, 0.06, z))
        bm = bmesh.new()
        add_cylinder(bm, (0, 0, 0), 0.025, 0.025, BRASS, sides=8)
        add_box(bm, (0, 0.005, 0), (0.15, 0.004, 0.022), SOOT, turn=(0, 0, 0))
        add_box(bm, (0, 0.005, 0), (0.15, 0.004, 0.022), SOOT, turn=(0, 90, 0))
        finish(rotor, bm)
    return root


def press():
    """
    (S5b) A press's head, 2.4 m square and 0.6 thick (its zone's half 1.2: `PRESS` in machinery.ts), centred on its
    origin: a block of iron, its underside a striking plate, a band of warning round it, and its two pistons up into the
    dark over it (3 m: where the ceiling hides them).
    """
    obj = new_object("press")
    bm = bmesh.new()
    add_box(bm, (0, 0.05, 0), (1.2, 0.25, 1.2), IRON, bevel=0.04)
    add_box(bm, (0, -0.26, 0), (1.18, 0.04, 1.18), SOOT)
    # The warning band: gold panels round its four sides, a dark slanted stripe across each.
    for x in (-0.8, 0, 0.8):
        for s in (-1, 1):
            # On the faces across z (thin in z) and across x (thin in x), each stripe slanted in its face's plane.
            add_box(bm, (x, 0.05, s * 1.205), (0.32, 0.2, 0.012), WARN)
            add_box(bm, (x, 0.05, s * 1.212), (0.06, 0.2, 0.012), WARN_DARK, turn=(0, 0, 30))
            add_box(bm, (s * 1.205, 0.05, x), (0.012, 0.2, 0.32), WARN)
            add_box(bm, (s * 1.212, 0.05, x), (0.012, 0.2, 0.06), WARN_DARK, turn=(30, 0, 0))
    for x in (-0.6, 0.6):
        add_cylinder(bm, (x, 1.8, 0), 0.12, 3.2, IRON, sides=12)
        add_cylinder(bm, (x, 0.35, 0), 0.2, 0.18, BRASS, sides=12)
    finish(obj, bm)
    return obj


# ---------------------------------------------------------------- (S6) the spitter and the nest


def spitter():
    """
    (S6) The spitter, a thing of the slag that keeps its distance (its lumps of one subdivision: a level has eight, and no
    far look): its root on the ground under its middle, looking at −Z.
    A slug's body of cooled slag that glides (no legs), its crust in plates cracked with the fire in them; `spitter_neck`
    (its origin at the neck's foot) rears up from the front of it, a torso and a head with four burning eyes, and in the
    head `spitter_jaw` (its origin at its hinge), which drops open as it spits; `spitter_sac` (its origin at its middle),
    a swollen sac of molten slag on its back, which the view swells as it rears back and empties as it spits.
    """
    root = new_object("spitter")
    bm = bmesh.new()
    add_lump(bm, (0, 0.24, 0.05), (0.42, 0.24, 0.62), SLAG, rough=0.1, subdivisions=1)
    add_lump(bm, (0, 0.16, 0.66), (0.26, 0.15, 0.3), SLAG, rough=0.12, phase=1.3, subdivisions=1)
    for k, (x, z) in enumerate(((-0.22, -0.2), (0.24, -0.05), (-0.2, 0.3), (0.2, 0.36), (0.0, 0.1))):
        add_lump(bm, (x, 0.42, z), (0.16, 0.06, 0.18), CRUST, rough=0.15, phase=k, subdivisions=1)
    for k, (x, z, turn) in enumerate(((-0.1, -0.1, 20), (0.15, 0.2, -30), (-0.05, 0.45, 70), (0.3, -0.15, 50))):
        add_box(bm, (x, 0.46, z), (0.01, 0.012, 0.14), EMBER, turn=(0, turn, 0))
    # The slick it leaves, glowing at its rim.
    add_lump(bm, (0, 0.02, 0.1), (0.46, 0.03, 0.7), EMBER, rough=0.06, phase=2.1, subdivisions=1)
    finish(root, bm)
    neck = new_object("spitter_neck", root, (0, 0.4, -0.3))
    bm = bmesh.new()
    add_lump(bm, (0, 0.28, -0.08), (0.26, 0.32, 0.22), SLAG, rough=0.1, phase=0.7, subdivisions=1)
    add_lump(bm, (0, 0.3, 0.02), (0.22, 0.26, 0.16), CRUST, rough=0.14, phase=1.9, subdivisions=1)
    add_lump(bm, (0, 0.66, -0.2), (0.21, 0.16, 0.2), SLAG, rough=0.12, phase=2.7, subdivisions=1)
    add_lump(bm, (0, 0.76, -0.14), (0.17, 0.08, 0.14), CRUST, rough=0.16, phase=3.3, subdivisions=1)
    for x, y in ((-0.08, 0.7), (0.08, 0.7), (-0.13, 0.65), (0.13, 0.65)):
        add_lump(bm, (x, y, -0.37), (0.028, 0.024, 0.02), EMBER, subdivisions=1, rough=0.0)
    add_box(bm, (0, 0.54, -0.35), (0.12, 0.012, 0.02), EMBER)
    finish(neck, bm)
    jaw = new_object("spitter_jaw", neck, (0, 0.56, -0.1))
    bm = bmesh.new()
    add_lump(bm, (0, -0.04, -0.14), (0.17, 0.06, 0.16), CRUST, rough=0.12, phase=4.1, subdivisions=1)
    for x in (-0.1, -0.035, 0.035, 0.1):
        add_tube(bm, (x, -0.0, -0.26), (x, 0.06, -0.27), 0.015, CLAW, radius_b=0.002, sides=5)
    finish(jaw, bm)
    sac = new_object("spitter_sac", root, (0, 0.62, 0.3))
    bm = bmesh.new()
    add_lump(bm, (0, 0, 0), (0.24, 0.2, 0.26), EMBER, rough=0.08, phase=5.0, subdivisions=1)
    for k, turn in enumerate((0, 60, 120)):
        add_box(bm, (0, 0.0, 0), (0.25, 0.012, 0.012), CRUST, turn=(0, turn, 20))
    add_lump(bm, (0, -0.12, 0.05), (0.18, 0.06, 0.2), CRUST, rough=0.15, phase=5.6, subdivisions=1)
    finish(sac, bm)
    return root


def nest():
    """
    (S6) The nest: the slag grown on a wall, its root at its middle, the wall behind it (+Z), looking out (−Z). A heap of
    crusted lumps spread flat against the wall, its pods glowing among them, veins of fire across it; `nest_mouth` (its
    origin at its middle), a ring of lips round a burning throat, which the view opens as a crawler comes out of it.
    """
    root = new_object("nest")
    bm = bmesh.new()
    add_lump(bm, (0, 0, 0.12), (0.7, 0.6, 0.2), SLAG, rough=0.1, subdivisions=1)
    for k in range(7):
        a = k * 2 * math.pi / 7
        add_lump(bm, (0.5 * math.cos(a), 0.42 * math.sin(a), 0.02), (0.22, 0.2, 0.16), CRUST, rough=0.16, phase=k * 0.9, subdivisions=1)
    for k in range(5):
        a = 0.6 + k * 2 * math.pi / 5
        add_lump(bm, (0.36 * math.cos(a), 0.3 * math.sin(a), -0.12), (0.08, 0.08, 0.07), EMBER, subdivisions=1, rough=0.05, phase=k)
    for k, turn in enumerate((10, 55, 100, 145)):
        add_box(bm, (0, 0, -0.06), (0.62, 0.014, 0.012), EMBER, turn=(0, 0, turn))
    finish(root, bm)
    mouth = new_object("nest_mouth", root, (0, 0, -0.16))
    bm = bmesh.new()
    for k in range(8):
        a = k * 2 * math.pi / 8
        add_lump(bm, (0.17 * math.cos(a), 0.17 * math.sin(a), 0), (0.08, 0.08, 0.06), CRUST, rough=0.12, phase=k * 1.1, subdivisions=1)
    add_lump(bm, (0, 0, 0.03), (0.13, 0.13, 0.04), EMBER, subdivisions=1, rough=0.0)
    finish(mouth, bm)
    return root


objects = {}
crawler_rig, objects["crawler"], CRAWLER = crawler()
objects["spitter"] = spitter()
objects["nest"] = nest()
objects["press"] = press()
objects["turret"] = turret()
objects["drone"] = drone()
objects["barrel"] = barrel()
objects["crate"] = crate()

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
data = {
    "crawler": {**CRAWLER, "triangles": triangles(objects["crawler"])},
    "pieces": {
        "barrel": {"half": list(BARREL_HALF), "triangles": triangles(objects["barrel"])},
        "crate": {"half": list(CRATE_HALF), "triangles": triangles(objects["crate"])},
        "turret": {"triangles": triangles(objects["turret"])},
        "drone": {"triangles": triangles(objects["drone"])},
        "press": {"half": [1.2, 0.3, 1.2], "triangles": triangles(objects["press"])},
        "spitter": {"triangles": triangles(objects["spitter"])},
        "nest": {"triangles": triangles(objects["nest"])},
    },
}
with open(os.path.join(os.path.dirname(OUT), "foundry.json"), "w") as f:
    json.dump(data, f, indent=2, sort_keys=True)
    f.write("\n")
print(f"FOUNDRY written: {OUT}")
