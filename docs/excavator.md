# Excavator

Open **Explore → Vehicles → Excavator** or use `#/module/excavator`. Start with **Scoop → To truck → Dump**. Each tap moves the joints for one operation and waits. Press **Pause** or use a manual axis to interrupt. **Play task** runs the full job from a fresh starting position. **Reset simulation** clears the loose soil and restores the mound.

| Task | Target | Required settled clods |
| --- | --- | ---: |
| Load dumper | Right, in the parked truck bed | 10 |
| Fill bin | Left, inside the low concrete walls | 10 |
| Two loads | Two trips to the truck | 22 |

A full bucket holds 12 clods. One clod represents 0.025 m³ of loose soil. A clod counts after spending more than 0.28 seconds inside the destination at less than 0.22 m/s. Spills and clods resting outside the chosen target do not count. Disturbing the load can change the score.

## Manual controls

Click the scene to focus it. With the default settings, keep the tracks still. Lower the boom with F until the depth stop, curl with Z for about 1.4 seconds, then raise with R for about 0.9 seconds. Swing right with E until the cab reads 90°, about 1.36 seconds. Open with X until the bucket is empty. Wait for the soil to settle before reversing the swing. For the bin, swing left with Q.

| Action | Keyboard | PS5 | Xbox |
| --- | --- | --- | --- |
| Drive and steer tracks | W A S D or arrows | Left stick | Left stick |
| Swing left / right | Q / E | L1 / R1 | LB / RB |
| Raise / lower boom | R / F | R2 / L2 | RT / LT |
| Extend / retract stick | T / G | □ / △ | X / Y |
| Curl / open bucket | Z / X | × / ○ | A / B |
| Run or pause a step | Space | L3 | LS click |
| Orbit | Drag | Right stick | Right stick |

Controller tips assume standard gamepad mapping. On touch, steer with the stick and choose **Boom**, **Stick**, **Curl** or **Swing**. Hold + or − to move the selected joint. The highlighted button above the machine runs one assisted step. **Camera** cycles through **Follow**, **Site**, **Bucket** and **Above**.

The depth stop leaves clearance for the teeth when lowering in the starting position. Disable it to try a deeper cut. If blocked, raise the boom slightly before curling. The assisted steps assume the machine is parked at the initial mark. After driving away you can still operate all axes manually or reset to recover the starting position.

## Install and use

From the checkout, preview the exact file plan and run the installer in a reviewed project.

```sh
npm run om -- info excavator
npm run om -- add excavator@0.1.0 --project ../game --dry-run
npm run om -- add excavator@0.1.0 --project ../game
npm install --prefix ../game --ignore-scripts
npm run om -- check --project ../game
```

If the CLI detects a hoisted older Rapier from Three.js types, inspect the dependency tree before proceeding. The [peer compatibility note](forklift.md#use-the-controller-in-another-project) applies to both vehicles. Keep the existing game on its current dependency tree until you have assessed any upgrade.

The installed [controller](../modules/vehicles/excavator/index.ts) and [soil helper](../modules/vehicles/excavator/soil.ts) are independent of the website. The [standalone example](../modules/vehicles/excavator/example.ts) is a reference in the repository. To exercise the installed code, place this smoke test in your consumer's `src` folder.

```ts
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { createExcavator, type ExcavatorInput } from './open-mechanics/modules/vehicles/excavator/index'
import { createSoil } from './open-mechanics/modules/vehicles/excavator/soil'

await RAPIER.init()
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
world.timestep = 1 / 120
world.createCollider(RAPIER.ColliderDesc.cuboid(12, 0.1, 12).setTranslation(0, -0.1, 0))
const excavator = createExcavator(world)
const pile = createSoil(new Vector3(0, 0, -5.85))
function run(ticks: number, input: ExcavatorInput) {
  for (let i = 0; i < ticks; i++) {
    excavator.step(input, pile)
    world.step()
  }
}
try {
  world.step()
  run(72, { boom: -1 })
  run(168, { curl: 1 })
  if (excavator.state.load !== 12) throw Error('Incomplete cut')
  run(108, { boom: 1 })
  run(164, { swing: 1 })
  run(180, { curl: -1 })
  run(240, {})
  if (pile.initial - pile.remaining !== excavator.clods.length) throw Error('Soil count mismatch')
  if (!excavator.clods.every(b => b.translation().x > 3)) throw Error('Missed right side')
} finally {
  excavator.dispose()
  world.free()
}
```

## Host contract

- Keep one physics clock. Call `step(input, site)` once per machine before each shared `world.step()`. The example uses 120 Hz. Initialize static obstacles and refresh queries before moving. Movement assumes a flat pad with +Y up and −Z forward. Signed control values are clamped to ±1. The [manifest](../modules/vehicles/excavator/manifest.json) defines the six rate settings. The host owns task selection and depth assistance.
- Read the reused state vectors to pose a model. Position is at the ground below the track center. Apply heading around +Y, then slew around local +Y. The boom starts at (0, 1.48, −0.55) relative to the rotating body. Rotate each link around local +X. The boom, stick and bucket are 3.60, 2.60 and 1.09 metres pin-to-pin along local −Z. Joint values are radians, while settings are in degrees per second or metres per second.
- A custom dig site implements `take(tip, yaw, count)`. Remove at most that many whole units at the world-space lip and return the amount taken. Copy the tip vector if you retain it. An optional `heightAt(x, z)` supplies world height for track clearance. The included site updates its revision when disturbed. Use it to redraw only after a change.
- `state.dug` equals `state.load + state.released`. Each release creates a new Rapier body in `clods`. Read its pose after stepping the world. The controller owns these bodies. Reset clears them, so discard any related graphics and reset the soil separately for a fresh attempt. Dispose the controller before freeing the world.

## Sharing the yard with a forklift

Install [Forklift](forklift.md) in the same project. Give each vehicle a separate spawn and input sample. Use one Rapier world and run this sequence once per fixed tick.

```ts
excavator.step(excavatorInput, pile)
forklift.step(forkliftInput)
world.step()
const loads = forklift.supported()
```

The host can dispose either machine while the other continues to run. The forklift's pallet and the mound have separate lifecycles. Both vehicles use kinematic chassis, so a shared world does not provide vehicle-to-vehicle crash response. Keep their routes clear.

## Limits

The demo uses a finite 12 × 10 height grid, simplified kinematic collision boxes and dynamic clods after release. The machine stays upright on level ground. Dropped clods cannot be scooped a second time and the truck remains parked. The demo omits soil mechanics, hydraulic pressure, track traction and rollover. These are gameplay approximations and unsuitable for engineering or operator training.
