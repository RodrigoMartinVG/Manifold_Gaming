"""
THE FORGE'S WEAPONS (the forge's S3b, decision 0038: "las armas también tienen que tener muchos detalles cuidados"):
the hammer, the riveter and the scattergun; (S5) the double and the rotary; (S6) the launcher, and what it fires (the
rocket and the grenade, each its own node), made by this script, run by Blender without a screen (`npm run
art:firearms`), never by hand. It writes `games/forge/assets/firearms.glb`, and beside it `firearms.json`: each
weapon's box (across, up, along, m), its triangles, and its moving parts.

- Each weapon twice: as it lies on a rack (`<weapon>`), and as it is held in first person (`<weapon>_view`), the
  delver's gloved hands on it, where its grips are.
- Each weapon a node with its parts as children, the ones that move named (the view poses them from the weapon's
  state: `parts` in the forge's tools): the scattergun's `pump` slides back after a shot and its `shell` goes in at a
  reload; the hammer's `piston` draws back as it charges and its `head` strikes; the riveter's `bolt` kicks back with
  each rivet.
- Its frame: across x, up y, along +Z (glTF's), its muzzle (or its striking face) at its +Z end, centred on its box.
- Detailed as a held thing seen up close is: bevelled edges (each box's edges cut), bands, rivets, fittings, a gauge
  that glows, a grip wrapped. Its own materials: gunmetal, worn steel, brass, oiled wood, leather, rubber, a glow.

Built in Blender's frame (Z up, along the weapon Blender's −Y); the glTF exporter turns Blender's Z into glTF's Y and
−Y into +Z.
"""

import json
import math
import os
import sys

import bmesh
import bpy

# The Blender these bytes come from (stage 5.5d): another version may write other bytes for the same script,
# and `npm run art:check` compares them with the committed files. Bumped by hand, with every asset made again.
BLENDER = (4, 5)
if tuple(bpy.app.version[:2]) != BLENDER:
    sys.exit(f"{os.path.basename(__file__)}: made with Blender {BLENDER[0]}.{BLENDER[1]}, and this is {bpy.app.version_string}")

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "games/forge/assets/firearms.glb"

bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb(hex_color):
    c = [int(hex_color[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def material(name, hex_color, roughness, metallic=0.0, glow=None):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*srgb(hex_color), 1)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*srgb(hex_color), 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if glow:
        bsdf.inputs["Emission Color"].default_value = (*srgb(glow), 1)
        bsdf.inputs["Emission Strength"].default_value = 3.0
    return m


GUNMETAL = material("gunmetal", "2f3439", 0.38, 0.8)
STEEL = material("steel", "7a8088", 0.32, 0.9)
WORN = material("worn_steel", "5a5f63", 0.55, 0.7)
BRASS = material("brass", "b08a3e", 0.3, 0.9)
WOOD = material("oiled_wood", "6a3f22", 0.45)
LEATHER = material("leather", "3e2a1c", 0.8)
RUBBER = material("rubber", "1c1c1e", 0.9)
GLOVE = material("glove", "4a3a2a", 0.85)
CUFF = material("cuff", "2e3a3a", 0.8)
GLOW = material("gauge_glow", "ffb347", 0.4, 0.0, glow="ffa030")
SHELL = material("shell_red", "8a2a20", 0.6)


def at(across, up, along):
    """A point in a weapon's frame (across, up, along its +Z as glTF has it) in Blender's (x, −y, z)."""
    return (across, -along, up)


def bevelled(obj, width):
    """Its edges cut (a bevel of `width`, one segment): what catches the light along a machined edge."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=width, segments=1, affect="EDGES", profile=0.5)
    bm.to_mesh(obj.data)
    bm.free()
    return obj


def box(size, center, mat, bevel=0.004):
    """A box `size` (across, up, along) at `center`, its edges bevelled."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=at(*center))
    obj = bpy.context.active_object
    obj.scale = (size[0], size[2], size[1])
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        bevelled(obj, min(bevel, min(size) / 3))
    obj.data.materials.append(mat)
    return obj


def tube(radius, length, center, mat, vertices=16, radius_end=None, axis="along"):
    """A cylinder `length` long at `center`, along the weapon (or `up`, or `across`); a cone if it narrows."""
    if radius_end is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=length, location=at(*center))
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=radius_end, radius2=radius, depth=length, location=at(*center))
    obj = bpy.context.active_object
    obj.rotation_euler = {"along": (math.pi / 2, 0, 0), "up": (0, 0, 0), "across": (0, math.pi / 2, 0)}[axis]
    bpy.ops.object.transform_apply(rotation=True)
    obj.data.materials.append(mat)
    return obj


def ring(radius, thickness, center, mat, axis="along"):
    """A band round something (a torus), at `center`."""
    bpy.ops.mesh.primitive_torus_add(major_radius=radius, minor_radius=thickness, major_segments=20, minor_segments=6, location=at(*center))
    obj = bpy.context.active_object
    obj.rotation_euler = {"along": (math.pi / 2, 0, 0), "up": (0, 0, 0), "across": (0, math.pi / 2, 0)}[axis]
    bpy.ops.object.transform_apply(rotation=True)
    obj.data.materials.append(mat)
    return obj


def rivets(points, mat, radius=0.005):
    """A row of rivet heads (small half spheres) at these points, facing up or out."""
    out = []
    for p in points:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=4, radius=radius, location=at(*p))
        o = bpy.context.active_object
        o.data.materials.append(mat)
        out.append(o)
    return out


def joined(name, objects):
    """Several objects as one, named `name`, triangulated by a fixed rule (the same file on every run)."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(objects) > 1:
        bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = name
    obj.data.name = name
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method="FIXED", ngon_method="EAR_CLIP")
    # Its corners and its triangles in an order of their own places (the join's order is not the same on every run).
    # (bmesh sorts by a number: each one's rank in the order of its tuple.)
    key = lambda v: (round(v.co.z, 5), round(v.co.y, 5), round(v.co.x, 5))
    bm.verts.ensure_lookup_table()
    vrank = {v.index: k for k, v in enumerate(sorted(bm.verts, key=key))}
    bm.verts.sort(key=lambda v: vrank[v.index])
    bm.verts.index_update()
    bm.faces.ensure_lookup_table()
    fkey = lambda f: tuple(sorted(key(v) for v in f.verts)) + (f.material_index,)
    frank = {f.index: k for k, f in enumerate(sorted(bm.faces, key=fkey))}
    bm.faces.sort(key=lambda f: frank[f.index])
    bm.to_mesh(obj.data)
    bm.free()
    return obj


def part(name, objects, pivot, parent):
    """A moving part: joined, its origin at `pivot` (what it slides along or turns about), a child of `parent`."""
    obj = joined(name, objects)
    bpy.context.scene.cursor.location = at(*pivot)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    obj.parent = parent
    return obj


def glove(grip, side, mat_glove=GLOVE, mat_cuff=CUFF):
    """A gloved hand closed round a grip at `grip` (across, up, along): its palm, its knuckles, its thumb, its cuff."""
    x, y, z = grip
    s = 1 if side == "R" else -1
    parts = [
        box((0.045, 0.085, 0.07), (x + s * 0.02, y - 0.01, z), mat_glove, 0.012),
        box((0.03, 0.03, 0.075), (x - s * 0.01, y + 0.03, z), mat_glove, 0.01),
        box((0.02, 0.02, 0.045), (x - s * 0.022, y + 0.005, z + 0.03), mat_glove, 0.006),
        tube(0.035, 0.07, (x + s * 0.03, y - 0.06, z - 0.07), mat_cuff, vertices=12),
    ]
    for k in range(4):
        parts.append(box((0.016, 0.018, 0.016), (x - s * 0.018, y + 0.03 - k * 0.022, z + 0.035), mat_glove, 0.004))
    return parts


made = {}


def weapon(name, size, body_parts, moving, grips, frame_name=None):
    """A weapon's two nodes: as it lies (`name`) and as it is held (`name_view`, with its gloves), each its parts below it."""
    out = {}
    for view in (False, True):
        node_name = f"{name}_view" if view else name
        objs = [o.copy() for o in body_parts]
        for o in objs:
            o.data = o.data.copy()
            bpy.context.collection.objects.link(o)
        if view:
            for g, side in grips:
                objs += glove(g, side)
        root = joined(node_name, objs)
        for pname, (pobjs, pivot) in moving.items():
            copies = [o.copy() for o in pobjs]
            for o in copies:
                o.data = o.data.copy()
                bpy.context.collection.objects.link(o)
            part(f"{node_name}_{pname}", copies, pivot, root)
        out[node_name] = root
    for o in body_parts + [o for objs, _ in moving.values() for o in objs]:
        bpy.data.objects.remove(o, do_unlink=True)
    triangles = sum(len(o.data.polygons) for o in bpy.data.objects if o.name.startswith(name))
    made[name] = {"size": list(size), "triangles": triangles, "parts": sorted(moving.keys())}
    return out


# ---------------------------------------------------------------- the hammer: a pneumatic hammer, long, heavy-headed

L = 0.95  # along
hammer_body = [
    # The haft: steel, its grip wrapped in leather (bands of it), a pommel.
    tube(0.017, 0.62, (0, 0, -0.14), STEEL, 12),
    *[tube(0.021, 0.035, (0, 0, -0.42 + k * 0.04), LEATHER, 12) for k in range(6)],
    tube(0.026, 0.03, (0, 0, -0.465), BRASS, 12),
    # The piston's housing, near the head: a cylinder, its bands, its gauge (glowing), a hose down to the haft.
    tube(0.038, 0.2, (0, 0, 0.2), WORN, 18),
    ring(0.039, 0.006, (0, 0, 0.12), BRASS),
    ring(0.039, 0.006, (0, 0, 0.28), BRASS),
    tube(0.018, 0.012, (0.04, 0.0, 0.2), BRASS, 14, axis="across"),
    tube(0.014, 0.004, (0.047, 0.0, 0.2), GLOW, 14, axis="across"),
    tube(0.008, 0.26, (-0.03, -0.03, 0.02), RUBBER, 8),
    *rivets([(0.0, 0.039, 0.16 + k * 0.03) for k in range(4)], BRASS, 0.004),
]
hammer_moving = {
    # The head: a block with its striking face and a spike behind; turned forward as it strikes.
    "head": (
        [
            box((0.11, 0.13, 0.17), (0, 0, 0.385), GUNMETAL, 0.01),
            box((0.12, 0.14, 0.02), (0, 0, 0.47), STEEL, 0.004),
            tube(0.02, 0.05, (0, 0.08, 0.38), WORN, 8, radius_end=0.003, axis="up"),
        ],
        (0, 0, 0.3),
    ),
    # The piston: a rod into the housing, drawn back as it charges.
    "piston": ([tube(0.012, 0.16, (0, 0, 0.14), STEEL, 10)], (0, 0, 0.14)),
}
weapon("hammer", (0.14, 0.19, L), hammer_body, hammer_moving, [((0.0, -0.02, -0.4), "R"), ((0.0, -0.02, -0.12), "L")])

# ---------------------------------------------------------------- the riveter: a pistol of the guild, its rivets on top

riveter_body = [
    box((0.05, 0.07, 0.24), (0, 0.02, 0.02), GUNMETAL, 0.006),
    tube(0.014, 0.16, (0, 0.03, 0.2), STEEL, 14),
    tube(0.02, 0.04, (0, 0.03, 0.26), WORN, 14),
    box((0.042, 0.11, 0.05), (0, -0.07, -0.06), RUBBER, 0.012),
    box((0.008, 0.035, 0.06), (0, -0.04, 0.03), GUNMETAL, 0.002),
    tube(0.022, 0.09, (0, 0.04, -0.13), BRASS, 14),
    ring(0.023, 0.004, (0, 0.04, -0.1), WORN),
    # Its rivets: a clip on top, the heads showing in a row.
    box((0.022, 0.03, 0.1), (0, 0.07, 0.0), WORN, 0.004),
    *rivets([(0.0, 0.088, -0.035 + k * 0.018) for k in range(5)], BRASS, 0.006),
    *rivets([(0.026, 0.03, -0.08 + k * 0.04) for k in range(4)], STEEL, 0.004),
]
riveter_moving = {"bolt": ([box((0.03, 0.025, 0.07), (0, 0.035, -0.05), STEEL, 0.004)], (0, 0.035, -0.05))}
weapon("riveter", (0.07, 0.2, 0.42), riveter_body, riveter_moving, [((0.0, -0.07, -0.06), "R"), ((0.0, -0.06, -0.03), "L")])

# ---------------------------------------------------------------- the scattergun: a pump gun, its shells at its side

scatter_body = [
    tube(0.016, 0.62, (0, 0.035, 0.16), STEEL, 16),
    tube(0.013, 0.5, (0, 0.0, 0.1), WORN, 14),
    box((0.05, 0.08, 0.2), (0, 0.015, -0.18), GUNMETAL, 0.006),
    box((0.03, 0.025, 0.06), (0.026, 0.03, -0.17), STEEL, 0.003),
    box((0.006, 0.01, 0.012), (0, 0.055, 0.46), BRASS, 0.001),
    # The stock: oiled wood, its grip, its pad.
    box((0.04, 0.06, 0.12), (0, -0.02, -0.33), WOOD, 0.01),
    box((0.045, 0.11, 0.16), (0, -0.04, -0.45), WOOD, 0.012),
    box((0.047, 0.115, 0.02), (0, -0.04, -0.535), RUBBER, 0.005),
    # The shells it carries: five in a holder on its side.
    box((0.012, 0.05, 0.11), (0.03, 0.015, -0.2), LEATHER, 0.003),
    *[tube(0.009, 0.04, (0.04, 0.015, -0.24 + k * 0.02), SHELL, 10, axis="up") for k in range(5)],
    *[tube(0.0095, 0.008, (0.04, -0.008, -0.24 + k * 0.02), BRASS, 10, axis="up") for k in range(5)],
]
scatter_moving = {
    # The pump: wood with its grooves, round the magazine tube; slid back after a shot.
    "pump": (
        [tube(0.024, 0.14, (0, 0.0, 0.12), WOOD, 16)] + [ring(0.025, 0.003, (0, 0.0, 0.07 + k * 0.025), RUBBER) for k in range(4)],
        (0, 0.0, 0.12),
    ),
    # A shell, at the loading gate under the receiver: pushed in at a reload.
    "shell": ([tube(0.009, 0.05, (0, -0.035, -0.14), SHELL, 10), tube(0.0095, 0.01, (0, -0.035, -0.17), BRASS, 10)], (0, -0.035, -0.14)),
}
weapon("scattergun", (0.09, 0.2, 1.1), scatter_body, scatter_moving, [((0.0, -0.05, -0.33), "R"), ((0.0, -0.03, 0.12), "L")])

# ---------------------------------------------------------------- (S5) the double: two barrels side by side, broken open

double_body = [
    # The receiver and its breech face; the stock of oiled wood, its grip and its pad; a brass plate on its side.
    box((0.07, 0.07, 0.14), (0, 0.0, -0.15), GUNMETAL, 0.008),
    box((0.072, 0.02, 0.02), (0, 0.04, -0.09), STEEL, 0.003),
    box((0.05, 0.065, 0.12), (0, -0.025, -0.27), WOOD, 0.01),
    box((0.055, 0.12, 0.18), (0, -0.045, -0.41), WOOD, 0.012),
    box((0.057, 0.125, 0.02), (0, -0.045, -0.505), RUBBER, 0.005),
    box((0.004, 0.035, 0.07), (0.037, 0.0, -0.15), BRASS, 0.002),
    # Its two hammers, cocked, over the breech; the trigger guard.
    *[box((0.012, 0.03, 0.02), (x, 0.05, -0.2), STEEL, 0.003) for x in (-0.018, 0.018)],
    box((0.01, 0.03, 0.06), (0, -0.05, -0.17), GUNMETAL, 0.003),
]
double_moving = {
    # The barrels, the rib between them and the forend under them: turned down about the hinge as it is broken open.
    "barrels": (
        [tube(0.016, 0.6, (x, 0.012, 0.22), STEEL, 14) for x in (-0.017, 0.017)]
        + [ring(0.0165, 0.003, (x, 0.012, 0.515), WORN) for x in (-0.017, 0.017)]
        + [
            box((0.006, 0.01, 0.58), (0, 0.032, 0.22), WORN, 0.002),
            box((0.05, 0.035, 0.2), (0, -0.018, 0.02), WOOD, 0.01),
            box((0.006, 0.01, 0.012), (0, 0.04, 0.5), BRASS, 0.001),
        ],
        (0, -0.01, -0.09),
    ),
    # The two shells in the breech, seen when it is broken open (and pushed in at a reload).
    "shells": (
        [tube(0.0095, 0.012, (x, 0.012, -0.086), BRASS, 10) for x in (-0.017, 0.017)],
        (0, 0.012, -0.086),
    ),
}
weapon("double", (0.08, 0.2, 1.02), double_body, double_moving, [((0.0, -0.06, -0.3), "R"), ((0.0, -0.035, 0.03), "L")])

# ---------------------------------------------------------------- (S5) the rotary: six barrels round an axis, spun

rotary_body = [
    # Its motor's drum behind the barrels, its housing, a fan of cooling fins, the box of rivets at its side.
    tube(0.055, 0.16, (0, 0.0, -0.08), GUNMETAL, 20),
    *[ring(0.057, 0.005, (0, 0.0, -0.14 + k * 0.03), WORN) for k in range(5)],
    box((0.09, 0.1, 0.18), (0, 0.0, -0.26), GUNMETAL, 0.01),
    box((0.06, 0.09, 0.14), (0.075, -0.03, -0.2), WORN, 0.008),
    *rivets([(0.106, -0.03 + 0.03 * j, -0.25 + 0.03 * k) for j in range(2) for k in range(4)], BRASS, 0.005),
    # A feed of rivets from the box into the housing.
    box((0.03, 0.02, 0.06), (0.045, 0.02, -0.17), BRASS, 0.004),
    # Its rear grip, its carrying handle over it, a glowing gauge of its heat.
    box((0.035, 0.11, 0.045), (0, -0.09, -0.3), RUBBER, 0.01),
    box((0.02, 0.02, 0.2), (0, 0.1, -0.14), STEEL, 0.004),
    *[box((0.02, 0.06, 0.02), (0, 0.07, z), STEEL, 0.004) for z in (-0.23, -0.05)],
    tube(0.02, 0.012, (-0.05, 0.03, -0.26), BRASS, 14, axis="across"),
    tube(0.015, 0.004, (-0.057, 0.03, -0.26), GLOW, 14, axis="across"),
    # The front handle under it.
    box((0.03, 0.1, 0.035), (0, -0.09, 0.0), RUBBER, 0.01),
]
rotary_moving = {
    # The six barrels and their two clamps, about the axis: rolled as it spins.
    "barrels": (
        [tube(0.011, 0.5, (0.032 * math.cos(k * math.pi / 3), 0.032 * math.sin(k * math.pi / 3), 0.24), STEEL, 10) for k in range(6)]
        + [tube(0.05, 0.02, (0, 0, z), WORN, 18) for z in (0.12, 0.42)]
        + [tube(0.012, 0.52, (0, 0, 0.24), GUNMETAL, 8)],
        (0, 0, 0.24),
    ),
}
weapon("rotary", (0.14, 0.23, 0.9), rotary_body, rotary_moving, [((0.0, -0.1, -0.3), "R"), ((0.0, -0.1, 0.0), "L")])

# ---------------------------------------------------------------- (S6) the launcher: a tube on the shoulder, a rocket in it

ROCKET_RED = material("rocket_red", "7a2a1e", 0.5, 0.3)
launcher_body = [
    # The tube: worn steel, bands of brass along it, a flared mouth ahead and a flared vent behind (its back blast).
    tube(0.055, 0.78, (0, 0.03, 0.04), WORN, 20),
    *[ring(0.057, 0.006, (0, 0.03, -0.26 + k * 0.17), BRASS) for k in range(4)],
    tube(0.07, 0.05, (0, 0.03, 0.44), GUNMETAL, 20, radius_end=0.062),
    tube(0.058, 0.004, (0, 0.03, 0.466), RUBBER, 20),
    tube(0.058, 0.07, (0, 0.03, -0.38), GUNMETAL, 20, radius_end=0.07),
    ring(0.071, 0.006, (0, 0.03, -0.415), STEEL),
    # Its breech block over the grip, and the lever that opens it; a gauge of its pressure, glowing.
    box((0.08, 0.06, 0.14), (0, -0.03, -0.1), GUNMETAL, 0.008),
    box((0.012, 0.012, 0.09), (0.045, -0.02, -0.1), STEEL, 0.003),
    tube(0.02, 0.012, (-0.058, 0.03, -0.17), BRASS, 14, axis="across"),
    tube(0.015, 0.004, (-0.066, 0.03, -0.17), GLOW, 14, axis="across"),
    # The pistol grip and its trigger guard; the front grip; a pad for the shoulder.
    box((0.04, 0.11, 0.05), (0, -0.1, -0.12), RUBBER, 0.012),
    box((0.01, 0.035, 0.06), (0, -0.07, -0.07), GUNMETAL, 0.003),
    box((0.035, 0.1, 0.04), (0, -0.09, 0.18), RUBBER, 0.01),
    box((0.06, 0.05, 0.12), (0, 0.06, -0.33), LEATHER, 0.012),
    # Its sight: a frame of two posts and a ring, up on the tube.
    box((0.008, 0.05, 0.008), (0, 0.105, 0.3), STEEL, 0.002),
    box((0.008, 0.05, 0.008), (0, 0.105, -0.05), STEEL, 0.002),
    ring(0.016, 0.003, (0, 0.135, -0.05), BRASS),
    *rivets([(0.056, 0.03, -0.2 + k * 0.1) for k in range(5)], BRASS, 0.005),
]
launcher_moving = {
    # The rocket's nose at the tube's mouth: drawn back into it after a shot, and forward as the next is loaded.
    "rocket": (
        [
            tube(0.004, 0.06, (0, 0.03, 0.47), ROCKET_RED, 14, radius_end=0.034),
            ring(0.035, 0.004, (0, 0.03, 0.442), BRASS),
        ],
        (0, 0.03, 0.44),
    ),
}
weapon("launcher", (0.14, 0.22, 0.95), launcher_body, launcher_moving, [((0.0, -0.1, -0.12), "R"), ((0.0, -0.09, 0.18), "L")])

# ---------------------------------------------------------------- (S6) what the launcher fires: the rocket, the grenade

# Each its own node, centred, its nose at −Z (its way: glTF's −Z is the engine's ahead), as the arms draw what flies.
rocket = joined(
    "rocket",
    [
        tube(0.034, 0.2, (0, 0, 0.02), ROCKET_RED, 14),
        tube(0.034, 0.08, (0, 0, -0.12), STEEL, 14, radius_end=0.004),
        ring(0.035, 0.004, (0, 0, -0.08), BRASS),
        tube(0.03, 0.03, (0, 0, 0.135), GUNMETAL, 12, radius_end=0.022),
        tube(0.02, 0.01, (0, 0, 0.152), GLOW, 12),
        # Its four fins, out from its tail.
        *[box((0.05, 0.004, 0.06), (0.055 * s, 0, 0.1), GUNMETAL, 0.001) for s in (-1, 1)],
        *[box((0.004, 0.05, 0.06), (0, 0.055 * s, 0.1), GUNMETAL, 0.001) for s in (-1, 1)],
    ],
)
grenade = joined(
    "grenade",
    [
        tube(0.045, 0.1, (0, 0, 0), WORN, 16),
        *[ring(0.047, 0.005, (0, 0, -0.03 + k * 0.03), GUNMETAL) for k in range(3)],
        tube(0.045, 0.02, (0, 0, -0.06), STEEL, 16, radius_end=0.03),
        tube(0.03, 0.02, (0, 0, 0.06), STEEL, 16, radius_end=0.045),
        tube(0.012, 0.012, (0, 0, -0.076), GLOW, 10),
    ],
)
made_projectiles = {
    name: {"triangles": len(obj.data.polygons)} for name, obj in (("rocket", rocket), ("grenade", grenade))
}

os.makedirs(os.path.dirname(OUT), exist_ok=True)
# (No picture coordinates: the weapons have no pictures, and the bevel leaves them as it happens to, other on each run.)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_apply=True, export_yup=True, export_texcoords=False)
with open(os.path.join(os.path.dirname(OUT), "firearms.json"), "w") as f:
    json.dump({"weapons": made, "projectiles": made_projectiles}, f, indent=2, sort_keys=True)
    f.write("\n")
print(f"{OUT}: {', '.join(made)}")
