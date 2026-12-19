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

The reference game animates the skater separately from the board. Its rig has a baked timeline with ranges for the push, the recovery of the rear foot, deep turns, ollies, landing compression, slides and falls. The game blends those poses according to contact and speed. The [catalog rider](../modules/vehicles/skateboard/demo/rider.ts) is a simpler procedural character. The installer supplies the board controller. A host can use a different rider without changing physics.

For a rig with independently licensed clips, orient its parent from the board normal and heading. Keep the feet relative to the deck. Sample the push clip at `pushPhase`, blend the riding pose by `lean` and `crouch`, and use `charge` to anticipate an ollie. Detect takeoff and touchdown from changes in `grounded`. Compare the velocity just before contact to vary landing compression. Reset the prior contact state when resetting the board. The street controller does not signal a fall or trick sequence.

The private reference project can rebuild its authored poses without motion transfer using its Blender builder's `--authored` option. A rebuild rewrites files, so use an isolated copy. Excluding transferred motion still leaves the authorship and distribution of each rig, mesh, clip and texture to review.

## Playtest

1. Hold W straight ahead from reset. Watch the rear foot push, then the wheels leave the orange lip and reconnect on the flat. Hold S to stop.
2. Reset and alternate A and D while pushing. Compare a tap with a longer carve. Tuck with Shift and check the turn tightens at speed.
3. Hold Space for half a second and release on flat ground. Compare the apex with a tap. Try lowering full ollie speed, then reset defaults.
4. On touch screens use the stick up to push, down to brake and sideways to steer. Hold and release Ollie. A standard gamepad uses the left stick and bottom face button.

## Redistribution boundary

The original project has no blanket code license. Its asset notes record CC0 source meshes and separate project-specific rigging. Its motion and sound notes explicitly flag synthetic reference tracks for distribution review. No original code, rider meshes, clips, audio, level data, project files or captures are included here. The TypeScript implementation and procedural park are new work. Before publication, have the owner review provenance and approve the release. Recheck rights separately before adding any outside assets in the future.
