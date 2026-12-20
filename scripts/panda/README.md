# Red panda motion studio

This optional offline workflow turns the [skateboard rider](../../modules/vehicles/skateboard/rider.ts) and the demo's [Play ollie sequence](../../modules/vehicles/skateboard/demo/replay.ts) into an editable Blender scene and a portable animation. It uses the same procedural poses, real inputs and Rapier controller on a flat test surface. No Blender dependency ships in the gameplay module.

Use a reviewed checkout with the repository dependencies installed. Run these commands from the repository root with Blender 5.0 on your path. The face study uses `.dream-loop/studio/`. The weighted rider and its motion use `.dream-loop/rig/`. Each run rebuilds generated files there. Save manual edits under a different name first.

## Edit the face

Skip this section to export the existing character. The module includes the baked shapes in `portraitMeshes.ts`. Blender is only needed to change them or export the animation.

From a clean working tree, rebuild the head from [portrait.py](./portrait.py). This overwrites the generated TypeScript file and the local head study.

```sh
blender --background --factory-startup --disable-autoexec --python-exit-code 2 --python scripts/panda/portrait.py
```

Open `.dream-loop/studio/Panda-head-cages.blend`. Toggle overlays with Shift+Alt+Z in the default keymap and use Edit Mode on the crown, ears, cheeks or tufts. The paired objects share mesh data. Change the source side, keep the object transforms and modifier order intact, and keep the material names ending in `#rrggbb`. The eyes, brows, smile, blush and nose are added separately in [pandaFace.ts](../../modules/vehicles/skateboard/pandaFace.ts). Keep the muzzle under the projected markings. Check eye clearance from the side.

Save your own copy as `.dream-loop/studio/Edited-head.blend`. To preview the changes in the game, bake that copy and check the resulting surfaces.

```sh
blender --background --factory-startup --disable-autoexec .dream-loop/studio/Edited-head.blend --python-exit-code 2 --python scripts/panda/portrait.py -- --bake-edits
npm test -- modules/vehicles/skateboard
```

The bake stores positions in tenths of a millimetre, with shared normals computed in Three.js before the paint bands split. Check the fixed preview, push, jump, landing and reset. For a reproducible contribution, transfer the chosen edits into the source cages in `portrait.py`, regenerate from a fresh scene, and include both the source and its bake. Keep the reference and local Blender files outside the catalog.

## Export the moving rider

```sh
node --import tsx scripts/panda/export-motion.ts
blender --background --factory-startup --disable-autoexec --python-exit-code 2 --python scripts/panda/studio.py
node --import tsx scripts/panda/check-clip.ts
```

1. The sampler writes `motion.json` with indexed geometry, linear vertex colors, skin weights, inverse bind matrices and world transforms at 30 Hz. The 120 Hz controller runs at the demo's 0.6× replay rate. The origin is the starting wheel contact point.
2. Blender rebuilds an armature from the bind pose, aligns each limb to its next joint and converts each transform to a local pose key. It assigns matching vertex groups to both the colored surface and its ink outline. The rigid skateboard has one animated parent. Before saving, the script moves each hand and foot target 45 mm toward its chain root, checks the endpoint and restores the pose in each motion phase.
3. The export contains the rigged rider, board and one baked clip in `Open-Mechanics-Panda-Rig.glb`. The check plays it through Three.js, matches vertices by rest position and joint weights, and compares every exported vertex in every frame to the original deformation. The distance tolerance is 0.1 mm. The check accounts for Blender 5.0's pruning of weights at or below 0.0001 when identifying vertices. Expected positions use the full original weights.

## Export a fall

For the [Active Ragdoll](../../docs/active-ragdoll.md) preview, run all three commands with the fall option. This uses the [same input sequence](../../modules/physics/active-ragdoll/demo/replay.ts) as **Play fall**, at 0.65× speed, on a flat test surface. It writes to `.dream-loop/active-ragdoll/`. Save any manual edits elsewhere before regenerating.

```sh
node --import tsx scripts/panda/export-motion.ts --fall
blender --background --factory-startup --disable-autoexec --python-exit-code 2 --python scripts/panda/studio.py -- --fall
node --import tsx scripts/panda/check-clip.ts --fall
```

Open `Open-Mechanics-Panda-Fall.blend` and scrub the Brace, Fall, Down and Rise markers. The camera follows the rider as the board slides away. The four IK targets work as described below. The GLB contains one baked take, with the same timing and bone hierarchy. Install the TypeScript module for live responses to speed, surface and input. The scene file, GLB and PNG stay outside the web build.

## Export the 50-50

Use `--grind` to export the [rail demonstration](../../docs/rail-grind.md). Save edits under a different filename before running the export again.

```sh
node --import tsx scripts/panda/export-motion.ts --grind
blender --background --factory-startup --disable-autoexec --python-exit-code 2 --python scripts/panda/studio.py -- --grind
node --import tsx scripts/panda/check-clip.ts --grind
```

In `.dream-loop/rail-grind/`, open `Open-Mechanics-Panda-Grind.blend` and scrub the Grind marker. The two objects with Rail in their names are the static bar and its markings. They share the same origin as the rider at the start of the run. Use the side view to inspect axle contact. The GLB includes those meshes and one 0.85× take with root travel. The sampler uses the same fixed-step input and visible bar as the browser. Sparks, the park, balance indicator and controls are demo effects. The Three.js geometry check covers the static rail meshes as well as the moving character and deck.

## Edit the armature in Blender

Open `.dream-loop/rig/Open-Mechanics-Panda-Rig.blend` and press Space to play. Timeline markers identify the motion phases. Press F12 to render the current frame. The initial still is saved alongside the scene as `ollie.png`. The camera, lights, backdrop and optional IK offsets stay in the Blender file. The GLB travels forward and stops. Play it once to avoid snapping back to the origin.

The scene opens with **Panda rig** selected and its bones visible. Toggle overlays with Shift+Alt+Z and enter Pose Mode with Ctrl+Tab in the default keymap. Use Numpad 0 to switch to the tracking camera during playback. The four bone collections group the front limbs, rear limbs, body and tail. Inspect weights in the vertex groups of `02_Panda_color` and `03_Panda_ink`. When editing a silhouette, update the outline too. The color mesh uses the `Pigment` attribute.

To offset a paw or foot without replacing the underlying motion, follow these steps.

1. In Pose Mode select `forearm_front` for the front paw or `shin_front` for the front foot. Use the matching `_rear` bone for the other side. Open Bone Constraints and set the **Reach** constraint's Influence to 1.
2. Return to Object Mode and move the matching `IK hand_front` sphere or `IK foot_front` cube. Each empty follows the sampled path through its parent and accepts a local offset. Key the offset for individual frames. The two-bone solver controls position within reach. The wrist or ankle orientation can be edited separately.
3. Clear the target offset with Alt+G on an unkeyed target and set Influence back to 0 to recover the original pose. The initial zero influence preserves the gameplay poses. Key Influence if only part of the clip should change.

Blender and glTF use lit materials with vertex colors. The browser's toon ramp and camera-space edge lighting are renderer-specific. The Blender scene is a generated study. Edits to the generated scene do not update the TypeScript model automatically.

To record the scene locally with optional FFmpeg, render frames first. The scene stores a relative PNG output path.

```sh
blender --background --disable-autoexec .dream-loop/rig/Open-Mechanics-Panda-Rig.blend --render-anim
ffmpeg -framerate 30 -start_number 1 -i .dream-loop/rig/renders/frame-%04d.png -c:v libx264 -crf 16 -pix_fmt yuv420p -movflags +faststart .dream-loop/rig/Open-Mechanics-Panda-Rig.mp4
```
