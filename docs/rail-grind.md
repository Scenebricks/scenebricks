# Rail Grinding

![The red panda sliding sideways on the nose of the skateboard](../apps/website/public/thumbnails/rail-grind.jpg)

Choose **Ride rail** in the scene for a timed approach and ollie. You take over as soon as the board catches the rail. For a demonstration, choose **Play grind**. The preview uses the regular inputs at 0.85× speed and can countersteer. Steer or jump to interrupt it.

The default **Noseslide** puts the board across the rail with the front foot over the nose. The camera trails the direction of travel. **Nose points** sets the side relative to travel. The vertical gauge sits on the tail side and follows its height. With the nose pointing right, D lifts the tail and A lowers it. Reverse the inputs for a left-facing nose. Read the tilt of the board, shoulders and arms to judge how far to lean.

**50-50** rides both trucks along the rail. The meter is horizontal and follows left and right lean. A trick or side change takes effect on the next catch, including after a hop. Difficulty changes take effect immediately. On phones and in fullscreen the three choices live in the player toolbar.

| Difficulty | What to expect |
| --- | --- |
| Easy | Practice the whole bar. Steering cannot tip the rider off and braking cannot stall an attached board. You can still jump out or miss the approach. |
| Normal | A broad green target and a short chance to recover at the edges. Use brief corrections. |
| Expert | Stronger sway, less assistance and a shorter recovery window. |
| Ridiculous | The least assistance, strongest sway and shortest recovery window. The meter and numeric balance readout disappear. The simulation still reports balance to its host. |

## Playing on the bar

| To try | Action |
| --- | --- |
| Balance | Tap A or D, or nudge the left stick sideways. Steer back toward the green band. The Balance assist slider adjusts damping and self-centering outside Easy. |
| Jump back on | Hold Space or Ollie with the stick centered. Release when **Release to regrind** appears. Leave enough rail ahead to land again. |
| Jump off | Tap Space or Ollie. To choose the exit side, steer as you release. Holding longer with sideways input gives a higher exit. |
| Recover | Outside Easy, stay off balance too long or brake to a stall. The rider transfers to Active Ragdoll, recovers and can skate away. |

## Ride it yourself

Reset, click the scene and hold W straight ahead. Hold Space as you cross the white arrows. Release at the yellow stripe when **Release now** appears. You can release W once airborne. Aim along the bar and let the board descend onto it. Push the stick up and use a second finger on Ollie for touch controls. A standard gamepad uses the left stick and bottom face button.

Changing skateboard speed, impulse or ollie height changes the timing. Reset defaults to return to the painted approach. A direct rolling hit at speed can trigger a fall. You can drag to orbit the camera and use Debug to inspect the skeleton and control state.

## Add the controller

Run the following from a reviewed checkout. Replace `../game` with the path to the host project. Keep all three modules on one Git revision so Skateboard provides the support-release API.

```sh
npm run om -- add rail-grind@0.2.0 --project ../game --dry-run
npm run om -- add rail-grind@0.2.0 --project ../game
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
const grind = createRailGrind(board, fall, rider, rails, {
  trick: 'Noseslide', noseSide: 'Right', difficulty: 'Normal',
})
grind.reset({ x: 0, y: 0, z: 17.5 })

function update(seconds: number, push: number, steer: number, ollie: boolean) {
  const state = grind.advance(seconds, { push, steer, ollie })
  if (state.phase === 'bail') camera.lookAt(fall.state.focus)
}
```

Give `grind.advance` exclusive ownership of the simulation and pose updates. It uses 120 Hz steps and caps a single elapsed sample at 250 ms. The skateboard and fall controller share one dedicated world. The demo uses gravity of −14 m/s². Keep scene parents at identity. Dispose the grind controller first, then the fall controller, rider and board. The world stays with its owner.

## Rail contract

- Supply unique IDs and the two endpoints of each bar's **top surface** in world metres. The constructor copies the segments. Rails are straight and static, at least 0.6 m long with a grade up to 50%. Both travel directions work.
- The probe sweeps the support plane through the rail top on descent. A catch requires horizontal speed of at least 1.25 m/s, alignment within 28°, a crossing at least 0.18 m from an end, and a lateral miss within Catch radius. The closest candidate wins a simultaneous crossing. The simulation origin follows the centreline 33.5 mm below the rail top along the surface normal. Heading follows travel. The rider turns around a local nose contact at (0, 0.10, −0.40) m. A short ballistic prediction sets up the airborne pose. Only an actual crossing attaches the player.
- Steering changes the balance rate. Gravity along the slope, Rail friction and braking change speed. A neutral hop requires at least half charge (22 ticks at 120 Hz) and absolute steering below 0.2 at release. Read `state.hopReady` for this input condition. The board still has to meet the catch criteria on descent. Short taps and directed pops skip that bar until the wheels return to terrain.
- Read `grind.state.phase` for ride, grind or bail. `railId` is populated while attached. The signed `balance` spans −1 left to +1 right. For a vertical gauge, use `state.noseSide === 'Right' ? state.balance : -state.balance` for normalized tail lift. `distance` counts metres from the most recent catch. `exit` can be end, pop, balance, stall or impact. Values are updated in place. Copy values you intend to retain.

Version 0.2.0 defaults to Noseslide. Set `trick: '50-50'` for the previous stance. Use Skateboard and Active Ragdoll 0.1.1 from the same checkout. For the previous complete behavior, inspect `npm run om -- history rail-grind` and install 0.1.0 from a matching revision in a separate project.

The host supplies visible meshes. The demo adds a kinematic Rapier bar and posts for dynamic falls, keeping them out of the skateboard's fixed-ground queries. Adding the rail as fixed terrain can make the board treat it as a ramp. See [the demo](../modules/vehicles/rail-grind/demo.ts) and [track geometry](../modules/vehicles/rail-grind/demo/track.ts).

## Limits and verification

Nose and truck alignment use an assisted constraint. The approach detector handles rolling impacts and descending catches. It can miss slow bumps and airborne side strikes. There is no detailed wheel contact, moving bar or curved path. The [fall controller's limitations](active-ragdoll.md#limits-and-checks) still apply. High drag or a low ollie can stop the preview early.

Run `npm test -- modules/vehicles/rail-grind` and `npm run verify`. With a production build and local Chrome, `npm run profile -- --grind` measures the replay and the short idle period at the end. Follow the [offline export](../scripts/panda/README.md#export-the-50-50) to review the contact in Blender or load the baked take in a GLB viewer.
