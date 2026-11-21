"""
THE SENTRY (the forge's S4b, decision 0038: "los bots tienen que ser de varios tipos con diferentes comportamientos y
diferentes formas"): one of the guild's machines that still keep the forge, made by this script, run by Blender without
a screen (`npm run art:sentry`), never by hand. It builds the mannequin (`art/mannequin.py`: its skeleton, its pieces,
its sockets and every animation, as they are) and dresses it as an automaton: a cowl of riveted iron with one glass eye
(its material `eye`, which glows, brighter while it aims: the forge's view), a chest plate, a boiler on its back with its
two flues, shoulder plates and their pistons, a triple-barrelled riveter on its right shoulder looking where it looks
(its burst of three), a clamp for a left hand, plated shins, a skirt of plates. It writes
`games/forge/assets/sentry.glb`.

- The same skeleton, the same clips, the same capsule (1.6 m): it walks, runs and falls as every character does.
- What is painted keeps the material named `body` (the presentation tints it with the sentry's color: its steel); the
  iron, the brass, the copper, the soot and the eye have their own.
- Its far look (`sentry_far`): the same in plain boxes on the same skeleton, shown beyond the tier's `looks.far`.
- Its silhouette, from afar (the research: "siluetas que se distingan de lejos"): broad shoulders, the riveter's drum
  over its right shoulder, the flues over its back, one lit eye.

Built in the mannequin's frame (Blender's Z up, its front Blender's −Y, the capsule's middle at the origin).
"""

import math
import os
import sys

import bmesh
import bpy

BLENDER = (4, 5)
if tuple(bpy.app.version[:2]) != BLENDER:
    sys.exit(f"{os.path.basename(__file__)}: made with Blender {BLENDER[0]}.{BLENDER[1]}, and this is {bpy.app.version_string}")

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "games/forge/assets/sentry.glb"

# The mannequin, built (its `write` not called: it is this script's to call, dressed).
here = os.path.dirname(os.path.abspath(__file__))
mannequin = os.path.join(here, "mannequin.py")
m = {"__name__": "sentry", "__file__": mannequin}
exec(compile(open(mannequin).read(), mannequin, "exec"), m)
piece, srgb, arm_obj, BODY = m["piece"], m["srgb"], m["arm_obj"], m["BODY"]


def material(name, hex_color, roughness=0.6, metallic=0.0, glow=None, strength=3.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*srgb(hex_color), 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*srgb(hex_color), 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if glow:
        bsdf.inputs["Emission Color"].default_value = (*srgb(glow), 1)
        bsdf.inputs["Emission Strength"].default_value = strength
    return mat


IRON = material("iron", "3a3d42", 0.5, 0.8)
BRASS = material("brass", "a8823a", 0.35, 0.9)
COPPER = material("copper", "9a5a36", 0.4, 0.85)
SOOT = material("soot", "1c1a19", 0.9)
EYE = material("eye", "ffb35a", 0.3, glow="ff8a2a", strength=2.0)


def hang(obj, bone):
    """Hangs `obj` from `bone`, keeping where it is."""
    world = obj.matrix_world.copy()
    obj.parent = arm_obj
    obj.parent_type = "BONE"
    obj.parent_bone = bone
    obj.matrix_world = world
    return obj


def plate(name, bone, size, center, mat, bevel=0.02):
    """A box of `size` at `center`, its edges cut once (the mannequin's own pieces twice: a plate is seen from further), hanging from `bone`."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    obj = bpy.context.active_object
    obj.name = f"{name}_piece"
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    mod = obj.modifiers.new("bevel", "BEVEL")
    mod.width = bevel
    mod.segments = 1
    bpy.ops.object.modifier_apply(modifier="bevel")
    obj.data.materials.append(mat)
    return hang(obj, bone)


def cylinder(name, bone, radius, depth, center, mat, turn=(0, 0, 0), vertices=12, radius_end=None):
    """A cylinder (a cone if it narrows) at `center`, turned by `turn` (degrees), hanging from `bone`."""
    if radius_end is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=center)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=radius, radius2=radius_end, depth=depth, location=center)
    obj = bpy.context.active_object
    obj.name = f"{name}_piece"
    obj.rotation_euler = tuple(math.radians(a) for a in turn)
    bpy.ops.object.transform_apply(rotation=True)
    obj.data.materials.append(mat)
    return hang(obj, bone)


def ring(name, bone, radius, thickness, center, mat, turn=(0, 0, 0)):
    """A band (a torus) at `center`, turned by `turn` (degrees), hanging from `bone`."""
    bpy.ops.mesh.primitive_torus_add(major_radius=radius, minor_radius=thickness, major_segments=14, minor_segments=4, location=center)
    obj = bpy.context.active_object
    obj.name = f"{name}_piece"
    obj.rotation_euler = tuple(math.radians(a) for a in turn)
    bpy.ops.object.transform_apply(rotation=True)
    obj.data.materials.append(mat)
    return hang(obj, bone)


def rivet_row(name, bone, points, radius=0.012):
    """A row of brass rivet heads at these points, hanging from `bone`."""
    for k, p in enumerate(points):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=6, ring_count=3, radius=radius, location=p)
        obj = bpy.context.active_object
        obj.name = f"{name}_{k}_piece"
        obj.data.materials.append(BRASS)
        hang(obj, bone)


# Its joints in iron; its painted plates stay `body` (the sentry's steel).
for obj in bpy.data.objects:
    if obj.type == "MESH" and obj.data.materials and obj.data.materials[0].name == "joint":
        obj.data.materials[0] = IRON
# The mannequin's visor: the cowl's dark socket the eye sits in.
for obj in bpy.data.objects:
    if obj.name == "visor_piece":
        obj.data.materials[0] = SOOT

# ---------------------------------------------------------------- the head: a cowl, one eye

plate("cowl", "head", (0.29, 0.27, 0.2), (0, 0.01, 0.7), IRON, bevel=0.05)
plate("cowl_brow", "head", (0.3, 0.06, 0.05), (0, -0.13, 0.715), IRON, bevel=0.015)
plate("cowl_jaw", "head", (0.22, 0.05, 0.08), (0, -0.125, 0.555), IRON, bevel=0.015)
plate("cowl_crest", "head", (0.04, 0.24, 0.05), (0, 0.02, 0.815), BRASS, bevel=0.012)
cylinder("eye", "head", 0.045, 0.03, (0, -0.135, 0.645), EYE, turn=(90, 0, 0))
ring("eye_rim", "head", 0.05, 0.011, (0, -0.15, 0.645), BRASS, turn=(90, 0, 0))
# Its grille: three slots under the eye.
for k in range(3):
    plate(f"grille_{k}", "head", (0.025, 0.02, 0.05), (-0.04 + k * 0.04, -0.152, 0.575), SOOT, bevel=0.005)
rivet_row("cowl_rivets", "head", [(x, -0.14, 0.775) for x in (-0.11, -0.055, 0.055, 0.11)], 0.009)

# ---------------------------------------------------------------- the body: its plate, its boiler, its flues

plate("chest_plate", "spine", (0.4, 0.06, 0.28), (0, -0.115, 0.27), BODY, bevel=0.03)
plate("chest_band", "spine", (0.42, 0.07, 0.04), (0, -0.12, 0.13), IRON, bevel=0.01)
rivet_row("chest_rivets", "spine", [(x, -0.15, 0.39) for x in (-0.16, -0.08, 0.0, 0.08, 0.16)])
rivet_row("band_rivets", "spine", [(x, -0.158, 0.13) for x in (-0.15, -0.05, 0.05, 0.15)], 0.01)
# A gauge on the chest, its glass lit a little (the eye's glow, smaller).
cylinder("gauge", "spine", 0.035, 0.02, (0.1, -0.15, 0.27), BRASS, turn=(90, 0, 0))
cylinder("gauge_glass", "spine", 0.026, 0.01, (0.1, -0.162, 0.27), EYE, turn=(90, 0, 0))
# The boiler on its back: copper, banded, and its two flues up past its shoulders.
cylinder("boiler", "spine", 0.13, 0.34, (0, 0.17, 0.25), COPPER, vertices=14)
for k, z in enumerate((0.12, 0.25, 0.38)):
    ring(f"boiler_band_{k}", "spine", 0.132, 0.012, (0, 0.17, z), IRON)
cylinder("boiler_cap", "spine", 0.135, 0.04, (0, 0.17, 0.44), IRON, vertices=14)
for side, x in (("L", 1), ("R", -1)):
    cylinder(f"flue_{side}", "spine", 0.035, 0.42, (0.075 * x, 0.2, 0.62), IRON, vertices=12)
    cylinder(f"flue_cap_{side}", "spine", 0.05, 0.05, (0.075 * x, 0.2, 0.845), SOOT, vertices=12, radius_end=0.04)
# A skirt of plates round its hips.
for k, (x, y, w, d) in enumerate(((0, -0.11, 0.26, 0.03), (0, 0.11, 0.26, 0.03), (0.15, 0, 0.03, 0.18), (-0.15, 0, 0.03, 0.18))):
    plate(f"skirt_{k}", "hips", (w, d, 0.16), (x, y, -0.11), IRON, bevel=0.01)

# ---------------------------------------------------------------- the arms: shoulder plates, pistons, a clamp

for side, x in (("L", 1), ("R", -1)):
    plate(f"shoulder_{side}", f"upper_arm_{side}", (0.17, 0.2, 0.08), (0.24 * x, 0, 0.42), BODY, bevel=0.035)
    plate(f"shoulder_rim_{side}", f"upper_arm_{side}", (0.18, 0.21, 0.02), (0.24 * x, 0, 0.375), IRON, bevel=0.008)
    # A piston from the shoulder to the elbow, at its back.
    cylinder(f"piston_{side}", f"upper_arm_{side}", 0.018, 0.22, (0.21 * x, 0.06, 0.25), BRASS, vertices=10)
    cylinder(f"piston_sleeve_{side}", f"upper_arm_{side}", 0.026, 0.1, (0.21 * x, 0.06, 0.33), IRON, vertices=10)
    plate(f"elbow_{side}", f"forearm_{side}", (0.1, 0.1, 0.06), (0.21 * x, 0, 0.11), BRASS, bevel=0.02)
    plate(f"bracer_{side}", f"forearm_{side}", (0.1, 0.1, 0.16), (0.21 * x, 0, -0.03), BODY, bevel=0.02)
# The left hand: a clamp of two jaws.
for k, y in enumerate((-0.035, 0.035)):
    plate(f"clamp_{k}", "forearm_L", (0.04, 0.025, 0.11), (0.21, y, -0.19), IRON, bevel=0.008)
# The right hand: a fist of iron.
plate("fist", "forearm_R", (0.09, 0.09, 0.08), (-0.21, 0, -0.17), IRON, bevel=0.02)

# ---------------------------------------------------------------- the riveter on its right shoulder

# Its drum of rivets, its three barrels forward (its burst of three), its mount on the shoulder.
plate("mount", "spine", (0.08, 0.1, 0.08), (-0.2, 0.0, 0.5), IRON, bevel=0.015)
cylinder("drum", "spine", 0.075, 0.1, (-0.22, 0.02, 0.6), BRASS, turn=(0, 90, 0), vertices=14)
ring("drum_band", "spine", 0.076, 0.01, (-0.22, 0.02, 0.6), IRON, turn=(0, 90, 0))
plate("breech", "spine", (0.1, 0.16, 0.09), (-0.22, -0.08, 0.6), IRON, bevel=0.015)
for k, (dx, dz) in enumerate(((-0.025, 0.02), (0.025, 0.02), (0.0, -0.022))):
    cylinder(f"barrel_{k}", "spine", 0.017, 0.3, (-0.22 + dx, -0.29, 0.6 + dz), IRON, turn=(90, 0, 0), vertices=10)
    cylinder(f"muzzle_{k}", "spine", 0.021, 0.03, (-0.22 + dx, -0.44, 0.6 + dz), SOOT, turn=(90, 0, 0), vertices=10)
ring("barrel_clamp", "spine", 0.05, 0.012, (-0.22, -0.24, 0.607), BRASS, turn=(90, 0, 0))

# ---------------------------------------------------------------- the legs: knees, plated shins, heavy feet

for side, x in (("L", 1), ("R", -1)):
    plate(f"knee_{side}", f"shin_{side}", (0.12, 0.08, 0.08), (0.1 * x, -0.04, -0.45), BRASS, bevel=0.025)
    plate(f"greave_{side}", f"shin_{side}", (0.12, 0.05, 0.24), (0.1 * x, -0.055, -0.6), BODY, bevel=0.015)
    plate(f"boot_{side}", f"shin_{side}", (0.14, 0.22, 0.07), (0.1 * x, -0.04, -0.765), IRON, bevel=0.02)

# ---------------------------------------------------------------- one skinned mesh

# Every piece (the mannequin's and the dress) one mesh, skinned to the skeleton: each piece's corners all its bone's
# (weight 1, so it moves as it did hanging from it), its corners and triangles in an order of their own places (the
# join's is not the same on every run). A sentry is one draw a material (six), not one a piece and a bone: a level has
# twenty of them.
pieces = sorted((o for o in bpy.data.objects if o.type == "MESH" and o.parent == arm_obj and o.parent_type == "BONE"), key=lambda o: o.name)
for obj in pieces:
    group = obj.vertex_groups.new(name=obj.parent_bone)
    group.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
    world = obj.matrix_world.copy()
    obj.parent = None
    obj.matrix_world = world
bpy.ops.object.select_all(action="DESELECT")
for o in pieces:
    o.select_set(True)
bpy.context.view_layer.objects.active = pieces[0]
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.join()
dress = bpy.context.active_object
dress.name = "sentry_dress"
dress.data.name = dress.name
bm = bmesh.new()
bm.from_mesh(dress.data)
bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method="FIXED", ngon_method="EAR_CLIP")
key = lambda v: (round(v.co.z, 5), round(v.co.y, 5), round(v.co.x, 5))
bm.verts.ensure_lookup_table()
vrank = {v.index: k for k, v in enumerate(sorted(bm.verts, key=key))}
bm.verts.sort(key=lambda v: vrank[v.index])
bm.verts.index_update()
bm.faces.ensure_lookup_table()
fkey = lambda f: tuple(sorted(key(v) for v in f.verts)) + (f.material_index,)
frank = {f.index: k for k, f in enumerate(sorted(bm.faces, key=fkey))}
bm.faces.sort(key=lambda f: frank[f.index])
bm.to_mesh(dress.data)
bm.free()
dress.parent = arm_obj
dress.matrix_parent_inverse = arm_obj.matrix_world.inverted()
mod = dress.modifiers.new("skeleton", "ARMATURE")
mod.object = arm_obj

# ---------------------------------------------------------------- its far look

# The same sentry in plain boxes (`sentry_far`: some two hundred and fifty triangles), on the same skeleton, each box all
# its bone's: what the presentation shows beyond its tier's `looks.far` (a few pixels tall), the silhouette kept: the
# cowl and its eye, the boiler and its flues, the riveter on its shoulder.
FAR = [
    # (bone, size, center, material)
    ("head", (0.29, 0.27, 0.22), (0, 0.01, 0.69), IRON),
    ("head", (0.07, 0.02, 0.07), (0, -0.14, 0.645), EYE),
    ("spine", (0.4, 0.26, 0.36), (0, -0.03, 0.25), BODY),
    ("spine", (0.25, 0.25, 0.36), (0, 0.17, 0.25), COPPER),
    ("spine", (0.06, 0.06, 0.45), (0.075, 0.2, 0.64), IRON),
    ("spine", (0.06, 0.06, 0.45), (-0.075, 0.2, 0.64), IRON),
    ("spine", (0.1, 0.5, 0.09), (-0.22, -0.2, 0.6), IRON),
    ("spine", (0.12, 0.15, 0.15), (-0.22, 0.02, 0.6), BRASS),
    ("hips", (0.32, 0.24, 0.22), (0, 0, -0.08), IRON),
    ("upper_arm_L", (0.17, 0.2, 0.1), (0.24, 0, 0.42), BODY),
    ("upper_arm_L", (0.09, 0.09, 0.27), (0.21, 0, 0.26), BODY),
    ("upper_arm_R", (0.17, 0.2, 0.1), (-0.24, 0, 0.42), BODY),
    ("upper_arm_R", (0.09, 0.09, 0.27), (-0.21, 0, 0.26), BODY),
    ("forearm_L", (0.1, 0.1, 0.32), (0.21, 0, -0.06), IRON),
    ("forearm_R", (0.1, 0.1, 0.32), (-0.21, 0, -0.06), IRON),
    ("thigh_L", (0.12, 0.12, 0.35), (0.1, 0, -0.26), BODY),
    ("thigh_R", (0.12, 0.12, 0.35), (-0.1, 0, -0.26), BODY),
    ("shin_L", (0.12, 0.12, 0.33), (0.1, -0.02, -0.6), IRON),
    ("shin_R", (0.12, 0.12, 0.33), (-0.1, -0.02, -0.6), IRON),
    ("shin_L", (0.14, 0.22, 0.07), (0.1, -0.04, -0.765), IRON),
    ("shin_R", (0.14, 0.22, 0.07), (-0.1, -0.04, -0.765), IRON),
]
far_mesh = bpy.data.meshes.new("sentry_far")
far = bpy.data.objects.new("sentry_far", far_mesh)
bpy.context.collection.objects.link(far)
far_materials = [BODY, IRON, BRASS, COPPER, EYE]
for mat in far_materials:
    far_mesh.materials.append(mat)
far_bones = sorted({b for b, *_ in FAR})
for b in far_bones:
    far.vertex_groups.new(name=b)
bm = bmesh.new()
deform = bm.verts.layers.deform.verify()
for bone, size, center, mat in FAR:
    made = bmesh.ops.create_cube(bm, size=1.0)
    for v in made["verts"]:
        v.co = (center[0] + v.co.x * size[0], center[1] + v.co.y * size[1], center[2] + v.co.z * size[2])
        v[deform][far_bones.index(bone)] = 1.0
    for f in {f for v in made["verts"] for f in v.link_faces}:
        f.material_index = far_materials.index(mat)
bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method="FIXED", ngon_method="EAR_CLIP")
bm.to_mesh(far_mesh)
bm.free()
far.parent = arm_obj
far.matrix_parent_inverse = arm_obj.matrix_world.inverted()
mod = far.modifiers.new("skeleton", "ARMATURE")
mod.object = arm_obj

m["write"](OUT)
print(f"SENTRY written: {OUT}")
