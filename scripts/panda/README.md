# Red panda motion studio

This optional offline workflow turns the [skateboard rider](../../modules/vehicles/skateboard/rider.ts) and the demo's [Play ollie sequence](../../modules/vehicles/skateboard/demo/replay.ts) into an editable Blender scene and a portable animation. It uses the same procedural poses, real inputs and Rapier controller on a flat test surface. No Blender dependency ships in the gameplay module.

Use a reviewed checkout with the repository dependencies installed. Run these commands from the repository root with Blender 5.0 on your path. The output directory is `.dream-loop/studio/`. Each run rebuilds generated files there. Save manual edits under a different name first.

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
blender --background --factory-startup --python-exit-code 2 --python scripts/panda/studio.py
node --import tsx scripts/panda/check-clip.ts
```

1. The sampler writes `motion.json` with indexed geometry, linear vertex colors and world matrices at 30 Hz. The 120 Hz controller runs at the demo's 0.6× replay rate. The origin is the starting wheel contact point.
2. The Blender pass uses a fresh background process. It converts the axes, reconstructs the hierarchy and keys each changing transform. Open `Open-Mechanics-Panda.blend` and press Space to play. Timeline markers identify the motion phases. The tracking camera, lighting and backdrop are in the Studio collection. Render the current frame with F12. The initial still is also saved as `ollie.png`.
3. The export contains just the character and board in `Open-Mechanics-Panda.glb`. The check loads that file back into Three.js, checks the triangle counts and color channels, plays one clip, and compares each world transform to its source at every frame within 0.0001 per matrix element.

Edit the grouped rigid parts through the Outliner. Each colored mesh carries a `Pigment` attribute and a separate inverted silhouette mesh where applicable. Hide the outline to select a surface underneath. Use linked selection in Edit Mode to isolate connected details. When changing a silhouette, edit its outline too. The animation uses object transforms and has no skin weights or armature. It travels forward and stops. Use a single playback in a viewer to avoid snapping back to the origin.

Blender and glTF use lit materials with vertex colors. The browser's toon ramp and camera-space edge lighting are renderer-specific. The Blender scene is a generated study. Edits to the generated scene do not update the TypeScript model automatically.

To record the scene locally with optional FFmpeg, render frames first. The scene stores a relative PNG output path.

```sh
blender --background .dream-loop/studio/Open-Mechanics-Panda.blend --render-anim
ffmpeg -framerate 30 -start_number 1 -i .dream-loop/studio/renders/frame-%04d.png -c:v libx264 -crf 16 -pix_fmt yuv420p -movflags +faststart .dream-loop/studio/Open-Mechanics-Panda.mp4
```
