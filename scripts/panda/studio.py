"""Build the editable playback scene in an isolated Blender 5.0 background process."""

import json
import sys
from math import cos, pi, sin
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

FALL = "--fall" in sys.argv
GRIND = "--grind" in sys.argv
if FALL and GRIND:
    raise ValueError("Select one animation per export")
TAKE = "Grind" if GRIND else "Fall" if FALL else "Rig"
OUT = Path(__file__).resolve().parents[2] / ".dream-loop" / {
    "Rig": "rig", "Fall": "active-ragdoll", "Grind": "rail-grind"
}[TAKE]
NAME = "Open-Mechanics-Panda-" + TAKE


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


# Convert the column-major, Y-up source frame into Blender's Z-up frame.
AXES = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def matrix(raw):
    return AXES @ Matrix([raw[j:j + 4] for j in range(0, 16, 4)]).transposed() @ AXES.transposed()


def build_rig(cast, bones):
    obj = create("Panda rig", bpy.data.armatures.new("Panda skeleton"), cast)
    obj.data.display_type = "STICK"
    obj.show_in_front = True
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    rest = [matrix(b["inverse"]).inverted() for b in bones]
    edits = []
    for i, bone in enumerate(bones):
        item = obj.data.edit_bones.new(bone["name"])
        if item.name != bone["name"]:
            raise ValueError("Expected unique bone names")
        item.head = rest[i].translation
        children = [j for j, child in enumerate(bones) if child["parent"] == i]
        # Blender draws local Y along a bone. Aim at its child joint, then
        # compensate for this change of basis when baking the animation.
        tip = next((rest[j].translation for j in children
                    if (rest[j].translation - item.head).length > 0.025), None)
        axis = rest[i].to_quaternion()
        if bone["name"] == "head":
            tip = item.head + axis @ Vector((0, 0, 0.22))
        elif bone["name"].startswith("foot_"):
            tip = item.head + axis @ Vector((0, 0.15, -0.04))
        elif bone["name"].startswith("pad_"):
            tip = item.head + axis @ Vector((-0.10, 0, 0))
        item.tail = tip if tip is not None else item.head + axis @ Vector((0, 0, 0.09))
        edits.append(item)
    for i, bone in enumerate(bones):
        if bone["parent"] >= 0:
            edits[i].parent = edits[bone["parent"]]
    bpy.ops.object.mode_set(mode="OBJECT")
    # Match the two side colors of the browser's hand controls.
    groups = {}
    for bone in obj.data.bones:
        if bone.name.endswith("_front"):
            section, tint = "Front limbs", (0.19, 0.89, 0.73)
        elif bone.name.endswith("_rear"):
            section, tint = "Rear limbs", (1, 0.66, 0.21)
        elif bone.name.startswith("tail_"):
            section, tint = "Tail", (1, 0.36, 0.22)
        else:
            section, tint = "Body and head", (0.73, 0.85, 0.99)
        if section not in groups:
            groups[section] = obj.data.collections.new(section)
        groups[section].assign(bone)
        bone.color.palette = "CUSTOM"
        bone.color.custom.normal = tint
        bone.color.custom.select = (0.43, 0.76, 1)
        bone.color.custom.active = (1, 1, 1)
    return obj


def assemble(scene, parts, bones):
    cast = bpy.data.collections.new("01    Panda  /  armature")
    scene.collection.children.link(cast)
    pigment = paint("Panda • vertex paint")
    border = next(p["color"] for p in parts if p["outline"])
    ink = paint("Panda • ink", border)
    rig = build_rig(cast, bones)
    travel = create("Travel", None, cast)
    travel.empty_display_size = 0.05
    rig.parent = travel
    board = create("Board", None, cast)
    board.empty_display_size = 0.12
    board.rotation_mode = "QUATERNION"
    meshes = []
    for i, part in enumerate(parts):
        skin = part.get("skin")
        label = "Rail" if part.get("fixed") else "Panda" if skin else "Board"
        name = f"{i:02}_{label}_" + ("ink" if part["outline"] else "color")
        obj = create(name, geometry(name, part, pigment, ink), cast)
        if not part.get("fixed"):
            obj.parent = rig if skin else board
        if part["outline"]:
            obj.visible_shadow = False
        if skin:
            groups = [obj.vertex_groups.new(name=b["name"]) for b in bones]
            for k, (joint, weight) in enumerate(zip(skin["joints"], skin["weights"])):
                if weight > 0:
                    groups[joint].add([k // 4], weight, "REPLACE")
            obj.modifiers.new("Skin", "ARMATURE").object = rig
        meshes.append(obj)
    return rig, board, meshes


def animate(scene, data, rig, board, meshes):
    frames, bones = data["frames"], data["bones"]
    start = Vector(z_up(*frames[0]["path"]))
    poses = [rig.pose.bones[b["name"]] for b in bones]
    rest = [pose.bone.matrix_local.copy() for pose in poses]
    correction = [matrix(b["inverse"]) @ rest[i] for i, b in enumerate(bones)]
    deck = []
    for i, part in enumerate(data["parts"]):
        if part.get("fixed"):
            meshes[i].matrix_world = Matrix.Translation(-start) @ matrix(frames[0]["world"][i])
        elif not part.get("skin"):
            deck.append(i)
    previous = {}

    def key(target, transform, frame):
        p, q, scale = transform.decompose()
        if target.name in previous and previous[target.name].dot(q) < 0:
            q.negate()
        previous[target.name] = q
        target.location, target.rotation_quaternion, target.scale = p, q, scale
        for prop in ("location", "rotation_quaternion", "scale"):
            target.keyframe_insert(data_path=prop, frame=frame)

    for frame, sample in enumerate(frames, 1):
        if frame == 1 or sample["phase"] != frames[frame - 2]["phase"]:
            scene.timeline_markers.new(sample["phase"].title(), frame=frame)
        # Preserve the complete per-joint skin transform even when Blender's
        # bone axes differ from Three.js. Local keys remain editable in Pose Mode.
        # Carry the skinned meshes with their bounds. Putting all travel on
        # the pelvis would leave a viewer's cached bounding sphere behind.
        point = Vector(z_up(*sample["path"]))
        rig.parent.location = point - start
        rig.parent.keyframe_insert(data_path="location", frame=frame)
        shift = Matrix.Translation(-point)
        world = [shift @ matrix(m) @ correction[i] for i, m in enumerate(sample["joints"])]
        for i, pose in enumerate(poses):
            parent = bones[i]["parent"]
            local = world[i]
            if parent >= 0:
                local = rest[parent] @ world[parent].inverted() @ local
            key(pose, rest[i].inverted() @ local, frame)
        raw = sample["world"][deck[0]]
        if any(sample["world"][i] != raw for i in deck[1:]):
            raise ValueError("Expected one rigid board transform")
        key(board, Matrix.Translation(-start) @ matrix(raw), frame)

    for obj in [rig.parent, rig, board]:
        if obj.animation_data is None:
            continue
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


def ik_controls(scene, rig, data):
    """Provide independent pose offsets over the sampled hand and foot paths."""
    controls = bpy.data.collections.new("03    IK  /  optional offsets")
    scene.collection.children.link(controls)
    frames = data["frames"]
    start = Vector(z_up(*frames[0]["path"]))
    handles = []
    for i, joint in enumerate(data["bones"]):
        name = joint["name"]
        if not name.startswith(("hand_", "foot_")):
            continue
        path = create("Path " + name, None, controls)
        path.hide_render = path.hide_select = True
        path.empty_display_size = 0.001
        for n, sample in enumerate(frames, 1):
            path.location = matrix(sample["joints"][i]).translation - start
            path.keyframe_insert(data_path="location", frame=n)
        target = create("IK " + name, None, controls)
        target.parent = path
        target.hide_render = True
        target.show_in_front = True
        target.empty_display_size = 0.13
        target.empty_display_type = "CUBE" if name.startswith("foot_") else "SPHERE"
        target.color = (1, 0.63, 0.1, 1) if name.endswith("_rear") else (0.12, 1, 0.8, 1)
        solver = rig.pose.bones[name].parent.constraints.new("IK")
        solver.name = "Reach " + name
        solver.target = target
        solver.use_tail = True
        solver.use_stretch = False
        solver.chain_count = 2
        solver.influence = 0
        handles.append((rig.pose.bones[name], solver))
    return handles


def check_ik(scene, rig, frames, handles):
    """Nudge all four goals in each motion phase and verify endpoint recovery."""
    if len(handles) != 4:
        raise ValueError("Expected two feet and two hands")
    seen = set()
    worst = 0
    for n, sample in enumerate(frames, 1):
        if sample["phase"] in seen:
            continue
        seen.add(sample["phase"])
        scene.frame_set(n)
        for end, solver in handles:
            initial = end.head.copy()
            solver.target.location = (end.parent.parent.head - initial).normalized() * 0.045
            solver.influence = 1
            bpy.context.view_layer.update()
            error = (rig.matrix_world @ end.head - solver.target.matrix_world.translation).length
            solver.influence = 0
            solver.target.location = (0, 0, 0)
            bpy.context.view_layer.update()
            reset = (end.head - initial).length
            if not (error < 0.0001 and reset < 0.0001):
                raise ValueError(f"IK error for {end.name} at {n}: {error} m, reset {reset} m")
            worst = max(worst, error, reset)
    print(len(handles) * len(seen), "IK offsets and resets, max deviation", worst, "m")


def studio(scene, frames):
    stage = bpy.data.collections.new("02    Studio  /  Blender only")
    scene.collection.children.link(stage)
    cam = create("Tracking camera", bpy.data.cameras.new("Portrait 45"), stage)
    cam.data.lens = 45
    scene.camera = cam
    direction = Vector((3.64, 2.34, 0.63)) if FALL else Vector((-3.85, 2.03, 0.38))
    if GRIND:
        direction = Vector((-3.61, 2.57, 0.48))
    cam.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
    start = Vector(z_up(*frames[0]["path"]))
    for n, sample in enumerate(frames, 1):
        p = Vector(z_up(*sample["path"])) - start
        cam.location = direction + Vector((p.x, p.y, (0.82 if FALL else 0.92) + 0.72 * p.z))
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
    create("Cyclorama", sweep, stage).rotation_euler.z = pi if FALL else 0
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
    scene.name = "Coast • 50-50" if GRIND else "Coast • Active Ragdoll" if FALL else "Coast • Ollie"
    for obj in list(scene.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    scene.render.fps = data["fps"]
    scene.frame_start, scene.frame_end = 1, len(frames)
    scene.render.resolution_x, scene.render.resolution_y = 1440, 1080
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "Standard"
    scene.eevee.taa_render_samples = 24
    rig, board, meshes = assemble(scene, parts, data["bones"])
    animate(scene, data, rig, board, meshes)
    scene.frame_set(1)
    export_clip([rig.parent, rig, board, *meshes])
    check_ik(scene, rig, frames, ik_controls(scene, rig, data))
    studio(scene, frames)
    cue = "grind" if GRIND else "fall" if FALL else "float"
    samples = [i for i, frame in enumerate(frames, 1) if frame["phase"] == cue]
    scene.frame_set(samples[2 if FALL else len(samples) // 2])
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.region_3d.view_perspective = "PERSP"
            view.region_3d.view_rotation = Vector((0.86, -0.5, -0.09)).to_track_quat("-Z", "Y")
            view.region_3d.view_distance = 3.25
            pelvis = rig.matrix_world @ rig.pose.bones["pelvis"].head
            view.region_3d.view_location = pelvis + Vector((0, 0, 0.13))
            view.overlay.show_overlays = True
            view.overlay.show_floor = view.overlay.show_axis_x = view.overlay.show_axis_y = False
            view.overlay.show_relationship_lines = False
            view.shading.color_type = "VERTEX"
            view.shading.show_backface_culling = True
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    scene.render.filepath = "//renders/frame-"
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / (NAME + ".blend")), compress=True)
    scene.render.filepath = str(OUT / ("grind.png" if GRIND else "fall.png" if FALL else "ollie.png"))
    bpy.ops.render.render(write_still=True)


main()
