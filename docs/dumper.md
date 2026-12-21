# Dumper

Open **Explore → Vehicles → Dumper** or `#/module/dumper`. Choose **Load truck** to watch the excavator dig. The truck stays parked until the bucket has cleared the bed. Tap **Drive** and **Tip load** when each action becomes available. Each step waits for you. **Play task** starts the whole route from a fresh reset. **Take over** or a manual input gives you control.

| Route | Starting load | Stop | Minimum delivery |
| --- | --- | --- | ---: |
| Load and haul | Excavator fills the empty bed | Drive 26 m toward 01 South | 10 of 12 |
| Reverse tip | 76 loose rocks | Reverse 21 m toward 02 North | 61 of 76 |
| Quarry bend | 76 loose rocks | Follow the curved tracks to 03 East | 61 of 76 |

The distance is measured from the middle of the two rear axles to the stop mark. Bring the axles to the line so the **tail** extends over the marked pad. Hold Raise until the bed reaches 59°, wait for the remaining rocks to slide and hold Lower until the gate shuts. The display counts cargo on board, then counts settled pieces in the delivery area. Spills do not count. With the truck stopped and the bed and gate down, keep at least 80% on the pad for just over a third of a second to finish.

## Controls

Click the scene for keyboard focus. On a phone, try landscape fullscreen. Drag open space to orbit. **Camera** cycles between Follow, Side, Bed and Above. Controller labels assume standard mapping.

| Action | Keyboard | Touch | PS5 | Xbox |
| --- | --- | --- | --- | --- |
| Drive / reverse | W / S | Stick up / down | Left stick | Left stick |
| Steer | A / D | Stick left / right | Left stick | Left stick |
| Brake | Space | Brake | ○ | B |
| Raise / lower | E / Q | Raise / Lower | R2 / L2 | RT / LT |
| Hold gate open | G | Gate | R1 | RB |
| Highlighted step or takeover | L | Highlighted button | × | A |
| Orbit | Drag | Drag | Right stick | Right stick |

**Precision stops** slows an aligned manual approach on the straight routes. Use the brake when steering through the bend. Raising or lowering also brakes before moving the bed. With the bed raised, release the lift control to drive at a crawl. The gate opens automatically as the bed rises. Holding Gate can release material sooner. If you spill too much, reset the simulation to try again.

## Install in a Three.js project

From a reviewed checkout, preview the file changes. Substitute your consumer directory for `../game`.

```sh
npm run om -- info dumper
npm run om -- add dumper@0.1.0 --project ../game --dry-run
npm run om -- add dumper@0.1.0 --project ../game
npm install --prefix ../game --ignore-scripts
npm run om -- check --project ../game
```

The [manifest](../modules/vehicles/dumper/manifest.json) lists the supported Three.js and Rapier versions. Check for an older indirect Rapier dependency in projects using Three.js types. See [peer compatibility](forklift.md#use-the-controller-in-another-project) before changing the consumer's dependencies.

The [controller](../modules/vehicles/dumper/index.ts) has no React, rendering, input or excavator dependency. It uses four kinematic bodies for the rear frame, cab, bed and gate. The host supplies level ground and a fixed clock. The [optional load](../modules/vehicles/dumper/payload.ts) creates 76 separate dynamic bodies. See the [standalone example](../modules/vehicles/dumper/example.ts) for setup, reset and cleanup.

### Driving an existing world

With an initialized Rapier world, a floor at y = 0 and a 120 Hz clock, create the truck once. The following code assumes a file under the consumer's `src` directory.

```ts
import type RAPIER from '@dimforge/rapier3d-compat'
import { createDumper, type DumperInput } from './open-mechanics/modules/vehicles/dumper/index'
import { createPayload } from './open-mechanics/modules/vehicles/dumper/payload'

export function attachTruck(world: RAPIER.World) {
  const truck = createDumper(world, { driveSpeed: 6 })
  const load = createPayload(world, truck.state.position, truck.state.heading)
  return {
    beforeStep(input: DumperInput) {
      truck.step(input)
    },
    afterStep() {
      const onboard = load.bodies.filter(body => truck.inBed(body.translation())).length
      return { onboard, state: truck.state }
    },
    reset() {
      truck.reset()
      load.reset()
    },
    dispose() {
      load.dispose()
      truck.dispose()
    },
  }
}
```

Step the host world once after setup to refresh scene queries. Then call every machine's input step, call `world.step()` **once** and read the results. Supply signed axes in [−1, 1] for `drive`, `steer` and `tip`. Positive values mean forward, right and raise. The other inputs are `brake` and `openGate` booleans. Call `truck.configure({ tipRate: 18 })` to change the lift speed in degrees per second. Route selection and precision stops belong to the demonstration.

For a custom rig, +Y is up and zero heading faces −Z. Use `position` under the level bed, `heading + articulation` for cab yaw, `hinge` and `bedRotation` for the bed, and `gateHinge` for the sliding tailgate pivot. The gate turns by `-state.gate` about local X relative to the bed. State angles are radians. Wheel travel is in metres. Copy vectors and quaternions if you need to retain a previous frame.

## Share one load with an excavator

For a separate test project, install both exact versions together. Review the plan with `--dry-run` first.

```sh
npm run om -- add dumper@0.1.0 excavator@0.1.0 --project ../quarry
npm install --prefix ../quarry --ignore-scripts
npm run om -- check --project ../quarry
```

Place this test in `src/haul.ts` in an ES module project with TypeScript and bundler-style resolution. Run with a local TypeScript runner such as `tsx`. The timed inputs assume the default settings and a 120 Hz step. Here the truck creeps forward during the pour to test loading a moving bed. The interactive demo holds the truck still while loading.

```ts
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { createDumper, type DumperInput } from './open-mechanics/modules/vehicles/dumper'
import { createExcavator, type ExcavatorInput } from './open-mechanics/modules/vehicles/excavator'
import { createSoil } from './open-mechanics/modules/vehicles/excavator/soil'

await RAPIER.init()
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
world.timestep = 1 / 120
world.createCollider(RAPIER.ColliderDesc.cuboid(40, 0.1, 40).setTranslation(0, -0.1, 0))
const digger = createExcavator(world)
const soil = createSoil(new Vector3(0, 0, -5.85))
const truck = createDumper(world, {}, { position: new Vector3(5.85, 0, -0.5), heading: Math.PI })

const onboard = () => digger.clods.filter((b) => truck.inBed(b.translation())).length
function run(ticks: number, arm: ExcavatorInput = {}, drive: DumperInput = {}) {
  for (let i = 0; i < ticks; i++) {
    digger.step(arm, soil)
    truck.step(drive)
    world.step()
  }
}

run(72, { boom: -1 })
run(168, { curl: 1 })
run(108, { boom: 1 })
run(164, { swing: 1 })
// Open over the creeping truck. Rapier carries the released bodies from here.
run(174, { curl: -1 }, { drive: 0.06 })
run(120, { boom: 1 }, { drive: 0.06 })
const cargo = [...digger.clods]
const loaded = onboard()
const start = truck.state.position.z
run(455, {}, { drive: 0.6 })
run(120, {}, { brake: true })
const hauled = onboard()
run(360, {}, { tip: 1 })
run(480, {}, { tip: -1 })
const same = cargo.every((b, i) => digger.clods[i] === b && world.getRigidBody(b.handle) === b)
const landed = cargo.filter((b) => b.translation().y < 0.3).length
console.log({ loaded, hauled, landed, left: onboard(), same, metres: truck.state.position.z - start })
digger.dispose()
truck.dispose()
world.free()
```

Expect 12 onboard after loading, the same 12 after approximately 15 m, and an empty bed after tipping. The `same` check verifies object identity. The excavator owns the loose bodies. Keep it alive through the delivery, as resetting or disposing it removes them. There is no extra payload to create or synchronize. In a game, sample controls each tick and replace the timed commands with player inputs.

## Scope

This experimental model assumes flat ground. Fixed solid obstacles can block motion. Road furniture is decorative. The truck lacks suspension, rollover and vehicle crash response. Material is discrete, with damping on ground contact in the quarry. Rocks can lodge against the gate or roll out of bounds. These approximations are intended for games and interactive examples. Do not use the demo for equipment training.
