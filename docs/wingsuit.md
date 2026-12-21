# Wingsuit

![The Open Mechanics red panda banking above the fjord](../apps/website/public/thumbnails/wingsuit.jpg)

Choose **Fly** to run off the cliff or **Play flight** to watch the route. Steer to take over. Use **Practice landing** to skip to the last ten seconds. The orange hoop is next. The green hoop marks the normal parachute opening point. Green segments record passes and coral segments record misses. The instruments show airspeed in km/h and altitude above sea level in metres. Under canopy the height changes to clearance above the local surface (AGL). The module API uses m/s.

| Action | Keyboard | Touch | Standard gamepad |
| --- | --- | --- | --- |
| Launch | Space | Fly | × on PS5 or A on Xbox |
| Bank | A / D | Stick left / right | Left stick left / right |
| Dive | W or Shift | Stick up or Dive | Left stick up or click L3 |
| Flare | S or hold Space | Stick down or Flare | Left stick down or hold × / A |
| Open parachute | E or P | Open chute | ○ on PS5 or B on Xbox |
| Orbit | Drag | Drag clear of the controls | Right stick |

Bank briefly and release before reaching the next hoop. The wings level on release and the pilot keeps the new heading. Try a two-second dive followed by a flare. The extra speed can carry you into a short climb. Holding a flare too long costs speed and lift. Use **Fly again** after reaching the end, touching terrain or leaving the course. Reset returns to the opening pose. Debug adds a velocity arrow.

## Land on the island

The chute opens when you cross the last hoop's plane, even if you miss the hoop. Switch off **Auto-open at last ring** to choose your own timing. The guided pilot still deploys on its own. Opening takes 1.25 seconds. Once you deploy, the canopy owns movement for the rest of the run.

Use short steering inputs. Hold Dive to descend faster and Flare to slow down. In **Practice landing**, try holding Dive for about 1.4 seconds while the canopy opens. Release it and hold Flare when the height drops below 5 m. Try different timings and compare the distance from center.

- **Landing target and points** shows a 12 m radius target. Touch down within 0.6 m of center for 100 points. The score falls linearly toward the rim, with rounding to whole points and a minimum of 1 on the target. A safe miss earns zero. A crash has no score. Switching off the target leaves the island, gate count and landing rules intact.
- **Ragdoll on crash** hands the pose and incoming velocity to a six-body rig. Without it the pose freezes on impact. Water, unprotected contact, an incompletely opened chute, steep terrain and excessive landing speed lead to a crash. The demo caps post-impact speed at 11 m/s and adds damped flotation in water.

## Install

Wingsuit 0.3.0 depends on [Parachute 0.1.0](parachute.md). The CLI resolves both modules. For an aircraft exit or a character already in freefall, install Parachute alone. Existing Wingsuit imports for the canopy, landing score and crash rig re-export their shared implementations.

Run from an Open Mechanics checkout. Substitute the path to your host project.

```sh
npm run om -- add wingsuit@0.3.0 --project ../game --dry-run
npm run om -- add wingsuit@0.3.0 --project ../game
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
- On `contact`, the controller stops at the last clear position and exposes `impactSpeed` and `impactVelocity`. Reset before another launch. Dispose releases only this pilot's private Rapier world.

## Opt in to additional behavior

The CLI copies helpers under `modules/movement/parachute`. The flight controller imports none of them. Keep the demo switches `autoDeploy`, `scoreLanding` and `ragdoll` in host code. Pass the five numeric flight parameters to the flight controller. Expand **Parachute** in the parameter editor to adjust opening time, canopy speed, descent rate and turn rate. Wingsuit uses its own approach, so freefall controls only appear on the Parachute page.

Use this handoff instead of the flight-only update above. Supply the same terrain sampler to both controllers. Here sea level counts as water. Use the default landing predicate for a dry flat world at Y = 0.

```ts
import { createParachute } from './open-mechanics/modules/movement/wingsuit/parachute'
import { scoreLanding } from './open-mechanics/modules/movement/wingsuit/landing'
import type { FloorAt } from './open-mechanics/modules/movement/wingsuit'

function landingSequence(terrain: FloorAt) {
  const suit = createWingsuit({}, terrain)
  const chute = createParachute(terrain, (x, z) => terrain(x, z) > 0)
  const target = { x: 32, z: -932 }
  suit.advance(0, { launch: true })
  function step(dt: number, axes: FlightInput, deploy: boolean) {
    if (chute.state.phase === 'packed') {
      const s = suit.state
      if (!deploy || s.phase !== 'flight') return suit.advance(dt, axes)
      chute.open(s.position, s.velocity)
    }
    return chute.advance(dt, axes)
  }
  function score() {
    return chute.state.phase === 'landed' ? scoreLanding(chute.state.position, target, 12) : null
  }
  return { step, score, dispose: suit.dispose }
}
```

The [canopy](../modules/movement/wingsuit/parachute.ts) copies the launch vectors. Use `inflation` from 0 to 1 to animate opening and rotate the prone character upright. The model uses a 1 m harness height, an assisted heading and a fixed 120 Hz drag calculation. The standard touchdown limits are 4.2 m/s downward and less than 12 m/s horizontally on gently sloped ground. These are gameplay settings. Call `reset()` to pack the canopy. It allocates no renderer or physics world.

The [scorer](../modules/movement/wingsuit/landing.ts) only uses X and Z. Call it on a successful touchdown and award points once, on the transition into `landed`. Omit the import and `score` function for an unscored game.

For an animated impact, initialize [createFlightCrash](../modules/movement/wingsuit/crash.ts) after Rapier. Call `begin(rig, state.impactVelocity)` once at suit `contact` or canopy `crash`. Suspend normal pose writes and call `advance(dt)`. The rig expects a world-space torso root and local head, two shoulder and two hip pivots with limbs extending along +Z. Sizes fit the demo pilot. Pass an optional water level as the second constructor argument for flotation. The rig samples a local terrain patch and omits self-collision. Call `reset()` before taking control back and `dispose()` when done. See the [demo adapter](../modules/movement/parachute/demo/fall.ts) for fabric visibility and tail animation.

## Scope and verification

The [controller](../modules/movement/wingsuit/index.ts) applies gravity, drag and banked lift at 120 Hz. Flight angle assistance is bounded by speed-dependent lift. Each advance consumes at most 250 ms. Terrain contact uses a point probe and bisects a crossing within a step. Keep ridges wider than the distance flown in a step. Overhangs, detailed wing contacts, wind and interactions with other bodies need host logic. This simplified model is for games only.

The [red panda](../modules/movement/parachute/demo/pilot.ts) reuses the project's original [portrait geometry](../modules/vehicles/skateboard/portraitMeshes.ts) with an animated suit, goggles and striped tail. The [fjord](../modules/movement/wingsuit/demo/fjord.ts) derives its height sampler from the same triangles as its cliffs. Buildings, falls, trees and distant islands are decorative. The [demo](../modules/movement/wingsuit/demo.ts) owns the rider, chase camera, trails, gates and HUD. The CLI installs the flight controller without those assets or the skateboard.

The [guided flight](../modules/movement/wingsuit/demo/run.ts) uses the same steering and dive inputs as the player. At default settings it follows ten gates over 820 m of forward progress. Changing the tuning can change the result. Run `npm test -- modules/movement/wingsuit` for fixed-step, energy exchange, reset, configuration and contact checks. The [Playwright suite](../tests/wingsuit.spec.ts) exercises keyboard, touch, cancellation, takeover and restart. Follow the [manual checks](playtesting.md#park-and-traversal) on hardware too.
