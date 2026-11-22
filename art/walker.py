"""
THE SLAG WALKER (the forge's S6, decision 0038: "Escoria: slow, comes back"): a thing of the living slag in the shape of
a man, made by this script, run by Blender without a screen (`npm run art:walker`), never by hand. It builds the
mannequin (`art/mannequin.py`: its skeleton, its pieces, its sockets and every animation, as they are) and dresses it in
slag: a hunched head with two burning sockets and a hanging jaw, a back heaped with cooled lumps cracked with the fire
still in them, shoulders like boulders, long arms ending in heavy fists, thick legs, drips. It writes
`games/forge/assets/walker.glb`.

- The same skeleton, the same clips, the same capsule (1.6 m): it walks, falls and stands as every character does (the
  forge's view melts it into its puddle and raises it from there).
- Its crust keeps the material named `body` (the presentation tints it: the walker's dark); the cracks, the sockets and
  the drips are `magma`, which glows (brighter as it raises its arms: the forge's view).
- Its far look (`walker_far`): the same in plain boxes on the same skeleton, shown beyond the tier's `looks.far`.
- Its silhouette, from afar: a hunch, a head low between boulder shoulders, arms to its knees, two lit eyes.

Built in the mannequin's frame (Blender's Z up, its front Blender's −Y, the capsule's middle at the origin). Its lumps
are icospheres pushed in and out by a fixed pattern (no randomness): the same file on every run.
"""

import math
import os
import sys

import bmesh
import bpy

BLENDER = (4, 5)
if tuple(bpy.app.version[:2]) != BLENDER:
    sys.exit(f"{os.path.basename(__file__)}: made with Blender {BLENDER[0]}.{BLENDER[1]}, and this is {bpy.app.version_string}")

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "games/forge/assets/walker.glb"

# The mannequin, built (its `write` not called: it is this script's to call, dressed).
here = os.path.dirname(os.path.abspath(__file__))
mannequin = os.path.join(here, "mannequin.py")
m = {"__name__": "walker", "__file__": mannequin}
exec(compile(open(mannequin).read(), mannequin, "exec"), m)
srgb, arm_obj, BODY = m["srgb"], m["arm_obj"], m["BODY"]


def material(name, hex_color, roughness=0.8, metallic=0.0, glow=None, strength=3.0):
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


SLAG = material("slag", "2a2220", 0.9)
MAGMA = material("magma", "ff7a2a", 0.5, glow="ff5a10", strength=2.6)


def hang(obj, bone):
    """Hangs `obj` from `bone`, keeping where it is."""
    world = obj.matrix_world.copy()
    obj.parent = arm_obj
    obj.parent_type = "BONE"
    obj.parent_bone = bone
    obj.matrix_world = world
    return obj


count = [0]


def lump(name, bone, half, center, mat, rough=0.12, subdivisions=2):
    """A rough lump of slag: an icosphere stretched to `half` at `center`, pushed in and out by a fixed pattern."""
    count[0] += 1
    phase = count[0] * 1.37
    mesh = bpy.data.meshes.new(f"{name}_piece")
    obj = bpy.data.objects.new(f"{name}_piece", mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    made = bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0)
    for k, v in enumerate(made["verts"]):
        v.co *= 1 + rough * math.sin(2.3 * k + phase) * math.cos(1.7 * k + phase * 0.5)
        v.co.x = v.co.x * half[0] + center[0]
        v.co.y = v.co.y * half[1] + center[1]
        v.co.z = v.co.z * half[2] + center[2]
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    return hang(obj, bone)


def crack(name, bone, size, center, turn=(0, 0, 0)):
    """A glowing crack: a thin box of magma, turned (degrees), a little proud of the crust it lies on."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    obj = bpy.context.active_object
    obj.name = f"{name}_piece"
    obj.scale = size
    obj.rotation_euler = tuple(math.radians(a) for a in turn)
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    obj.data.materials.append(MAGMA)
    return hang(obj, bone)


# The mannequin's own pieces are hidden in the slag: its joints and visor made slag too.
for obj in bpy.data.objects:
    if obj.type == "MESH" and obj.data.materials and obj.data.materials[0].name in ("joint",):
        obj.data.materials[0] = SLAG
for obj in bpy.data.objects:
    if obj.name == "visor_piece":
        obj.data.materials[0] = SLAG

# ---------------------------------------------------------------- the head: low, two sockets, a hanging jaw

lump("skull", "head", (0.17, 0.16, 0.14), (0, 0.0, 0.66), BODY, rough=0.14)
lump("brow", "head", (0.16, 0.07, 0.05), (0, -0.11, 0.7), BODY, rough=0.1)
for side, x in (("L", 1), ("R", -1)):
    lump(f"socket_{side}", "head", (0.03, 0.02, 0.022), (0.06 * x, -0.15, 0.66), MAGMA, rough=0.05, subdivisions=1)
lump("jaw", "head", (0.12, 0.08, 0.05), (0, -0.09, 0.54), SLAG, rough=0.15)
crack("mouth", "head", (0.1, 0.01, 0.012), (0, -0.165, 0.575))
for k, x in enumerate((-0.07, 0.0, 0.07)):
    lump(f"drip_jaw_{k}", "head", (0.018, 0.018, 0.04), (x, -0.12, 0.49 - 0.01 * k), MAGMA, rough=0.05, subdivisions=1)

# ---------------------------------------------------------------- the body: a heaped back, a cracked chest

lump("chest", "spine", (0.22, 0.15, 0.2), (0, -0.04, 0.27), BODY, rough=0.12)
lump("hump", "spine", (0.24, 0.2, 0.22), (0, 0.1, 0.42), BODY, rough=0.16)
lump("hump_top", "spine", (0.14, 0.12, 0.1), (0.04, 0.12, 0.6), SLAG, rough=0.2)
lump("belly", "hips", (0.18, 0.14, 0.14), (0, -0.02, 0.0), BODY, rough=0.12)
for k, (size, center, turn) in enumerate(
    (
        ((0.012, 0.01, 0.22), (0.06, -0.19, 0.28), (0, 25, 0)),
        ((0.012, 0.01, 0.14), (-0.08, -0.185, 0.32), (0, -30, 0)),
        ((0.15, 0.01, 0.012), (0.0, -0.188, 0.2), (0, 0, 5)),
        ((0.012, 0.01, 0.2), (0.12, 0.28, 0.42), (0, -20, 0)),
        ((0.18, 0.01, 0.012), (-0.02, 0.29, 0.5), (0, 0, -8)),
        ((0.012, 0.01, 0.16), (-0.13, 0.27, 0.36), (0, 35, 0)),
    )
):
    crack(f"crack_body_{k}", "spine", size, center, turn)
# Drips down its back and front.
for k, (x, y, z) in enumerate(((0.15, 0.22, 0.25), (-0.12, 0.2, 0.22), (0.1, -0.17, 0.1))):
    lump(f"drip_body_{k}", "spine", (0.025, 0.025, 0.06), (x, y, z), MAGMA, rough=0.05, subdivisions=1)

# ---------------------------------------------------------------- the arms: boulder shoulders, long arms, heavy fists

for side, x in (("L", 1), ("R", -1)):
    lump(f"shoulder_{side}", f"upper_arm_{side}", (0.13, 0.13, 0.11), (0.24 * x, 0.02, 0.42), BODY, rough=0.16)
    lump(f"upper_arm_{side}", f"upper_arm_{side}", (0.07, 0.07, 0.15), (0.22 * x, 0, 0.24), BODY, rough=0.12)
    lump(f"forearm_{side}", f"forearm_{side}", (0.075, 0.075, 0.16), (0.21 * x, 0, -0.02), BODY, rough=0.14)
    lump(f"fist_{side}", f"forearm_{side}", (0.09, 0.085, 0.085), (0.21 * x, -0.01, -0.22), SLAG, rough=0.18)
    crack(f"crack_arm_{side}", f"forearm_{side}", (0.01, 0.01, 0.15), (0.21 * x + 0.06 * x, -0.04, -0.03), (0, 15 * x, 0))
    for k in range(3):
        lump(f"knuckle_{side}_{k}", f"forearm_{side}", (0.025, 0.02, 0.022), (0.21 * x - 0.03 + k * 0.03, -0.08, -0.27), MAGMA, rough=0.05, subdivisions=1)

# ---------------------------------------------------------------- the legs: thick, cracked, flat feet

for side, x in (("L", 1), ("R", -1)):
    lump(f"thigh_{side}", f"thigh_{side}", (0.1, 0.1, 0.18), (0.1 * x, 0, -0.26), BODY, rough=0.12)
    lump(f"shin_{side}", f"shin_{side}", (0.09, 0.09, 0.17), (0.1 * x, -0.01, -0.58), BODY, rough=0.14)
    lump(f"foot_{side}", f"shin_{side}", (0.09, 0.14, 0.05), (0.1 * x, -0.05, -0.77), SLAG, rough=0.15)
    crack(f"crack_shin_{side}", f"shin_{side}", (0.01, 0.01, 0.16), (0.1 * x, -0.1, -0.56), (0, 10 * x, 0))

# ---------------------------------------------------------------- one skinned mesh

# Every piece (the mannequin's and the slag) one mesh, skinned to the skeleton: each piece's corners all its bone's (weight
# 1), its corners and triangles in an order of their own places (the join's is not the same on every run). One draw a
# material (three).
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
dress.name = "walker_dress"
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
bm.normal_update()
bm.to_mesh(dress.data)
bm.free()
dress.parent = arm_obj
dress.matrix_parent_inverse = arm_obj.matrix_world.inverted()
mod = dress.modifiers.new("skeleton", "ARMATURE")
mod.object = arm_obj

# ---------------------------------------------------------------- its far look

# The same walker in plain boxes (`walker_far`), on the same skeleton, each box all its bone's: the hunch, the low head
# and its two eyes, the boulder shoulders, the long arms.
FAR = [
    # (bone, size, center, material)
    ("head", (0.3, 0.3, 0.26), (0, 0.0, 0.64), BODY),
    ("head", (0.18, 0.02, 0.04), (0, -0.16, 0.66), MAGMA),
    ("spine", (0.44, 0.34, 0.4), (0, -0.02, 0.28), BODY),
    ("spine", (0.46, 0.38, 0.38), (0, 0.1, 0.45), BODY),
    ("hips", (0.34, 0.26, 0.26), (0, 0, -0.02), BODY),
    ("upper_arm_L", (0.25, 0.25, 0.22), (0.24, 0.02, 0.42), BODY),
    ("upper_arm_R", (0.25, 0.25, 0.22), (-0.24, 0.02, 0.42), BODY),
    ("upper_arm_L", (0.13, 0.13, 0.3), (0.22, 0, 0.24), BODY),
    ("upper_arm_R", (0.13, 0.13, 0.3), (-0.22, 0, 0.24), BODY),
    ("forearm_L", (0.15, 0.15, 0.3), (0.21, 0, -0.02), BODY),
    ("forearm_R", (0.15, 0.15, 0.3), (-0.21, 0, -0.02), BODY),
    ("forearm_L", (0.17, 0.17, 0.17), (0.21, -0.01, -0.22), SLAG),
    ("forearm_R", (0.17, 0.17, 0.17), (-0.21, -0.01, -0.22), SLAG),
    ("thigh_L", (0.18, 0.18, 0.35), (0.1, 0, -0.26), BODY),
    ("thigh_R", (0.18, 0.18, 0.35), (-0.1, 0, -0.26), BODY),
    ("shin_L", (0.17, 0.17, 0.33), (0.1, -0.01, -0.58), BODY),
    ("shin_R", (0.17, 0.17, 0.33), (-0.1, -0.01, -0.58), BODY),
    ("shin_L", (0.17, 0.27, 0.09), (0.1, -0.05, -0.77), SLAG),
    ("shin_R", (0.17, 0.27, 0.09), (-0.1, -0.05, -0.77), SLAG),
]
far_mesh = bpy.data.meshes.new("walker_far")
far = bpy.data.objects.new("walker_far", far_mesh)
bpy.context.collection.objects.link(far)
far_materials = [BODY, SLAG, MAGMA]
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
print(f"WALKER written: {OUT}")
