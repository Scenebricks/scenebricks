# Stunt Motorcycle

Open **Explore → Vehicles → Stunt Motorcycle**. Choose **Play line** to watch the full combination or select Wheelie, Drift or Front spin under **Routine**. Start a manual input to take over. Use **Camera** to cycle through Follow, Side and Above. Drag to orbit. **Reset simulation** returns to the grid and clears the tyre marks.

## Ride the line

1. Hold **E** to accelerate and lift the front wheel. When the needle reaches the green section, keep the lift steady. Release to bring the front back down.
2. Accelerate with **W**. Hold **Shift** while steering through a turn. Keep the throttle open for a powered slide or release it to lock the rear tyre. Ease off Shift to let the bike regain grip.
3. Reach at least 19 km/h. Hold **S** until the rear wheel lifts. Keep S held and steer with **A** or **D**. The view stays on the front contact while the rest of the motorcycle turns. Release the controls to land. The angle is measured, so the line can overshoot a full turn.

| Action | Keyboard | Touch | PS5 | Xbox |
| --- | --- | --- | --- | --- |
| Gas | W / ↑ | Gas or stick up | R2 | RT |
| Steer | A / D or ← / → | Stick left / right | Left stick | Left stick |
| Front brake | S / ↓ | Brake or stick down | L2 | LT |
| Wheelie | E | Wheelie | × | A |
| Slide | Shift or Space | Drift | □ | X |
| Look | Drag | Drag | Right stick | Right stick |

Gamepad hints assume standard mapping. Hold Brake with one thumb and steer with the other to spin on touch. Fullscreen leaves more space around the gauge.

## Balance and tuning

At **Balance assist** 1, a held input stabilizes the bike at about 48° on the rear tyre and 53° on the front. Turn the slider down to practice. Holding too long now pushes the needle toward orange and then red. On a front spin, keep steering and briefly release Brake as the needle crosses from green into orange. Press again as it passes the centre on its way back. Try the same rhythm with Wheelie on the rear tyre. A long release ends the trick. Overbalance triggers a short recovery and increments the fall counter. The bike rights itself.

**Front spin speed** sets the maximum pivot rate in degrees per second. **Drift recovery** determines how quickly travel realigns with the chassis after a slide. Change **Body paint** or switch **3D Stylized → 3D Simple** during a maneuver to watch a different mesh follow the live controller.

## In another project

Run the [local CLI](cli.md#optional-3d-models) from a reviewed checkout. Omit `--with-model` for a controller-only installation. Preview file changes with `--dry-run` first.

```sh
npm run om -- add motorcycle@0.1.0 --with-model --project ../game
npm install --prefix ../game --ignore-scripts
npm run om -- check --project ../game
```

The [example](../modules/vehicles/motorcycle/example.ts) owns its world. For a shared world, place the following in the consumer's `src` folder. Initialize Rapier, set a fixed step of 1/120 s and take one world step after creating the level's fixed colliders.

```ts
import type RAPIER from '@dimforge/rapier3d-compat'
import type { Scene } from 'three'
import { createMotorcycle, type BikeInput } from './open-mechanics/modules/vehicles/motorcycle/index'
import { createModel } from './open-mechanics/modules/vehicles/motorcycle/model'

export function addBike(world: RAPIER.World, scene: Scene) {
  const bike = createMotorcycle(world, { balanceAssist: 0.65 })
  const rig = createModel(scene, { color: '#2280df' })
  rig.update(bike.state)
  return {
    beforeStep(input: BikeInput) {
      bike.step(input)
    },
    afterStep() {
      rig.update(bike.state)
    },
    dispose() {
      rig.dispose()
      bike.dispose()
    },
  }
}
```

Call each actor's `beforeStep`, then call `world.step()` exactly once, followed by the actors' `afterStep`. The host owns input, lights, camera and the render loop. Use `{ throttle: 1 }`, `{ wheelie: true }`, `{ throttle: 1, drift: true, steer: 1 }` or `{ brake: 1, steer: -1 }` as held input samples. Turn the air and wheel effects on or off using `state.mode`. Durations are seconds, distances are metres and angular outputs are radians.

## Fit another mesh

Use an identity parent, +Y up and −Z forward. In the level pose, the wheel centres are at (0, 0.35, −0.77) and (0, 0.35, 0.77). The tyres have a 0.35 m radius. Copy `state.position` and `state.rotation` to the vehicle root. These include the offset that keeps the supporting axle in place. Applying another pitch rotation would move the contact. Use the local front fork for steering and rotate each wheel around X using `frontSpin` and `rearSpin`. Read `tuck` to animate the rider. The [reference model](../modules/vehicles/motorcycle/model.ts) exposes `frontWheel`, `rearWheel`, `seat`, `rider`, `head`, `tail`, `fork` and `grips` in `mounts`. The [alternate electric bike](../modules/vehicles/motorcycle/demo/electric.ts) uses the same pose with separate geometry.

## Limits

The controller uses assisted single-wheel balance, steering and tyre slip on a level surface. It queries fixed Rapier obstacles with a conservative upright clearance box. Use **Restart** if you reach a barrier. There is no moving-vehicle collision response, terrain following, jumping, suspension or simulated rider injury. The demo's counter and guide belong to the host. This experimental model is for gameplay.
