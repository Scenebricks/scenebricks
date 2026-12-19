# Skateboard reference and scope

The owner’s existing local project contains both a Rust / Bevy / Rapier controller and an Unreal prototype. Inspection was read-only. The street behavior in the Rust controller was selected because it has dedicated steering and push tests. The reference snapshot was `a7ecd05`, particularly `src/skate.rs` and `src/skate/carve.rs`.

## Behavior to retain

* A 120 Hz physics clock, gravity of 14 m/s² and speed-sensitive steering. Short taps release quickly. The stance tightens the turn in a crouch.
* A push every 0.48 s, adding up to 2.48 m/s. Auto-pushing stops at 8.25 m/s and resumes below 7.30 m/s. Holding the brake adds 10 m/s² deceleration.
* Hold to load an ollie, release to pop. Charge saturates at 0.46 s, raising takeoff from 3.10 to 5.32 m/s. Momentum carries the board up a bank and off its lip.

These numbers are game tuning. They have no experimental or engineering validation.

## Redistribution boundary

The original project has no blanket code license. Its asset notes record CC0 source meshes and separate project-specific rigging. Its motion and sound notes explicitly flag synthetic reference tracks for distribution review. No original code, rider meshes, clips, audio, level data, project files or captures are included here. The TypeScript implementation and procedural park are new work. Before publication, have the owner review provenance and approve the release. Recheck rights separately before adding any outside assets in the future.
