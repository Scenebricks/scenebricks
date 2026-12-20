# Red panda motion studio

This optional offline workflow turns the [skateboard rider](../../modules/vehicles/skateboard/rider.ts) and the demo's [Play ollie sequence](../../modules/vehicles/skateboard/demo/replay.ts) into an editable Blender scene and a portable animation. It uses the same procedural poses, real inputs and Rapier controller on a flat test surface. No Blender dependency ships in the gameplay module.

Use a reviewed checkout with the repository dependencies installed. Run these commands from the repository root with Blender 5.0 on your path. The output directory is `.dream-loop/studio/`. Each run rebuilds generated files there. Save manual edits under a different name first.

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
