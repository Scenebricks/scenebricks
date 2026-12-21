# Helicopter

Open **Vehicles → Helicopter**. Tap **Hook**, **Fly**, **Drop** and **Land** as they appear. Each command runs one leg. **Play task** runs them all. Use **Take over** or move an axis to fly manually. If you miss the ring, reset and try again.

## Manual flight

Start hovering over the supply crate. Attach it with H. Use R to climb to about 12 m above the launch pier. Hold W toward the gold ring, then release early to brake into a hover. The cargo continues swinging. Use **Camera → Above** to line up the load. Lower the crate with G, release with H and watch it settle inside the gold circle. Fly to the raised H, reel in the line and descend with F. The last leg requires both the delivery and a landing.

| Action | Keyboard | Touch | PS5 | Xbox |
| --- | --- | --- | --- | --- |
| Travel | WASD | Stick | Left stick | Left stick |
| Climb / descend | R / F | Up / Down | R2 / L2 | RT / LT |
| Turn | Q / E | Left / Right | L1 / R1 | LB / RB |
| Reel in / out | T / G | Reel / Out | □ / ○ | X / B |
| Attach or release manually | H | Hook / Drop at target | L3 | LS click |
| Run indicated step | Space | Highlighted button | × | A |
| Orbit | Drag | Drag | Right stick | Right stick |

## Installation

Preview the exact plan from a reviewed checkout. Omit `--with-model` for only the controller. Repeat without `--dry-run` after reviewing the files.

```sh
npm run om -- add helicopter@0.1.0 --project ../game --with-model --dry-run
```

The [example](../modules/vehicles/helicopter/example.ts) creates a fresh world. For an existing initialized Rapier world with a 120 Hz clock and an identity scene root, integrate the installed files in the consumer's `src` directory.

```ts
import type RAPIER from '@dimforge/rapier3d-compat'
import type { Scene } from 'three'
import { createHelicopter, type HelicopterInput } from './open-mechanics/modules/vehicles/helicopter/index'
import { createModel } from './open-mechanics/modules/vehicles/helicopter/model'

export function attachAircraft(world: RAPIER.World, scene: Scene) {
  const helicopter = createHelicopter(world, { cruiseSpeed: 8 })
  const model = createModel(scene, { color: '#0869d5' })
  return {
    beforeStep(input: HelicopterInput) { helicopter.step(input) },
    afterStep() { model.update(helicopter.sync()) },
    hook(body: RAPIER.RigidBody) { return helicopter.attach(body, { x: 0, y: 0.98, z: 0 }) },
    release() { return helicopter.release() },
    dispose() { model.dispose(); helicopter.dispose() },
  }
}
```

Call all controllers before each world step. Advance the host world once, then refresh the rig. The optional fourth controller argument `floor(x, z)` gives the skid landing height. Add corresponding solid geometry for the cargo separately. Pass the body's local hoist eye to `attach` when the hook is within 0.96 m of that point. The demo uses a 95 kg dynamic box with its eye 0.98 m above the centre. The cable only pulls. It pays out between 1.35 and 8 m. Releasing preserves momentum. The host keeps ownership of the body.

For a custom rig, place the origin between the skids, +Y up and −Z forward. Copy `state.position` and `state.rotation` onto the fuselage. Spin the main rotor around local Y by `state.rotor` and the tail rotor around X by `-state.tailRotor`. Both are radians. Draw the cable between world points `state.anchor` and `state.hook`. The fairlead is 0.54 m above the skid origin. Copy the pose if keeping prior frames.

The controller models assisted arcade flight. A kinematic aircraft applies one-way spring tension to dynamic cargo. It samples one landing height and skips rotor collision, ground effect and detailed lift aerodynamics. The demo's harbor corridor and automatic mission are separate from the installed code.
