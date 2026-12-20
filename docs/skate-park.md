# Skate park extensions

**Design proposal.** Curved rails, reusable jump profiles and a dedicated halfpipe are planned. The names and data below describe future work. For the current public API, see [Skateboard](skateboard.md) and [Rail Grinding](rail-grind.md).

## One rider and one contact decision

Keep [Skate Pack](rail-grind.md#skate-pack) in charge of the 120 Hz update. The host supplies one input sample, world and camera. Each terrain or rail query should report a candidate contact with a stable feature ID, fraction of the tick, world point in metres, unit normal and tangent. Resolve the earliest valid contact along the board's path. For simultaneous hits, prefer an explicitly requested and reachable grind, then the smallest contact error, then a stable ID. Commit the result once.

This requires a change at the boundary between the [board](../modules/vehicles/skateboard/index.ts) and the [grind controller](../modules/vehicles/rail-grind/index.ts). Today a ground landing can finish the airborne tick before the rail probe runs. Test a rail just above a landing ramp so a fast descent cannot skip it or count two landings.

During free flight, pass the estimated time to the next reachable contact to Air Spin and the flip animation. If the target changes, adjust the remaining rotation without rewinding it. Only a confirmed landing can complete a trick. Keep rider yaw, deck roll and travel velocity separate so a 360° kickflip leaves the camera following the jump.

## 1. Curved rails

Keep the straight `Rail` input with `id`, `start` and `end` and its [existing limits](rail-grind.md#rail-contract). Add a separate path input for an open, static curve along the top of the bar. Start with a level circular arc, then test an S-bend before adding changes in grade.

- Build a table of cumulative distances at setup. Sample the point, tangent and local side at distance `s` in metres. Advance along the curve by signed distance. A 90° turn of radius 4 m should cover about 6.28 m from end to end in either direction.
- Use one rail ID throughout the curve. Apply endpoint clearance only at the two physical ends. Passing an internal sample must preserve the balance, combo and contact distance.
- Sweep nearby spans with the [probe](../modules/vehicles/rail-grind/rail.ts). Refine the landing on the curve and aim [assistance](../modules/vehicles/rail-grind/magnet.ts) along the tangent there. Reject duplicate points, sharp reversals and ambiguous self-intersections in the first version.
- On pop, release along the current tangent. A curved rail can turn away underneath the rider. Predict the actual return crossing before showing that a regrind is possible. Exit should skip the entire bar until ground contact.
- Derive [visible metal and sparks](../modules/vehicles/rail-grind/demo/track.ts) and [kinematic fall colliders](../modules/vehicles/rail-grind/demo.ts) from the same path. Check that both trucks clear nearby posts on tight bends. Keep bars out of the board's fixed terrain queries.

## 2. Ramp jumps

The [demo park](../modules/vehicles/skateboard/demo/park.ts) already extrudes distance and height pairs across a width and uses the resulting vertices for a Rapier triangle mesh. Extract this into a reusable profile with an ID, origin, heading, width, ordered knots and explicit lip and landing spans. Use metres and radians. Build the Three.js surface and fixed collider from one transformed profile.

| Practice line | What to verify |
| --- | --- |
| Bank | Roll partway up and back down. Preserve contact through the stall and turn the camera once. |
| Kicker to flat | Carry the incoming tangent velocity off the lip. Compare coasting, an early ollie and a charged ollie at the lip. Apply lift once. |
| Tabletop | Keep slow riders rolling across the deck. Check a faster jump that clears the deck and lands on the downslope. |
| Gap to bank | Try a short landing, a clean transition and an overshoot. The prediction must respect the width and ends of the receiving ramp. |
| Kicker to rail | Spin and flip onto the rail, then jump to the bank. Verify the order of contacts and repeat with assistance off. |

## 3. Halfpipe as a separate module

The street probe requires an upward normal component of at least 0.55. Its front bumper treats steeper faces as obstacles. A vertical transition also breaks the assumption that landing time can be estimated by dividing by the upward normal component.

Give a future `halfpipe` module its own profile and support calculation. Define flat length, transition radius, vertical extension, width and deck depth in metres. Track distance along the cross-section and distance parallel to the coping. Use the local tangent and inward normal on the walls. Project gravity onto the tangent and preserve speed along the coping. Suspend the street probes only for the wall under active support.

Start with an unpowered run between the two walls. The rider should reverse below the lip at low speed, with no speed gain over repeated passes. Then add a lip release with world velocity and a swept return to the finite surface. Handle the deck, the open ends and a missed return explicitly. Treat coping grinds as an optional handoff to Rail Grinding. Keep the halfpipe independently installable and give it its own demo and tests.

## Verification and cleanup

Repeat each line with identical input timing at 30, 60, 120 and 240 Hz. Record contact IDs, speed, heading, landing count and position. Inspect the actual board, camera and support geometry in the browser. Reset mid-turn and mid-flight to clear pending contacts and trick choices. On disposal, remove only the meshes, colliders and listeners created by the extension. Check that the host world remains usable and that the original straight-rail tests still pass.
