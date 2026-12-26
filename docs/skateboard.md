# Skateboard reference and scope

For the optional physics-driven fall, see [Active Ragdoll](active-ragdoll.md). Its demo binds Space to falling. The standard skateboard demo keeps Space for the ollie.

[Rail Grinding](rail-grind.md) combines the two controllers and keeps the ollie input. For another external support, set the board's outgoing velocity, then call `board.releaseSupport()` once when it leaves the support. Pass `true` for a new pop. This starts the next airborne phase without carrying over the entry jump's timing.

The owner’s existing local project contains both a Rust / Bevy / Rapier controller and an Unreal prototype. Inspection was read-only. The street behavior in the Rust controller was selected because it has dedicated steering and push tests. The reference snapshot was `a7ecd05`, particularly `src/skate.rs` and `src/skate/carve.rs`.

## Behavior to retain

* A 120 Hz physics clock, gravity of 14 m/s² and speed-sensitive steering. Short taps release quickly. The stance tightens the turn in a crouch.
* A push every 0.48 s, adding up to 2.48 m/s. At the current defaults, auto-pushing stops at 9 m/s and resumes below 8 m/s. Keep pushing to accelerate through turns and tucks. Cornering grip defaults to 13.8 m/s². Holding the brake adds 10 m/s² deceleration.
* Hold to load an ollie, release to pop. Charge saturates at 0.46 s, raising takeoff from 3.10 to 5.32 m/s. Momentum carries the board up a bank and off its lip.

These numbers are game tuning. They have no experimental or engineering validation.

## Using the module

Call `createSkateboard(world)` after stepping a Rapier world containing static, non-sensor terrain. See [the standalone example](../modules/vehicles/skateboard/example.ts). The ground probe expects continuous banks with an upward normal component of at least 0.55. Narrow obstacles, moving surfaces and overhead obstructions are outside its scope. The browser demo includes a jump ramp, two funboxes and curved banks. The street subset omits scoring, grinds, grabs and full vert controls.

Advance with seconds and analog `push` and `brake` in [0, 1], `steer` in [−1, 1], plus `tuck` and `ollie` booleans. Use positive steering for right turns, starting toward −Z. Heading is clockwise in radians. `state.position` is the contact point in metres. Copy it each frame rather than mutating state. Align the board's up vector to `state.normal`. `state.lean`, `state.pushPhase`, `state.charge` and `state.airTime` drive animation. The controller never advances or frees the host world.

## Air Spin

Use [Air Spin](../modules/movement/air-spin) on its own for a rider pivot in another game. For the skateboard it is already installed with the board. See the [controller guide](skate-controls.md) and [three-trick line](skate-controls.md#link-three-tricks-in-rail-grinding).

```sh
npm run om -- add air-spin@0.1.0 --project ../game --dry-run
npm run om -- add air-spin@0.1.0 --project ../game
npm run om -- check --project ../game
```

The [minimal example](../modules/movement/air-spin/example.ts) requires only TypeScript. Give each rider one controller. In Three.js, put the rider and deck under a common pivot. Travel, collisions and the chase camera stay on the parent. Select signed degrees once, call `spin.launch(expectedFlightSeconds)` at takeoff, then assign `pivot.rotation.y = -spin.advance(seconds).yaw` each frame. The angle is cumulative in radians. Keep any local deck flip below this pivot. If a rail or platform will be reached earlier, pass the remaining time to `spin.anticipate(secondsToContact)`. On first contact assign `pivot.rotation.y = -spin.land().yaw`.

The [Skateboard example](../modules/vehicles/skateboard/example.ts) uses `board.advance(seconds, { spin: -180, flip: 'Kickflip' })` for the frame that selects the combo. Hold and release Ollie normally. A ramp lip can also launch the queued move. The board owns takeoff, rotation and ground contact. A custom support must advance only its own clock, set the board's outgoing velocity and call `board.releaseSupport(true)` on a pop. For a raised catch, notify both `board.spin` and `board.air` with `anticipate` and `land`. Skate Pack handles this for rails.

- Negative turns left, positive turns right. Use `board.spin.tap(-1)` or `tap(1)` for individual presses. Direct `spin` inputs expect degrees. Send only one representation per press.
- A completed 180° swaps the leading foot. A 360° preserves it. Read `state.spin.switched` and `state.spin.landed` at contact. The default animation takes up to 620 ms and reserves 40 ms before landing. Settings apply on the next launch. An early second tap can extend a 180° while retaining the current yaw.
- Rotations with less than 160 ms available cannot start. A landing before 97% completion restores the starting yaw and earns no spin. The assisted timing uses estimated terrain height. An unexpected step can interrupt the turn.

## Flips and follow camera

Tap **F** or **Flip** before releasing an ollie. Center chooses Kickflip, left Heelflip and right Shove-it. The west face button (**□ / X**) works with the D-pad or left stick. Use **Play ollie** and tap Flip during the approach to study the motion at 0.6× speed.

Pass `flip: 'Kickflip'`, `'Heelflip'` or `'Shove-it'` once on press. The [aerial controller](../modules/vehicles/skateboard/aerial.ts) stores the choice through the load and consumes it on pop. During flight a first selection is accepted for up to 200 ms with at least 220 ms left on the trick clock. It ignores further presses until landing. The clock allows at most 590 ms to complete the trick. The deck rotates independently of both boots. The pop and landing trajectories are unchanged.

- Read `state.air.queued`, `active`, `landed` and `count` for the current session. The last landed trick clears on the next pop. Count increments on support contact after the spin finishes. Reset clears the count.
- Sample `motion.aerial` and `motion.aerialProgress` (0–1) on the board's clock. A landed shove-it toggles `motion.deckReversed`. Apply that half turn locally to the deck after the animated spin to keep asymmetric artwork facing the correct end.
- For external supports, use `board.air.select(name)` to queue a flick while the board clock is paused. Use `board.releaseSupport(true)` to launch, `board.air.anticipate(secondsToContact)` to shorten the animation for a raised landing and `board.air.land()` once the host confirms contact. [Rail Grinding](rail-grind.md#flip-in-switch-and-flip-out) handles this automatically.
- Import `createSkateChase` from [./chase](../modules/vehicles/skateboard/chase.ts). Call `chase.follow(seconds, state, orbit)` each render to get a right-positive heading in radians. Subtract `orbit.yaw` when positioning the camera. The optional mutable orbit uses `yaw`, `pitch` and `looking`. Active dragging and stationary views hold their angle. After 750 ms without camera input while moving, yaw eases toward center. For independent orbit control omit this argument. Call `chase.reset()` on respawn.
- The camera follows horizontal velocity. It holds through a stall, waits for sustained reverse travel above 0.55 m/s for 80 ms and then turns at up to 7 rad/s. On the next push while coasting backward on level ground, a 275 ms sliding turn lets the skater face forward again. Custom rigs can subtract `motion.revert` from `state.heading` for the same transition.

## Rider animation

The installer includes the [board](../modules/vehicles/skateboard/index.ts), [motion cues](../modules/vehicles/skateboard/motion.ts) and an optional [procedural rider](../modules/vehicles/skateboard/rider.ts). Import `createRider` from the module's `./rider` file. Add `rider.root` to a lit Three.js scene and call `rider.pose(board.advance(seconds, input))` before each render. The pose is a read-only sampling operation. On reset, call `board.reset()` and `rider.pose(board.state)` to display the initial pose immediately. `rider.dispose()` detaches the group and releases its meshes' geometry and materials. Keep the host's meshes outside this group.

For custom rigs, read `state.motion` after stepping. Store a copy if keeping a history. The optional rider uses two equal-length links per leg and adjusts the hip height to keep both targets reachable. The board pitches independently of the torso. The controller has no rig or renderer dependency.

### Changing the look

The demo starts with **3D Stylized**, an original red panda in a seaside park. Choose **3D Simple** to see the city park and the original rider. Switch during **Play ollie** to compare poses at the same speed. Both looks follow one board, camera and physics world. The first switch builds a second scene and keeps it in memory until teardown. A slower device may pause briefly during shader compilation.

For an installed module, `createRider()` keeps the original Simple default. Use `createRider('stylized')` to opt into the panda. Each body section moves in 3D. The face, hoodie patches, shoes and board use colored geometry and a small light ramp. WebGL adds an amber edge highlight. The host supplies lights and the environment. The demo parks and its style switch stay in the repository.

The [Blender workflow](../scripts/panda/README.md) covers two separate edits. To reshape the head, edit the subdivision cages and bake them into the installed mesh format. The browser projects the smile and cheek markings onto that surface and squints the eyes on landing. For motion editing, export the 25-bone weighted panda and rigid skateboard to Blender. The four optional IK controls start at zero influence. The GLB contains sampled animation. Editing the clip has no effect on the playable controller. For a different character, use the [rigging guide](characters.md) and drive the poses from `state.motion`.

To swap an installed rider, keep the board running and pose the new rider before the next draw.

```ts
let rider = createRider('simple')
scene.add(rider.root)

function changeLook(look: 'simple' | 'stylized') {
  const next = createRider(look)
  next.pose(board.state)
  scene.add(next.root)
  rider.dispose()
  rider = next
}
```

Continue calling `rider.pose` after each update. Dispose the current rider on teardown. The two built-in models share hand, knee and foot targets. Their proportions and the shape of their soles differ. For a custom character, see the [rig integration guide](characters.md).

### Motion cues

| Cue | Meaning |
| --- | --- |
| `phase` | `ride`, `push`, `load`, `pop`, `float`, `descend` or `land`. The phase is a visual label. A rail trick or crash has no representation here. |
| `planted`, `weight`, `reach` | Rear shoe on the ground, weight shift over the support leg, and extension away from the deck. The two blend factors range from zero to one. |
| `sweep`, `heel` | Offset along the deck's local Z axis and extra heel lift, in metres. The push integrates board travel during the same interval that applies acceleration. Straight, level travel gives the best contact. |
| `nose`, `tuck`, `spread` | Positive nose-up pitch in radians and normalized knee and arm cues. Pitch follows takeoff speed and gravity. A ramp launch alone adds no ollie pitch. |
| `impact`, `bend` | Normalized compression after contact and smoothed knee bend. The approach velocity along the surface normal determines compression. |

### Pose the hands and inspect the skeleton

Choose **3D Stylized**, enable **Debug** and drag either paw ring. The mint chain is the front side and the gold chain is the rear. You can hold both rings on a touch screen, or focus one with Tab and use the arrow keys. Release to resume the riding pose. Orbit the camera if one paw is behind the body. Choose **Play ollie** with Debug on to inspect the same joints through each phase. Simple shows the collision geometry in Debug.

The skin and outline use the same Three.js skeleton. Read it through `rider.skeleton` on the stylized rider. The simple rider leaves it undefined. Both accept optional `frontHand` and `rearHand` points on each call to `pose`. The points use metres in `rider.root` space. At zero heading, forward is −Z and up is +Y. The arm lengths are 0.285 m and 0.270 m. Each elbow bends toward a preferred direction and reach stops at the arm's limits. The solver has no grip orientation, body collision or joint angle limits.

```ts
const reach = { frontHand: new Vector3(-0.35, 1.29, -0.42) }
rider.pose(board.state, reach)
rider.root.updateMatrixWorld(true)
const paw = rider.skeleton?.getBoneByName('hand_front')
const point = paw?.getWorldPosition(new Vector3())
// Omit reach on the next sample to hand control back to the riding animation.
```

For a world-space target on a moving board, pose once without targets, update the root's world matrix, transform a copy of the target through `rider.root.worldToLocal` and pose the same state with that point. Advance the physics clock only once. The four extremity chains use the same [two-bone solver](../modules/vehicles/skateboard/twoBone.ts). Import it separately from `./twoBone` to solve another pair of links without React, Rapier or a skateboard.

```ts
const solve = createTwoBoneIK(0.285, 0.27)
const elbow = new Vector3(), wrist = new Vector3()
const reached = solve(shoulder, goal, poleDirection, elbow, wrist)
```

Use one coordinate space, a pole direction relative to the shoulder and two distinct output vectors. An unreachable goal returns `false` and writes the nearest reachable wrist. Invalid lengths and non-finite coordinates throw. On the skateboard, the back boot follows ground speed through contact. Once the heel rises, the rig shortens the follow-through of long pushes and eases the deck roll back in over 65 mm.

### Motion study

An AI coding assistant reviewed stills sampled locally from seven synthetic MiniMax H3 practice clips. These are qualitative visual observations. The demo uses independently written procedural functions and the simulated board clock. It includes no reference frames, tracked coordinates, animation files, model weights or recorded sound. The approximate times below refer to separate study clips, each starting at zero.

* **Push.** Around 0.75 s, the weight moves over the forward foot. The other shoe reaches down beside the deck and sweeps back. The heel comes up before that foot returns. The arm on the pushing side comes forward as the leg goes back.
* **Ollie.** Around 1.1 s the shoulders lower. Near 1.4 s the forward knee rises ahead of the trailing leg. The arms open as the deck climbs. The clip briefly shows an inconsistent deck rotation. The demo keeps the grip surface facing the feet and levels the board before descent.
* **Landing.** The wheels meet the surface around 1.4 s. The knees keep bending briefly, then the arms settle as the rider stands up. The simulated impact reaches its peak after contact.
* **Other studies.** The heelflip shows a longer outward leg extension than the kickflip. The grab folds the torso toward the deck with one hand low and the opposite arm high. The rail clip starts already balanced with small corrections at the knees and shoulders. These four tricks remain outside this test.

For a rig with independently licensed clips, orient its parent from the board normal and heading. Keep the feet relative to the stance so that only the deck spins. Sample the push clip at `pushPhase`, blend the riding pose by `lean` and `crouch`, and use `charge` to anticipate an ollie. Detect takeoff and touchdown from changes in `grounded`. Compare the velocity just before contact to vary landing compression. Reset the prior contact state when resetting the board. Active Ragdoll handles falls separately.

The private reference project can rebuild its authored poses without motion transfer using its Blender builder's `--authored` option. A rebuild rewrites files, so use an isolated copy. Excluding transferred motion still leaves the authorship and distribution of each rig, mesh, clip and texture to review.

## Playtest

Choose **Play ollie** to watch a side view at 0.6× speed. Default settings produce two pushes on flat ground. Try changing Full ollie speed and compare the time to level out and the depth of the landing. **Stop preview** resets the demo. A movement input or camera drag returns control at the current position.

1. Hold W straight ahead from reset. Watch the rear foot push, then the wheels leave the orange lip and reconnect on the flat. Hold S to stop.
2. Reset and alternate A and D while pushing. Compare a tap with a longer carve. Tuck with Shift and check the turn tightens at speed.
3. Hold Space for half a second and release on flat ground. Compare the apex with a tap. Try lowering full ollie speed, then reset defaults.
4. On touch screens use the stick up to push, down to brake and sideways to steer. Hold and release Ollie. A standard gamepad uses the left stick and bottom face button.

## Redistribution boundary

The original project has no blanket code license. Its asset notes record CC0 source meshes and separate project-specific rigging. Its motion and sound notes explicitly flag synthetic reference tracks for distribution review. No original code, rider meshes, clips, audio, level data, project files or captures are included here. The TypeScript implementation and procedural park are new work. The project owner approved publication of the SceneBricks implementation on 2026-12-26. This approval covers only the work included here. Review rights separately before adding any external media or source files.
