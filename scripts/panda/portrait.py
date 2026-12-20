"""Build the editable red panda head in Blender 5 and bake the subdivision surfaces.

Run from the repository root in a fresh factory scene. The script replaces only
its own collection, never the current file. Coordinates below are in millimetres,
Y up, facing -Z, matching the rider's local head frame.
"""

import json
import sys
from math import cos, sin, pi
from pathlib import Path
import bpy
import bmesh
from mathutils import Matrix, Vector


NAME = "OM • Portrait cages"
FUR, COPPER, RUSSET = "#fa6926", "#dc4319", "#aa331d"
CREAM, VANILLA, DARK = "#fff0c6", "#fffae4", "#4a1b1a"
SURFACE = next(x.identifier for x in bpy.types.Modifier.bl_rna.properties["type"].enum_items
               if x.identifier == "SUBSURF")


def pigment(code):
    name = "OM clay " + code
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name)
    shader = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    def linear(c):
        c /= 255
        return c / 12.92 if c < .04045 else ((c + .055) / 1.055) ** 2.4
    color = [linear(int(code[i:i+2], 16)) for i in (1, 3, 5)] + [1]
    shader.inputs["Base Color"].default_value = mat.diffuse_color = color
    shader.inputs["Roughness"].default_value = .73
    return mat


def cage(group, name, rings, palette, rim, mirror=False):
    """Create a closed quad cage with independent paint bands and a live modifier."""
    if len(rings) != len(palette) + 1:
        raise ValueError(name)
    n = len(rings[0])
    coords = [(-x / 1000, z / 1000, y / 1000) for loop in rings for x, y, z in loop]
    faces = []
    for j in range(len(rings) - 1):
        for i in range(n):
            a = n * j + i
            b = n * j + (i+1) % n
            faces.append((a, b, b+n, a+n))
    faces += [tuple(reversed(range(n))), tuple(range(len(coords)-n, len(coords)))]
    data = bpy.data.meshes.new(name)
    data.from_pydata(coords, [], faces)
    data.update()
    unique = list(dict.fromkeys(palette))
    for tint in unique:
        data.materials.append(pigment(tint))
    for f in data.polygons:
        band = f.index // n if f.index < len(faces)-2 else (0 if f.index == len(faces)-2 else -1)
        f.material_index = unique.index(palette[band])
        f.use_smooth = True
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    assert all(e.is_manifold for e in bm.edges)
    bm.to_mesh(data)
    bm.free()
    obj = bpy.data.objects.new(name, data)
    group.objects.link(obj)
    obj["rim_mm"] = rim
    obj["symmetric_pair"] = mirror
    subd = obj.modifiers.new("Round silhouette", SURFACE)
    subd.levels = subd.render_levels = 1
    if mirror:
        other = obj.copy()
        other.name = name + " R"
        group.objects.link(other)
        other.scale.x = -1
        other["mirrored_instance"] = True
    return obj


def build():
    old = bpy.data.collections.get(NAME)
    if old:
        if old.get("om_sculpt") != 1:
            raise RuntimeError("Collection name in use")
        for obj in list(old.objects):
            if obj.get("rim_mm") is not None:
                data = obj.data
                bpy.data.objects.remove(obj, do_unlink=True)
                if data.users == 0:
                    bpy.data.meshes.remove(data)
        bpy.data.collections.remove(old)
    group = bpy.data.collections.new(NAME)
    group["om_sculpt"] = 1
    bpy.context.scene.collection.children.link(group)
    # The muzzle is part of the same surface as the cheeks. The cream boundary
    # follows the dip below each eye and rises again under the outer cheek.
    sections = [
        # height, half width, front, back, snout depth, edge shaping
        (-224, 86, 152, 48, 42, 0),
        (-211, 186, 218, 131, 79, 0),
        (-181, 248, 235, 196, 97, 0),
        (-142, 297, 243, 238, 99, .27),
        (-85, 325, 252, 263, 70, 1),
        (-29, 318, 257, 274, 9, .38),
        (50, 299, 250, 256, 0, .1),
        (119, 270, 226, 228, 0, 0),
        (195, 204, 170, 181, 0, 0),
        (231, 107, 92, 104, 0, 0),
        (239, 35, 34, 33, 0, 0),
    ]
    angles = [0, 11, 22, 34, 47, 62, 77, 90, 109, 133, 157, 180]
    edge = [41, 27, -8, 3, 53, 71, 6, -28, -85, -88, -93, -97]
    rings = []
    for h, w, front, back, nose, shape in sections:
        ring = []
        for degrees, dip in zip(angles, edge):
            a = degrees * pi/180
            f = cos(a)
            x = w * sin(a)
            z = -f * (front if f > 0 else back) - nose * max(f, 0) ** 13
            ring.append((x, h + dip * shape, z))
        rings.append(ring + [(-x, y, z) for x, y, z in reversed(ring[1:-1])])
    shell = cage(group, "01 • Crown and muzzle", rings,
                 [CREAM]*4 + ["#ef5821"] + [FUR]*5, 4.4)

    # Rounded triangular pinna with a rolled milk rim and recessed russet bowl.
    perimeter = [(-106,-46),(-93,22),(-53,81),(12,133),(49,146),
                 (79,130),(99,63),(105,-13),(80,-95),(35,-107),(-34,-92)]
    ear = []
    for scale, depth in [(.32,84),(.87,66),(1.06,23),(1.045,-23),
                         (1,-52),(.74,-76),(.63,-69),(.54,-43),(.23,-39)]:
        ear.append([(204+x*scale*1.11,163+h*scale,depth+x*.084+h*.08) for x,h in perimeter])
    cage(group, "02 • Rolled ear", ear, [RUSSET,DARK,DARK,DARK,CREAM,CREAM,DARK,"#bb4126"], 4, True)

    def tuft(name, points, tint, pair, vertical=False, rim=1.8):
        loops = []
        for x,y,z,w,d in points:
            loop = []
            for i in range(6):
                a = pi*i/3
                r = cos(a)*w
                loop.append((x+r,y,z+sin(a)*d) if vertical else (x,y+r,z+sin(a)*d))
            loops.append(loop)
        cage(group, name, loops, [tint]*(len(loops)-1), rim, pair)

    # Asymmetric forelock, swept back from the brow.
    tuft("03 • Crest", [(-40,186,-112,45,45),(-22,224,-112,55,46),
         (5,254,-115,39,30),(8,269,-116,15,14),(-3,286,-120,1,1)], FUR, False, True)
    tuft("04 • Fringe", [(-6,200,-134,29,24),(31,219,-132,29,29),
         (77,213,-119,13,19),(102,209,-113,1,1)], FUR, False)
    tuft("05 • Cowlick", [(-10,181,-152,17,15),(20,190,-165,32,24),
         (60,183,-164,14,17),(92,158,-173,1,1)], FUR, False)
    for i in range(3):
        h = 12 - 45*i
        end = [358,371,341][i]
        tuft(f"06 • Ruff {i}", [(217,h,16,62,87),(282,h-8,15,53,82),
             (315,h-28,26,31,55),(end-10,h-45,45,9,20),(end,h-42,52,1,1)],
             FUR if i == 0 else COPPER, True)
    # Shape all three whisker tips in the outline of one convex cheek pad.
    cheek = [(134,-128),(156,-87),(191,-36),(235,-11),(280,-17),(338,-29),
             (284,-51),(336,-67),(281,-96),(312,-132),(260,-123),(272,-151),
             (229,-161),(165,-158)]
    rings = []
    # Relax the ridges into the cream fur near the eye. Keep the outer
    # notches in silhouette while rounding the cheek closer to the muzzle.
    for size, depth, relief in [(.36,-59,0),(.94,-78,.42),(1.025,-123,1),
                               (1,-146,1),(.82,-176,.39),(.46,-197,0),(.19,-204,0)]:
        ring = []
        for i, (x,y) in enumerate(cheek):
            a, b = cheek[i-1], cheek[(i+1) % len(cheek)]
            x = x*relief + (a[0]+x+b[0])*(1-relief)/3
            ring.append((215+(x-215)*size, -89+(y+89)*size,
                         depth+size*((x-215)*.61-(y+89)*.026)))
        rings.append(ring)
    cage(group, "07 • Cheek sweep", rings, [CREAM]*6, 1.1, True)
    bpy.context.view_layer.update()
    return group, shell


def bake(group, path):
    """Write ordinary indexed meshes. Symmetric pieces need just one half on disk."""
    data = []
    deps = bpy.context.evaluated_depsgraph_get()
    for obj in sorted(group.objects, key=lambda o: o.name):
        if obj.get("mirrored_instance"):
            continue
        if obj.get("rim_mm") is None:
            continue
        if obj.matrix_world != Matrix.Identity(4):
            raise ValueError(f"Apply object transforms before baking {obj.name}")
        evaluated = obj.evaluated_get(deps)
        mesh = evaluated.to_mesh()
        mesh.calc_loop_triangles()
        positions = [round(a * 10000) for v in mesh.vertices for a in (-v.co.x, v.co.z, v.co.y)]
        faces = {m.name[-7:]: [] for m in mesh.materials}
        if any(len(c) != 7 or c[0] != "#" for c in faces):
            raise ValueError("Use material names ending in #rrggbb")
        for tri in mesh.loop_triangles:
            faces[mesh.materials[tri.material_index].name[-7:]].extend(tri.vertices)
        evaluated.to_mesh_clear()
        data.append(dict(rim=obj["rim_mm"], pair=obj["symmetric_pair"], xyz=positions, faces=faces))
    header = """// Blender control cages and paint bands in scripts/panda/portrait.py. Units are tenths of a millimetre.
type Sculpt = { rim: number; pair: boolean; xyz: number[]; faces: Record<string, number[]> }
export const portraitMeshes: Sculpt[] = [
"""
    content = header + "".join("  " + json.dumps(m, separators=(",", ":")) + ",\n" for m in data) + "]\n"
    if not data or len(content) > 192*1024:
        raise ValueError("Check the collection and subdivision levels")
    path.write_text(content, encoding="utf-8", newline="\n")
    print(len(data), "baked shapes,", len(content), "bytes")


def save_workshop(root, group, shell):
    if bpy.data.filepath:
        raise RuntimeError("Save the current scene separately. This workflow requires a fresh file.")
    scene = bpy.context.scene
    for obj in scene.objects:
        obj.select_set(False)
        if obj.name not in group.objects:
            obj.hide_set(True)
    shell.select_set(True)
    bpy.context.view_layer.objects.active = shell
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type != "VIEW_3D":
                continue
            view = area.spaces.active
            view.shading.color_type = next(i.identifier for i in
                view.shading.bl_rna.properties["color_type"].enum_items if i.identifier == "MATERIAL")
            view.overlay.show_overlays = False
            view.region_3d.view_rotation = Vector((-.38,1,-.13)).to_track_quat("-Z", "Y")
            view.region_3d.view_distance = 1.28
            view.region_3d.view_location = (0, 0, .045)
    out = root / ".dream-loop/studio"
    out.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "Panda-head-cages.blend"), compress=True, copy=True)


def run(root):
    if "--bake-edits" in sys.argv:
        group = bpy.data.collections[NAME]
        if group.get("om_sculpt") != 1 or not group.objects.get("01 • Crown and muzzle"):
            raise ValueError("Expected the panda control cages")
    else:
        group, shell = build()
        save_workshop(root, group, shell)
    bake(group, root / "modules/vehicles/skateboard/portraitMeshes.ts")


if __name__ == "__main__":
    run(Path(__file__).resolve().parents[2])
