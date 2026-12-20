# Spiral Gravity

[Spiral Gravity](../modules/movement/spiral-gravity) maps a runner onto a spiral strip with a floor, two walls and a ceiling in every turn. Gravity always pulls toward the surface under the runner. At the top of a turn, jump toward the ground below and land back on the ceiling.

## Try the course

Select **Run spiral** inside the demo or **Play loop** in the toolbar. The runner sprints through two turns using normal inputs and jumps near each crown. Move, sprint or jump to take control. **Side view** keeps the horizon level so you can see the inversion. **Follow view** rolls with the track and supports drag orbit. Reduced-motion mode starts in Side view.

| Action | Keyboard | Touch | Standard browser gamepad |
| --- | --- | --- | --- |
| Run along the track | W / S | Stick up / down | Left stick up / down |
| Cross the track | A / D | Stick left / right | Left stick left / right |
| Sprint | Shift | Sprint | Click left stick |
| Jump | Space | Jump | PS5 × or Xbox A |
| Orbit in Follow view | Drag | Drag outside buttons | Right stick |

The dial shows the surface tilt relative to world up. The arrow shows the direction of gravity as seen from the side. Turn on **Debug** to see the gravity arrow beside the runner. Use lower gravity at a fixed jump height to increase hang time.

## Integrate

```sh
npm run om -- add spiral-gravity@0.1.0 --project ../game --dry-run
npm run om -- add spiral-gravity@0.1.0 --project ../game
npm install --ignore-scripts --prefix ../game
npm run om -- check --project ../game
```

See the [standalone example](../modules/movement/spiral-gravity/example.ts). Initialize Rapier once, create a track, then create one controller per runner. Each runner owns a private Rapier world. Use a model with its feet at the local origin, +Y up and −Z forward. A different authored orientation can be corrected on a child of this group.

- Set `forward` and `right` to signed input axes from −1 to 1. Positive forward always advances along the course, regardless of camera angle. Send held `sprint` and `jump` booleans. A jump fires on the initial press.
- Call `runner.advance(seconds, input)` once per frame. Copy `state.position` and `state.rotation` onto the actor. Use `state.speed` for the gait and `state.lift` for ascent or descent in local metres per second. The state and its vectors are reused.
- For a chase camera, set its up axis from `state.surface.up`, offset its position along the local up and backward axes, then aim it along `state.surface.forward`. This avoids singularities at the vertical walls.
- Change speed, acceleration, sprint multiplier, gravity or jump height with `runner.configure(patch)`. Jump height determines launch velocity on the next jump. Changes to gravity apply immediately. Call `runner.reset(distance, lane)` to restart or `runner.dispose()` to free the physics world.

## Build a strip

Use `createSpiralTrack({radius: 8.5, pitch: 14, width: 5, turns: 2, lead: 12})` for the demo dimensions. All lengths are in metres. Each turn advances one pitch along world +X. The centerline starts bending at `lead`, and the first crown is at `lead + track.perTurn / 2`. Sample `track.sample(distance, lane)` over distances from zero through `track.length` and lanes from `-width / 2` to `width / 2`. Connect the sampled positions into triangles and use the returned up vectors as normals. The [demo ribbon](../modules/movement/spiral-gravity/demo/ribbon.ts) also uses the same samples for edge lights and markers.

The [track sampler](../modules/movement/spiral-gravity/track.ts) rolls a rectangle onto a cylinder, preserving distances along and across its surface. Rapier solves a capsule against a floor in this unrolled space at 120 Hz. The controller transforms its pose and gravity direction back into world space after each step. Jump trajectories stay in these track coordinates. This intentionally omits centrifugal effects, free flight into adjacent turns and collisions with unrelated world-space geometry. The runner stops at both ends and stays between the side boundaries. Frame time beyond 250 ms is dropped.

## Check a change

Run `npm test -- modules/movement/spiral-gravity` and the [browser tests](../tests/spiral-gravity.spec.ts). Check both camera modes, moving and stationary jumps upside down, one action per held jump, steering through a seam, and reset during a jump. Repeat in portrait and landscape on a physical phone. Verify physical controller mappings independently of browser emulation.
