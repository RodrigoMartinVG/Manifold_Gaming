"""
THE SMALL KNIGHT (the forest's F3d, decision 0032: "its look is a new model on the mannequin's skeleton, made by a
Blender script"): the hero of the forest's games, made by this script, run by Blender without a screen (`npm run
art:knight`), never by hand. It builds the mannequin (`art/mannequin.py`, its skeleton, its pieces, its sockets and
its every animation, as they are) and dresses it: a helm with two horns, pauldrons, a darker leather where the joints
are, and on its left forearm the old shield with the notch at its middle, its rim and its emblem glowing (the glow
is what the finished image's passes make of an emissive color). It writes `packages/forest/assets/knight.glb`.

- The same skeleton, the same clips, the same capsule (1.6 m): what the metrics gym measured, the hit parts and
  every animation stay the mannequin's (decision 0032: the character the engine has, the world built big).
- Its tunic keeps the material named `body`, which the presentation tints with each player's color; the helm, the
  armor and the shield have their own.
"""

import math
import os
import sys

import bpy

BLENDER = (4, 5)
if tuple(bpy.app.version[:2]) != BLENDER:
    sys.exit(f"{os.path.basename(__file__)}: made with Blender {BLENDER[0]}.{BLENDER[1]}, and this is {bpy.app.version_string}")

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "packages/forest/assets/knight.glb"

# The mannequin, built (its `write` not called: it is this script's to call, dressed).
here = os.path.dirname(os.path.abspath(__file__))
mannequin = os.path.join(here, "mannequin.py")
m = {"__name__": "knight", "__file__": mannequin}
exec(compile(open(mannequin).read(), mannequin, "exec"), m)
piece, srgb, arm_obj = m["piece"], m["srgb"], m["arm_obj"]


def material(name, hex_color, roughness=0.6, metallic=0.0, glow=None):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*srgb(hex_color), 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*srgb(hex_color), 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if glow:
        bsdf.inputs["Emission Color"].default_value = (*srgb(glow), 1)
        bsdf.inputs["Emission Strength"].default_value = 3.0
    return mat


HELM = material("helm", "8c7a52", 0.45, 0.6)
HORN = material("horn", "d9cfb8", 0.7)
ARMOR = material("armor", "5b5f66", 0.5, 0.7)
LEATHER = material("leather", "4a3626", 0.85)
WOOD = material("shield", "6a4e34", 0.8)
LIGHT = material("light", "ffd27a", 0.4, glow="ffc25a")

# Its joints in leather, its head and arms in armor (the tunic, the torso and thighs, stays `body`: each player's color).
for obj in bpy.data.objects:
    if obj.type != "MESH" or not obj.data.materials:
        continue
    name = obj.name.removesuffix("_piece")
    if obj.data.materials[0].name == "joint":
        obj.data.materials[0] = LEATHER
    if name in ("head", "upper_arm_L", "upper_arm_R", "pelvis"):
        obj.data.materials[0] = HELM if name == "head" else ARMOR

# The helm's crown and its brim, over the head (its visor stays the eye's slit).
piece("helm_crown", "head", (0.27, 0.27, 0.09), (0, 0, 0.77), HELM, bevel=0.04)
piece("helm_brim", "head", (0.29, 0.29, 0.03), (0, 0, 0.705), HELM, bevel=0.01)
piece("helm_nose", "head", (0.04, 0.03, 0.12), (0, -0.135, 0.63), HELM, bevel=0.01)


def horn(side):
    """A horn: a cone, curving out and up from the helm's side, hanging from the head."""
    bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.045, radius2=0.004, depth=0.26, location=(0.17 * side, 0, 0.82))
    obj = bpy.context.active_object
    obj.name = f"horn_{'L' if side > 0 else 'R'}_piece"
    obj.rotation_euler = (0, math.radians(-38 * side), 0)
    bpy.ops.object.transform_apply(rotation=True)
    obj.data.materials.append(HORN)
    world = obj.matrix_world.copy()
    obj.parent = arm_obj
    obj.parent_type = "BONE"
    obj.parent_bone = "head"
    obj.matrix_world = world


horn(1)
horn(-1)
# Pauldrons over the shoulders.
for side, x in (("L", 1), ("R", -1)):
    piece(f"pauldron_{side}", f"upper_arm_{side}", (0.15, 0.17, 0.07), (0.235 * x, 0, 0.41), ARMOR, bevel=0.03)
    piece(f"bracer_{side}", f"forearm_{side}", (0.095, 0.095, 0.12), (0.21 * x, 0, -0.06), ARMOR, bevel=0.015)


def shield():
    """The old shield, on the left forearm's outer side: a round of wood, its rim and its emblem glowing, an empty notch at its middle."""
    parts = []
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.21, depth=0.04, location=(0.3, -0.02, -0.02))
    face = bpy.context.active_object
    face.rotation_euler = (0, math.radians(90), 0)
    face.data.materials.append(WOOD)
    parts.append(face)
    bpy.ops.mesh.primitive_torus_add(major_segments=16, minor_segments=4, major_radius=0.2, minor_radius=0.018, location=(0.322, -0.02, -0.02))
    rim = bpy.context.active_object
    rim.rotation_euler = (0, math.radians(90), 0)
    rim.data.materials.append(LIGHT)
    parts.append(rim)
    # The emblem: four short rays round the empty notch at its middle (the notch itself, dark: the shard goes there).
    for k in range(4):
        a = math.pi / 2 * k + math.pi / 4
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0.322, -0.02 + 0.09 * math.cos(a), -0.02 + 0.09 * math.sin(a)))
        ray = bpy.context.active_object
        ray.scale = (0.01, 0.025, 0.07)
        ray.rotation_euler = (a, 0, 0)
        ray.data.materials.append(LIGHT)
        parts.append(ray)
    for p in parts:
        bpy.context.view_layer.objects.active = p
        p.select_set(True)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        p.select_set(False)
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = "shield_piece"
    world = obj.matrix_world.copy()
    obj.parent = arm_obj
    obj.parent_type = "BONE"
    obj.parent_bone = "forearm_L"
    obj.matrix_world = world


shield()

m["write"](OUT)
print(f"KNIGHT written: {OUT}")
