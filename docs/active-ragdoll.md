# Active Ragdoll

![The rider reaches for the ground as the board rolls away](../apps/website/public/thumbnails/active-ragdoll.jpg)

Choose **Play fall** in the module page to see the approach, spill and recovery at 0.65× speed. The preview runs the [same inputs](../modules/physics/active-ragdoll/demo/replay.ts) used to generate the optional Blender take. Press **Fall** or Space for a manual fall at normal speed. Hold W to push, A or D to turn, S to brake and Shift to tuck. On a phone, use the stick and the Fall button. Drag the background to orbit.

Try lowering **Brace strength** to zero and replaying. The angular drives switch off, but the limbs stay joined. Compare where the first paw contacts the park. A short burst marks a collision reported by Rapier. A fall can miss the paws altogether. **Launch speed** changes the next release. **Get-up duration** changes how quickly the rider recovers.

## Install in a Three.js project

From a reviewed checkout, preview and install both locked modules. Replace `../game` with the project directory.

```sh
npm run om -- add active-ragdoll@0.1.1 --project ../game --dry-run
npm run om -- add active-ragdoll@0.1.1 --project ../game
npm install --prefix ../game --ignore-scripts
npm run om -- check --project ../game
```

See the [complete example](../modules/physics/active-ragdoll/example.ts) for scene creation and cleanup. From a file under the consumer's `src/`, import the installed factories like this.

```ts
import { createActiveRagdoll } from './open-mechanics/modules/physics/active-ragdoll'
import { createSkateboard } from './open-mechanics/modules/vehicles/skateboard'
import { createRider } from './open-mechanics/modules/vehicles/skateboard/rider'

// Use an initialized Rapier world with fixed terrain. Call world.step() once
// after adding terrain so that the controller can find it.
const board = createSkateboard(world)
const rider = createRider('stylized')
scene.add(rider.root)
const fall = createActiveRagdoll(world, board, rider, { balance: 0.75 })

// Call this from the host's animation loop before rendering.
function update(seconds: number, push: number, steer: number, fallPressed: boolean) {
  const state = fall.advance(seconds, { push, steer, fall: fallPressed })
  camera.lookAt(state.focus)
}
```

Use a dedicated static world and a unit-scale scene with identity parent transforms. The demo uses gravity of −14 m/s². Give the fall controller exclusive ownership of simulation and posing. Calling `board.advance`, `rider.pose` or `world.step` in parallel will produce conflicting results. During a fall, `board.state` holds the last ride sample. Follow `fall.state.focus` for the moving body. The host can still map a separate action to `ollie`.

## What drives the pose

| Phase | Behavior |
| --- | --- |
| Ride | The standard skateboard solver owns the rider. A rising edge on `fall` or a hard frontal impact against a fixed obstacle releases the rider. |
| Brace and fall | Eleven linked dynamic bodies take over the skeleton. A twelfth body carries the loose deck. Damped torque impulses move the arms toward a bracing pose. The physics world steps at 120 Hz. |
| Down | The drives soften. The controller probes below the pelvis for a surface to stand on and falls back to the release point if it misses. |
| Rise | The module removes the temporary bodies and ten joints. A procedural crouch blends the pose back into riding. Angular limits keep the boots and knee pads clear of the landing plane while the board slides home. |

`handContact` latches the first paw hit. `contactPoint` stores its world position. `peakImpact` tracks the largest observed incoming normal speed in m/s. These readings and the elapsed time remain available after recovery until reset or the next fall. The state and its vectors are reused. Clone vectors when retaining snapshots.

Use `fall.reset()` to interrupt any phase. On teardown call `fall.dispose()`, `rider.dispose()`, `board.dispose()` and `world.free()` in that order. Only free resources you own.

## Limits and checks

The experimental module uses the skateboard panda's proportions and bone names. Simplified colliders ignore self-contact and the loose board. The tail follows the rig. Contacts, joint angles and clearance can look wrong on steep ramps, near edges or in extreme poses. Recovery is assisted. The controller advances the entire world during physics, so independent dynamic actors need separate scheduling. A single call consumes at most 250 ms.

Run `npm test -- modules/physics/active-ragdoll` for contact, frame rate, replay, deck alignment, obstacle and disposal checks. Run `npm run verify` for the full catalog and Playwright suite. With the production build and local Chrome, `npm run profile -- --fall` measures ten seconds including the idle period after recovery. The [Blender instructions](../scripts/panda/README.md#export-a-fall) cover the offline scene, animation and sampled geometry check.
