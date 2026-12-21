# Forklift

Open **Explore → Vehicles → Forklift** or use `#/module/forklift`. Watch a delivery with **Play task**. Drive or change any hydraulic input to take over immediately. Orbiting the camera keeps the guide running. **Reset simulation** restarts the current job.

## Warehouse tasks

| Task | Load and destination | Raise to | Lower to |
| --- | --- | ---: | ---: |
| Shelf A3 | Orange 01 to the first shelf | 1.79 m | 1.61 m |
| Stack crates | Green 02 onto gray 04 | 1.42 m | 1.24 m |
| Top shelf A4 | Blue 03 to the highest shelf | 4.89 m | 4.71 m |

For the last task narrow the forks from 1.08 m to about 0.66 m first. Drive straight until the tines enter the pockets, lift to about 0.50 m, then carry the load toward the marked bay. Level the forks. Lift to the indicated height, approach the shelf and extend. Lower until the case rests on its support. Retract, reverse and wait a moment. The case must stay nearly upright and within 0.245 m of the target center, with its base within 0.04 m of the surface, at rest and clear of the forks for 0.45 s. Moving the case away cancels the result.

**Precision stops** helps slow a straight approach and limit lift travel near the target. Steering, a large heading error or moving off the pickup line disables the approach assistance. You can turn it off for free driving. Choose **Camera** to cycle between follow, side, tine and overhead views. **Debug** shows the Rapier shapes.

| Action | Keyboard | PS5 | Xbox |
| --- | --- | --- | --- |
| Drive and steer | W A S D or arrows | Left stick | Left stick |
| Raise / lower | E / Q | R2 / L2 | RT / LT |
| Tilt back / forward | R / F | R1 / L1 | RB / LB |
| Widen / narrow | X / Z | □ / △ | X / Y |
| Extend / retract | T / G | × / ○ | A / B |
| Brake and level | Space | L3 | LS click |
| Orbit camera | Drag | Right stick | Right stick |

The controller layout uses standard gamepad mapping. On a phone, drive with the stick and tap **Lift**, **Tilt**, **Forks** or **Reach** before holding + or −. **Level** appears when tilted. Try fullscreen in landscape for more room.

## Use the controller in another project

From the Open Mechanics checkout, preview the changes before installing.

```sh
npm run om -- info forklift
npm run om -- add forklift@0.1.0 --project ../game --dry-run
npm run om -- add forklift@0.1.0 --project ../game
npm install --prefix ../game --ignore-scripts
npm run om -- check --project ../game
```

If the CLI reports an installed Rapier mismatch, inspect `npm ls @dimforge/rapier3d-compat` in the consumer first. Some installs of `@types/three` hoist an older Rapier. If the app can use 0.21.0, run `npm install --ignore-scripts --save-exact @dimforge/rapier3d-compat@0.21.0` in that project, review the lockfile and repeat the dry run. If the game depends on the older API, evaluate the upgrade in isolation.

The CLI installs the controller and cargo source. The [standalone example](../modules/vehicles/forklift/example.ts) stays in the repository. To test the installed code, save this as `src/pickup.ts` in your consumer and run it in your TypeScript host.

```ts
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { createForklift } from './open-mechanics/modules/vehicles/forklift/index'
import { createCargo } from './open-mechanics/modules/vehicles/forklift/cargo'

await RAPIER.init()
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
world.timestep = 1 / 120
world.createCollider(RAPIER.ColliderDesc.cuboid(8, 0.1, 8).setTranslation(0, -0.1, 0))
const truck = createForklift(world)
const pallet = createCargo(world, new Vector3(0, 0.002, -1.29))
try {
  world.step()
  for (let i = 0; i < 120; i++) {
    truck.step({ lift: 1 })
    world.step()
  }
  if (!truck.supported().includes(pallet.body) || pallet.body.translation().y < 0.8) {
    throw Error('Pallet did not lift')
  }
} finally {
  truck.dispose()
  pallet.dispose()
  world.free()
}
```

For an existing world import [createForklift](../modules/vehicles/forklift/index.ts) and optionally [createCargo](../modules/vehicles/forklift/cargo.ts). The controller needs Three.js math and Rapier. The host owns the world, clock, graphics and inputs. Warehouse tasks, the driver model and on-screen controls live in the demo.

- Initialize Rapier. Use a level floor and a clear spawn at the front axle on the floor. Set a fixed timestep of 1/120 s. Step the world once after populating it to refresh queries.
- Once per physics tick, call `truck.step(input)` for each truck, then call `world.step()` once. Signed axes run from −1 to 1. Positive drive moves along local −Z. Positive steer turns the nose right when moving forward. Positive lift, tilt, spread and reach raise, tip back, widen and extend. Level and brake are separate booleans.
- Read `truck.supported()` after the world step. It returns dynamic bodies with upward support on both forks. A case can slide off, tip or rest on a shelf. Its pose comes directly from its Rapier body.
- Copy `state.position` and `state.heading` into the model's root position and Y rotation. Heading, steering angle and tilt are radians. Height ranges from 0.10 to 4.95 m, center spacing from 0.32 to 1.08 m and reach from 0 to 0.78 m. Height is measured along the mast. Read `state.tips` for world-space clearance when tilted.
- Use `configure` for the six rate and steering settings in the [manifest](../modules/vehicles/forklift/manifest.json). Task and precision stops are demo options. Reset the truck and each cargo body separately. Dispose each before freeing the world.

This experimental arcade model uses six kinematic bodies for the truck and dynamic 70 kg compound loads. The case and its pallet move as one. Steering assumes a level floor. Fixed obstacle checks use simplified boxes. Squeezing a load against a beam can cause it to clip or eject. The model omits rollover, rated capacity, real hydraulics and suspension. It is unsuitable for operator training.
