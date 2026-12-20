"""Build the editable playback scene in an isolated Blender 5.0 background process."""

import json
import sys
from math import cos, pi, sin
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

OUT = Path(__file__).resolve().parents[2] / ".dream-loop" / "studio"
NAME = "Open-Mechanics-Panda"


def triples(data):
    return zip(data[::3], data[1::3], data[2::3])


def z_up(x, y, z):
    return x, -z, y


def create(name, data, collection):
    obj = bpy.data.objects.new(name, data)
    collection.objects.link(obj)
    return obj


def paint(name, color=None, *, roughness=0.77):
    material = bpy.data.materials.new(name)
    tree = material.node_tree
    bsdf = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Specular IOR Level"].default_value = 0.2
    if color is None:
        vertex = tree.nodes.new("ShaderNodeVertexColor")
        vertex.layer_name = "Pigment"
        vertex.location.x = bsdf.location.x - 300
        tree.links.new(vertex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        material.diffuse_color = (*color, 1)
        bsdf.inputs["Base Color"].default_value = (*color, 1)
    material.use_backface_culling = True
    return material


def geometry(name, part, colors, ink):
    mesh = bpy.data.meshes.new(name)
    outline = part["outline"]
    sign = -1 if outline else 1
    # Blender culls the opposite face of the game's inverted-hull stroke.
    faces = [(a, c, b) if outline else (a, b, c) for a, b, c in triples(part["indices"])]
    mesh.from_pydata([z_up(*p) for p in triples(part["position"])], [], faces, shade_flat=False)
    mesh.update()
    normals = [(x * sign, -z * sign, y * sign) for x, y, z in triples(part["normal"])]
    mesh.normals_split_custom_set_from_vertices(normals)
    mesh.materials.append(ink if outline else colors)
    if not outline:
        attr = mesh.color_attributes.new("Pigment", "FLOAT_COLOR", "POINT")
        attr.data.foreach_set("color", [f for rgb in triples(part["color"]) for f in (*rgb, 1)])
    return mesh


def assemble(scene, parts):
    cast = bpy.data.collections.new("01    Panda  /  motion")
    scene.collection.children.link(cast)
    pigment = paint("Panda • vertex paint")
    border = next(p["mesh"]["color"] for p in parts if p.get("mesh", {}).get("outline"))
    ink = paint("Panda • ink", border)
    result = []
    for i, part in enumerate(parts):
        parent = result[part["parent"]] if part["parent"] >= 0 else None
        mesh = part.get("mesh")
        label = "Head" if part["name"] == "Helmet" else part["name"]
        if mesh:
            label = parent.name.split(" ", 1)[-1] + (" • outline" if mesh["outline"] else " • color")
        name = f"{i:02} {label}"
        data = geometry(name, mesh, pigment, ink) if mesh else None
        obj = create(name, data, cast)
        obj.parent = parent
        obj.rotation_mode = "QUATERNION"
        if not data:
            obj.empty_display_size = 0.05
        elif mesh["outline"]:
            obj.visible_shadow = False
        result.append(obj)
    return result


def animate(scene, parts, frames, objects):
    # Keep the hierarchy editable. The first board contact becomes the clip origin.
    basis = Matrix.Rotation(pi / 2, 4, "X")
    inverse = basis.inverted()
    start = Vector(z_up(*frames[0]["path"]))
    previous = {}
    for frame, sample in enumerate(frames, 1):
        if frame == 1 or sample["phase"] != frames[frame - 2]["phase"]:
            scene.timeline_markers.new(sample["phase"].title(), frame=frame)
        world = []
        for i, raw in enumerate(sample["world"]):
            # Three stores a matrix column first.
            m = basis @ Matrix([raw[j : j + 4] for j in range(0, 16, 4)]).transposed() @ inverse
            m.translation -= start
            world.append(m)
            parent = parts[i]["parent"]
            if parent >= 0:
                m = world[parent].inverted() @ m
            obj = objects[i]
            p, q, scale = m.decompose()
            if i in previous and previous[i].dot(q) < 0:
                q.negate()
            previous[i] = q
            obj.location, obj.rotation_quaternion, obj.scale = p, q, scale
            for prop in ("location", "rotation_quaternion", "scale"):
                obj.keyframe_insert(data_path=prop, frame=frame)
    # Keep only varying curves. The underlying value is already on the object.
    for obj in objects:
        action = obj.animation_data.action
        bag = action.layers[0].strips[0].channelbag(obj.animation_data.action_slot)
        for curve in list(bag.fcurves):
            points = curve.keyframe_points
            if all(abs(key.co.y - points[0].co.y) < 1e-6 for key in points):
                bag.fcurves.remove(curve)
            else:
                for point in points:
                    point.interpolation = "LINEAR"
        if not bag.fcurves:
            obj.animation_data_clear()
            bpy.data.actions.remove(action)


def export_clip(objects):
    for obj in objects:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT / (NAME + ".glb")),
        use_selection=True,
        export_vertex_color="ACTIVE",
        export_animation_mode="SCENE",
        export_anim_scene_split_object=False,
        export_anim_slide_to_zero=True,
        export_frame_range=True,
        export_force_sampling=True,
        export_optimize_animation_size=True,
        export_current_frame=False,
    )
    for obj in objects:
        obj.select_set(False)


def studio(scene, frames):
    stage = bpy.data.collections.new("02    Studio  /  Blender only")
    scene.collection.children.link(stage)
    cam = create("Tracking camera", bpy.data.cameras.new("Portrait 45"), stage)
    cam.data.lens = 45
    scene.camera = cam
    direction = Vector((-3.85, 2.03, 0.38))
    cam.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
    start = Vector(z_up(*frames[0]["path"]))
    for n, sample in enumerate(frames, 1):
        p = Vector(z_up(*sample["path"])) - start
        cam.location = direction + Vector((0, p.y, 0.92 + 0.72 * p.z))
        cam.keyframe_insert(data_path="location", frame=n)

    # Continuous sweep into a cool infinity wall, with a board-length cadence on the runway.
    profile = [(-12, -0.002)] + [
        (2 + 2 * sin(t * pi / 32), 1.998 - 2 * cos(t * pi / 32)) for t in range(17)
    ] + [(4, 15)]
    sweep = bpy.data.meshes.new("Cyclorama")
    sweep.from_pydata(
        [(x, y, z) for x, z in profile for y in (-30, 30)],
        [],
        [(i, i + 2, i + 3, i + 1) for i in range(0, len(profile) * 2 - 2, 2)],
        shade_flat=False,
    )
    sweep.materials.append(paint("Haze", (0.26, 0.54, 0.66)))
    create("Cyclorama", sweep, stage)
    for color, x in [((0.97, 0.88, 0.63), -0.93), ((0.06, 0.48, 0.5), 0.92)]:
        markings = bpy.data.meshes.new("Runway")
        vertices, faces = [], []
        for i in range(-6, 24):
            k = len(vertices)
            vertices.extend((x + a, i + b, -0.001) for a, b in [(0, 0), (0.04, 0), (0.04, 0.48), (0, 0.48)])
            faces.append((k, k + 1, k + 2, k + 3))
        markings.from_pydata(vertices, [], faces)
        markings.materials.append(paint("Runway", color))
        create("Runway", markings, stage)

    world = scene.world.node_tree
    bg = next(n for n in world.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.68, 0.82, 1, 1)
    bg.inputs["Strength"].default_value = 0.57
    for name, xyz, color, energy, size in [
        ("Sunrise", (-3.7, 2.6, 4), (1, 0.87, 0.75), 360, 3.2),
        ("Bounce", (-1.8, -3, 2.7), (0.76, 0.9, 1), 136, 3),
        ("Rim", (2.2, 2.7, 3.1), (1, 0.57, 0.21), 450, 1.9),
    ]:
        light = create(name, bpy.data.lights.new(name, "AREA"), stage)
        light.data.color, light.data.energy, light.data.size = color, energy, size
        light.parent = cam
        local = cam.rotation_euler.to_matrix().inverted()
        light.location = local @ (Vector(xyz) - direction)
        light.rotation_euler = (local @ -Vector(xyz)).to_track_quat("-Z", "Y").to_euler()
        light.hide_set(True)


def main():
    if not bpy.app.background or "--factory-startup" not in sys.argv or bpy.data.filepath:
        raise RuntimeError("Use an isolated Blender --background --factory-startup process")
    data = json.loads((OUT / "motion.json").read_text(encoding="utf8"))
    parts, frames = data["parts"], data["frames"]
    scene = bpy.context.scene
    scene.name = "Coast • Ollie"
    for obj in list(scene.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    scene.render.fps = data["fps"]
    scene.frame_start, scene.frame_end = 1, len(frames)
    scene.render.resolution_x, scene.render.resolution_y = 1440, 1080
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "Standard"
    scene.eevee.taa_render_samples = 24
    objects = assemble(scene, parts)
    animate(scene, parts, frames, objects)
    scene.frame_set(1)
    export_clip(objects)
    studio(scene, frames)
    # Open on the rising board so the bent knees, shoe contacts and kick are visible.
    rising = [i for i, frame in enumerate(frames, 1) if frame["phase"] == "pop"]
    scene.frame_set(rising[2 * len(rising) // 3])
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.region_3d.view_perspective = "CAMERA"
            view.region_3d.view_camera_zoom = 8
            view.overlay.show_overlays = False
            view.shading.color_type = "VERTEX"
            view.shading.show_backface_culling = True
    scene.render.filepath = "//renders/frame-"
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / (NAME + ".blend")), compress=True)
    scene.render.filepath = str(OUT / "ollie.png")
    bpy.ops.render.render(write_still=True)


main()
