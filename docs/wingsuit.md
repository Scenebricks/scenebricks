# Wingsuit

![The Open Mechanics red panda banking above the fjord](../apps/website/public/thumbnails/wingsuit.jpg)

Choose **Fly** to take control immediately or **Play flight** for a guided pass. Steer to take over. The orange hoop is the next target. The last hoop is green. A filled green segment means a pass and a coral one means a miss. The two instruments show airspeed in km/h and altitude above sea level in metres. The module API uses m/s.

| Action | Keyboard | Touch | Standard gamepad |
| --- | --- | --- | --- |
| Launch | Space | Fly | × on PS5 or A on Xbox |
| Bank | A / D | Stick left / right | Left stick left / right |
| Dive | W or Shift | Stick up or Dive | Left stick up or click L3 |
| Flare | S or hold Space | Stick down or Flare | Left stick down or hold × / A |
| Orbit | Drag | Drag clear of the controls | Right stick |

Bank briefly and release before reaching the next hoop. The wings level on release and the pilot keeps the new heading. Try a two-second dive followed by a flare. The extra speed can carry you into a short climb. Holding a flare too long costs speed and lift. Use **Fly again** after reaching the end, touching terrain or leaving the course. Reset returns to the opening pose. Debug adds a velocity arrow.

## Install

Run from an Open Mechanics checkout. Substitute the path to your host project.

```sh
npm run om -- add wingsuit@0.1.0 --project ../game --dry-run
npm run om -- add wingsuit@0.1.0 --project ../game
npm install --prefix ../game --ignore-scripts
npm run om -- check --project ../game
```

Review the plan if the installer reports an older Rapier. In a test host, npm had hoisted Rapier 0.12.0 from `@types/three`. The host had no direct Rapier dependency. Installing `npm install --prefix ../game --ignore-scripts --save-exact @dimforge/rapier3d-compat@0.21.0` let the types retain their own version and the flight module use the required one. Check compatibility with any existing physics code before changing an application dependency.

## Use your own pilot

Initialize Rapier once. Supply a synchronous function mapping horizontal coordinates to the height of the ground or water in metres. With no function the floor is flat at Y = 0. The [example](../modules/movement/wingsuit/example.ts) flies an empty Three.js group without a camera or renderer.

```ts
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3, type Object3D } from 'three'
import { createWingsuit, type FlightInput } from './open-mechanics/modules/movement/wingsuit'

await RAPIER.init()
const flight = createWingsuit(
  { glideRatio: 3.3, cruiseSpeed: 32 },
  (x, z) => Math.max(0, 12 - Math.hypot(x, z + 80)),
  { position: new Vector3(0, 300, 0), heading: 0 },
)

function update(model: Object3D, seconds: number, controls: FlightInput) {
  const state = flight.advance(seconds, controls)
  model.position.copy(state.position)
  model.quaternion.copy(state.rotation)
  return state.phase
}

flight.advance(0, { launch: true })
// Call update each frame. Call flight.dispose() on teardown.
```

- Position the origin near the chest, facing −Z with the back toward +Y. The transform is in world coordinates. Use a parent at identity or convert to the parent frame.
- Supply `right` and `dive` between −1 and 1. Positive turns right or dives. Negative turns left or flares. `bank` and `pitch` are radians. Positive bank lowers the right wing. Positive pitch points up. The settings `bankAngle` and `flare` use degrees.
- A ready pilot has a prepared initial velocity. Launch once to begin moving. Read `state.position`, `velocity`, `rotation`, `time`, `distance` and `clearance`. Distance sums horizontal travel. Clearance is height above terrain after subtracting a 0.6 m margin. State and vectors are reused. Clone them before storing snapshots.
- Call `configure(patch)` in flight. The glide ratio sets the neutral path angle. Cruise speed sets the reference for drag and lift. Response controls the rate of input smoothing. Use `reset()` to restore the original spawn with current defaults, or `reset({ position, speed, pitch, heading })` for a one-off launch.
- On `contact`, the controller stops at the last clear position and exposes `impactSpeed`. Capture incoming velocity before contact if another controller needs it. Reset before another launch. Dispose releases only this pilot's private Rapier world.

## Scope and verification

The [controller](../modules/movement/wingsuit/index.ts) applies gravity, drag and banked lift at 120 Hz. Flight angle assistance is bounded by speed-dependent lift. Each advance consumes at most 250 ms. Terrain contact uses a point probe and bisects a crossing within a step. Keep ridges wider than the distance flown in a step. Overhangs, detailed wing contacts, wind, parachute deployment and interactions with other bodies need host logic. This simplified model is for games only.

The [red panda](../modules/movement/wingsuit/demo/pilot.ts) reuses the project's original [portrait geometry](../modules/vehicles/skateboard/portraitMeshes.ts) with an animated suit, goggles and striped tail. The [fjord](../modules/movement/wingsuit/demo/fjord.ts) derives its height sampler from the same triangles as its cliffs. Buildings, falls, trees and distant islands are decorative. The [demo](../modules/movement/wingsuit/demo.ts) owns the rider, chase camera, trails, gates and HUD. The CLI installs the flight controller without those assets or the skateboard.

The [guided flight](../modules/movement/wingsuit/demo/run.ts) uses the same steering and dive inputs as the player. At default settings it follows ten gates over 820 m of forward progress. Changing the tuning can change the result. Run `npm test -- modules/movement/wingsuit` for fixed-step, energy exchange, reset, configuration and contact checks. The [Playwright suite](../tests/wingsuit.spec.ts) exercises keyboard, touch, cancellation, takeover and restart. Follow the [manual checks](playtesting.md#park-and-traversal) on hardware too.
