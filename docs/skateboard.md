# Skateboard reference and scope

The owner’s existing local project contains both a Rust / Bevy / Rapier controller and an Unreal prototype. Inspection was read-only. The street behavior in the Rust controller was selected because it has dedicated steering and push tests. The reference snapshot was `a7ecd05`, particularly `src/skate.rs` and `src/skate/carve.rs`.

## Behavior to retain

* A 120 Hz physics clock, gravity of 14 m/s² and speed-sensitive steering. Short taps release quickly. The stance tightens the turn in a crouch.
* A push every 0.48 s, adding up to 2.48 m/s. Auto-pushing stops at 8.25 m/s and resumes below 7.30 m/s. Holding the brake adds 10 m/s² deceleration.
* Hold to load an ollie, release to pop. Charge saturates at 0.46 s, raising takeoff from 3.10 to 5.32 m/s. Momentum carries the board up a bank and off its lip.

These numbers are game tuning. They have no experimental or engineering validation.

## Using the module

Call `createSkateboard(world)` after stepping a Rapier world containing static, non-sensor terrain. See [the standalone example](../modules/vehicles/skateboard/example.ts). The ground probe expects continuous banks with an upward normal component of at least 0.55. Narrow obstacles, moving surfaces and overhead obstructions are outside its scope. The browser demo includes a jump ramp, two funboxes and curved banks. The street subset omits scoring, slides, grinds, grabs, flips and the vert controls from the reference.

Advance with seconds and analog `push` and `brake` in [0, 1], `steer` in [−1, 1], plus `tuck` and `ollie` booleans. Use positive steering for right turns, starting toward −Z. Heading is clockwise in radians. `state.position` is the contact point in metres. Copy it each frame rather than mutating state. Align the board's up vector to `state.normal`. `state.lean`, `state.pushPhase`, `state.charge` and `state.airTime` drive animation. The controller never advances or frees the host world.

## Rider animation

The installer includes the [board](../modules/vehicles/skateboard/index.ts), [motion cues](../modules/vehicles/skateboard/motion.ts) and an optional [procedural rider](../modules/vehicles/skateboard/rider.ts). Import `createRider` from the module's `./rider` file. Add `rider.root` to a lit Three.js scene and call `rider.pose(board.advance(seconds, input))` before each render. The pose is a read-only sampling operation. On reset, call `board.reset()` and `rider.pose(board.state)` to display the initial pose immediately. `rider.dispose()` detaches the group and releases its meshes' geometry and materials. Keep the host's meshes outside this group.

For custom rigs, read `state.motion` after stepping. Store a copy if keeping a history. The optional rider uses two equal-length links per leg and adjusts the hip height to keep both targets reachable. The board pitches independently of the torso. The controller has no rig or renderer dependency.

### Changing the look

The demo starts with **3D Stylized**, an original red panda in a seaside park. Choose **3D Simple** to see the city park and the original rider. Switch during **Play ollie** to compare poses at the same speed. Both looks follow one board, camera and physics world. The first switch builds a second scene and keeps it in memory until teardown. A slower device may pause briefly during shader compilation.

For an installed module, `createRider()` keeps the original Simple default. Use `createRider('stylized')` to opt into the panda. Each body section moves in 3D. The face, hoodie patches, shoes and board use colored geometry and a small light ramp. WebGL adds an amber edge highlight. The host supplies lights and the environment. The demo parks and its style switch stay in the repository.

The [Blender workflow](../scripts/panda/README.md) covers two separate edits. To reshape the head, edit the subdivision cages and bake them into the installed mesh format. The browser projects the smile and cheek markings onto that surface and squints the eyes on landing. To study the motion, generate a Blender scene or a GLB from the normal controller and rider. This clip uses rigid parts with keyed transforms. Editing the clip has no effect on the playable controller. For a character with its own skeleton, use the [rigging guide](characters.md) and drive the poses from `state.motion`.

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

### Motion study

An AI coding assistant reviewed stills sampled locally from seven synthetic MiniMax H3 practice clips. These are qualitative visual observations. The demo uses independently written procedural functions and the simulated board clock. It includes no reference frames, tracked coordinates, animation files, model weights or recorded sound. The approximate times below refer to separate study clips, each starting at zero.

* **Push.** Around 0.75 s, the weight moves over the forward foot. The other shoe reaches down beside the deck and sweeps back. The heel comes up before that foot returns. The arm on the pushing side comes forward as the leg goes back.
* **Ollie.** Around 1.1 s the shoulders lower. Near 1.4 s the forward knee rises ahead of the trailing leg. The arms open as the deck climbs. The clip briefly shows an inconsistent deck rotation. The demo keeps the grip surface facing the feet and levels the board before descent.
* **Landing.** The wheels meet the surface around 1.4 s. The knees keep bending briefly, then the arms settle as the rider stands up. The simulated impact reaches its peak after contact.
* **Other studies.** The heelflip shows a longer outward leg extension than the kickflip. The grab folds the torso toward the deck with one hand low and the opposite arm high. The rail clip starts already balanced with small corrections at the knees and shoulders. These four tricks remain outside this test.

For a rig with independently licensed clips, orient its parent from the board normal and heading. Keep the feet relative to the deck. Sample the push clip at `pushPhase`, blend the riding pose by `lean` and `crouch`, and use `charge` to anticipate an ollie. Detect takeoff and touchdown from changes in `grounded`. Compare the velocity just before contact to vary landing compression. Reset the prior contact state when resetting the board. The street controller does not signal a fall or trick sequence.

The private reference project can rebuild its authored poses without motion transfer using its Blender builder's `--authored` option. A rebuild rewrites files, so use an isolated copy. Excluding transferred motion still leaves the authorship and distribution of each rig, mesh, clip and texture to review.

## Playtest

Choose **Play ollie** to watch a side view at 0.6× speed. Default settings produce two pushes on flat ground. Try changing Full ollie speed and compare the time to level out and the depth of the landing. **Stop preview** resets the demo. A movement input or camera drag returns control at the current position.

1. Hold W straight ahead from reset. Watch the rear foot push, then the wheels leave the orange lip and reconnect on the flat. Hold S to stop.
2. Reset and alternate A and D while pushing. Compare a tap with a longer carve. Tuck with Shift and check the turn tightens at speed.
3. Hold Space for half a second and release on flat ground. Compare the apex with a tap. Try lowering full ollie speed, then reset defaults.
4. On touch screens use the stick up to push, down to brake and sideways to steer. Hold and release Ollie. A standard gamepad uses the left stick and bottom face button.

## Redistribution boundary

The original project has no blanket code license. Its asset notes record CC0 source meshes and separate project-specific rigging. Its motion and sound notes explicitly flag synthetic reference tracks for distribution review. No original code, rider meshes, clips, audio, level data, project files or captures are included here. The TypeScript implementation and procedural park are new work. Before publication, have the owner review provenance and approve the release. Recheck rights separately before adding any outside assets in the future.
