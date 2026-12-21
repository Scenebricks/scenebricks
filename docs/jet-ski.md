# Jet Ski

Open **Explore → Vehicles → Jet Ski** at `#/module/jet-ski`. Follow the gold diamond through nine pairs of orange flags. A gate counts when the mounted hull passes within 3.85 m of its midpoint. The top-left arrow points toward the next pair. Choose **Ride course** for a guided lap with a jump and a swim after gate four. Give any drive or action input to take over.

| Action | Keyboard | Touch | Standard controller |
| --- | --- | --- | --- |
| Accelerate or reverse | W / S | Stick up / down | Left stick |
| Carve left or right | A / D | Stick left / right | Left stick |
| Jump above 3 m/s | Space | Jump | × / A |
| Leave the seat | Tap E | Bail | Tap ○ / B |
| Swim | WASD | Stick | Left stick |
| Return and board | Hold E | Hold Return | Hold ○ / B |
| Orbit | Drag | Drag | Right stick |

**Camera** switches between chase, side and overhead views. The same jump press cannot launch twice. Aim toward a beach at full speed to test impact ejection. Disable **Eject on impact** to keep the rider aboard. Swimmers move independently while the unmanned craft slows down. After a 0.65 s separation delay, holding Return steers the rider toward the hull and boards within 1.48 m.

## Installation

Run the [CLI](cli.md) from a reviewed checkout. The model is optional. Omit `--with-model` for the controller alone. Preview the plan with `--dry-run` first.

```sh
npm run om -- add jet-ski@0.1.0 --with-model --project ../lagoon
npm install --prefix ../lagoon --ignore-scripts
npm run om -- check --project ../lagoon
```

The [standalone example](../modules/vehicles/jet-ski/example.ts) exercises the controller without a renderer. For an initialized Rapier world and a Three.js scene, use the following code from the consumer's `src` folder.

```ts
import type RAPIER from '@dimforge/rapier3d-compat'
import type { Scene } from 'three'
import { createJetSki, type JetInput } from './open-mechanics/modules/vehicles/jet-ski/index'
import { createModel } from './open-mechanics/modules/vehicles/jet-ski/model'

export function attach(scene: Scene, world: RAPIER.World) {
  const ski = createJetSki(world, { topSpeed: 18 }, { x: 12, z: -3 })
  const model = createModel(scene, { color: '#3ddca7' })
  model.update(ski.state)
  return {
    beforeStep(input: JetInput) { ski.step(input) },
    afterStep() { model.update(ski.sync()) },
    reset() { ski.reset(); model.update(ski.state) },
    dispose() { model.dispose(); ski.dispose() },
  }
}
```

Set the host timestep to 1/120 s with gravity along −Y. Sample `drive` and `steer` from −1 to 1, with positive values for forward and right. Pass `jump` and `release` as booleans. Call all controllers' input steps, advance the world once, then read all poses. The application owns the physics clock, renderer, camera and scene. The demo's course, shoreline shader and wake are separate from the installed files.

## Custom rig

The [reference rig](../modules/vehicles/jet-ski/model.ts) exposes hull, seat, handle, nozzle, rider and helmet groups through `mounts`. Use the nozzle's world position to emit your own wake. Detach your attachments before destroying the rig. To replace it entirely, bind a new hull to `state.position` and use `rotation.set(state.pitch, state.heading, state.roll, 'YXZ')`. Geometry faces −Z with +Y up. Angles are radians and distances are metres. When `state.mode` is `swim`, drive the rider separately using `state.rider` and `state.riderYaw`. Copy the state vectors to retain previous poses.

The controller uses a dynamic rounded box with yaw and a damped spring sampling three travelling waves. `ski.surface(x, z)` returns the current height around a mean of zero. Render pitch and roll only on the visual rig. Jump height is approximate over waves. The model omits capsizing, water displacement and swimmer collisions. This experimental mechanic is an arcade approximation.
