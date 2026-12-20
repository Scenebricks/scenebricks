# Rail Grinding

![The red panda balancing on the silver bar with both trucks on the rail](../apps/website/public/thumbnails/rail-grind.jpg)

Choose **Play grind**. The preview runs a real approach, ollie and 50-50 at 0.85× speed. Once you see the meter, try one of these moves.

| To try | Action |
| --- | --- |
| Full grind | Let the default run finish. Both trucks slide along the metal. The rider rolls off and stops on the flat. |
| Balance | Tap A or D, or move the stick sideways. Countersteer toward the centre before the white marker reaches an edge. Lower Balance assist to make the bar harder to ride. |
| Pop out | Tap Space or Ollie on the rail. Hold longer for a higher exit. A sideways input picks the exit side. |
| Fall | Hold a direction too long or brake to a stall. The rider transfers to Active Ragdoll, recovers and can skate away. |

## Ride it yourself

Reset, click the scene and hold W straight ahead. Hold Space as you cross the white arrows. Release at the yellow stripe when **Release now** appears. You can release W once airborne. Aim along the bar and let the board descend onto it. The two hangers under the skateboard carry a 50-50. Push the stick up and use a second finger on Ollie for touch controls. A standard gamepad uses the left stick and bottom face button.

Changing skateboard speed, impulse or ollie height changes the timing. Reset defaults to return to the painted approach. A direct rolling hit at speed can trigger a fall. You can drag to orbit the camera and use Debug to inspect the skeleton and control state.

## Add the controller

Run the following from a reviewed checkout. Replace `../game` with the path to the host project. Keep all three modules on one Git revision so Skateboard provides the support-release API.

```sh
npm run om -- add rail-grind@0.1.0 --project ../game --dry-run
npm run om -- add rail-grind@0.1.0 --project ../game
npm install --prefix ../game --ignore-scripts
npm run om -- check --project ../game
```

The [standalone example](../modules/vehicles/rail-grind/example.ts) includes initialization, a reproducible approach and teardown. The snippet below assumes an initialized Rapier world with fixed terrain, stepped once, and a lit Three.js scene.

```ts
import { Vector3 } from 'three'
import { createRailGrind } from './open-mechanics/modules/vehicles/rail-grind'
import { createSkateboard } from './open-mechanics/modules/vehicles/skateboard'
import { createRider } from './open-mechanics/modules/vehicles/skateboard/rider'
import { createActiveRagdoll } from './open-mechanics/modules/physics/active-ragdoll'

const board = createSkateboard(world)
const rider = createRider('stylized')
scene.add(rider.root)
const fall = createActiveRagdoll(world, board, rider)
const rails = [
  { id: 'pier', start: new Vector3(0, 0.57, 11), end: new Vector3(0, 0.57, 1) },
]
const grind = createRailGrind(board, fall, rider, rails, { assist: 0.65 })
grind.reset({ x: 0, y: 0, z: 17.5 })

function update(seconds: number, push: number, steer: number, ollie: boolean) {
  const state = grind.advance(seconds, { push, steer, ollie })
  if (state.phase === 'bail') camera.lookAt(fall.state.focus)
}
```

Give `grind.advance` exclusive ownership of the simulation and pose updates. It uses 120 Hz steps and caps a single elapsed sample at 250 ms. The skateboard and fall controller share one dedicated world. The demo uses gravity of −14 m/s². Keep scene parents at identity. Dispose the grind controller first, then the fall controller, rider and board. The world stays with its owner.

## Rail contract

- Supply unique IDs and the two endpoints of each bar's **top surface** in world metres. The constructor copies the segments. Rails are straight and static, at least 0.6 m long with a grade up to 50%. Both travel directions work.
- The probe sweeps the truck plane through the rail top on descent. A catch requires horizontal speed of at least 1.25 m/s, alignment within 28°, a crossing at least 0.18 m from an end, and a lateral miss within Catch radius. The closest candidate wins a simultaneous crossing. The Stylized board origin sits 33.5 mm below the bar top.
- During the grind, steering changes the balance rate. Balance assist damps the sway. Gravity along the slope, Rail friction and braking change speed. The board carries its outgoing velocity into free flight. The same bar cannot catch a pop again until the wheels return to terrain.
- Read `grind.state.phase` for ride, grind or bail. `railId` is populated while attached. The signed balance spans −1 to +1. `distance` records metres travelled on the most recent grind. `exit` can be end, pop, balance, stall or impact. Values are updated in place. Copy values you intend to retain.

The host supplies visible meshes. The demo adds a kinematic Rapier bar and posts for dynamic falls, keeping them out of the skateboard's fixed-ground queries. Adding the rail as fixed terrain can make the board treat it as a ramp. See [the demo](../modules/vehicles/rail-grind/demo.ts) and [track geometry](../modules/vehicles/rail-grind/demo/track.ts).

## Limits and verification

Truck alignment and balance use an assisted constraint. The approach detector handles rolling impacts and descending catches. It can miss slow bumps and airborne side strikes. There is no detailed wheel contact, rotating boardslide, moving bar or curved path. The [fall controller's limitations](active-ragdoll.md#limits-and-checks) still apply. High drag or weak assistance can stop the preview early.

Run `npm test -- modules/vehicles/rail-grind` and `npm run verify`. With a production build and local Chrome, `npm run profile -- --grind` measures the replay and the short idle period at the end. Follow the [offline export](../scripts/panda/README.md#export-the-50-50) to review the contact in Blender or load the baked take in a GLB viewer.
