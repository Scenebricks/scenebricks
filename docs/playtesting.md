# Playtesting Open Mechanics

Run `npm run dev` from the repository root after the initial install and registry generation. Open the printed URL, choose Playground and focus the viewport. Restore defaults and reset the simulation before comparing runs. Start with the default camera looking down the path.

## Phone controls

Open Grappling Hook on a phone. Repeat in the embedded view and after pressing Fullscreen. If the browser declines native fullscreen, the stage fills the visible window. The browser may retain its own bars.

1. Hold **Grapple** for two seconds and slide across **Jump** and **Sprint**. The original button should stay highlighted. Check that the rope stays attached, with no selection handles, drag preview or Copy menu. Release outside the button and check the rope detaches.
2. Keep **Grapple** held with the right thumb and use **Reel +** and **Reel −** with the left. Reset, then push the stick and hold **Sprint** together. Drag the unobstructed center to look around. Switch apps while holding a button, return and check for stuck input.
3. Rotate the phone both ways. Check the controls stay clear of the system gesture area. Exit fullscreen. The same scene should remain mounted, the page should scroll again and the installation example should still be selectable.
4. Repeat on the Playground with all extensions enabled. Disable an extension mid-hold and confirm that its button disappears and the remaining controls respond. On Skateboard, hold **Ollie** to charge and release to jump.
5. Try the [rail combo](#rail-combo-on-a-phone) in portrait and landscape. Check that the trick grid, meter, stick and action buttons stay usable with both thumbs on the screen.

Playwright checks touch interaction in Chromium, including simultaneous contacts and cancellation. Desktop WebKit with a phone viewport can check layout and DOM events. Confirm system menus and gesture behavior on an actual iPhone before claiming iOS verification.

### Rail combo on a phone

Tap ↷ twice, then **Tricks → Heelflip**. Confirm a 360° Heelflip into Noseslide. Check that the gauge ends above the spin buttons. Tap ↶ once, then Flip and Exit. Expect a 180° Kickflip out, a **Switch** landing and the opposite foot pushing. Repeat with the opposite directions, hold the spin button to confirm a single press, and check a third tap clears a queued turn.

Open **Tricks**, tap **Heelflip** and watch for **Heelflip → Noseslide** on the first catch. Confirm that **Flip** stays above **Exit** and **Grind** above **Ollie**. Tap Flip, then Ollie to kickflip back onto the bar. Hold the stick right, tap Flip, let go of the stick and tap Exit. Check for **Shove-it** and a ride away on the ground. Repeat in fullscreen. Watch for clipped labels, long-press text selection, accidental steering during the hold or two actions sharing a hit area.

Start with **Side entry** at the default settings. Look for **Rail assist** during the jump, then balance as the rider lands. Reset, set **Rail magnet** to zero and repeat. The unassisted diagonal should miss. Restore defaults and try a free approach from the opposite side. Press Grind as you ollie and watch the board turn onto the bar. With **Auto catch** off, omit Grind to cross the bar without attaching.

1. Open [Rail Grinding](rail-grind.md), select **Easy** and leave **Auto catch** on. Open **Tricks**, then tap ↙ for a left-facing Tailslide. The assisted approach should land on the tail. Look for the vertical gauge on the left, above the stick.
2. While sliding, hold the stick diagonally up and right and tap **Grind** with your other thumb. Expect **Next** to show Boardslide while the rider stays on the tail. Keep steering and tap **Ollie**. The board should jump along the bar and land across its middle. Look for **2×** and a horizontal meter.
3. Release the stick, hold **Ollie** briefly and release while there is still room to land. Tap **Grind** in the air with the stick centered. Expect **3×** and a 50-50. Check that both trucks meet the bar and the distance excludes the time in the air.
4. Steer right and tap **Exit**. Expect the board to land beside the rail on the right. Push forward and skate away. Reset and try the opposite side. Near the end of a run, hold **Ollie** and look for **May miss rail** when there is too little bar left.
5. Switch **Auto catch** off. Choose **Ride rail**, tap **Grind** with the stick left in the air and release both controls. Expect a left-facing Noseslide with the gauge on the right. Queue ↑ with **Grind**, hop and check the front truck lands in a Nosegrind. Hop again with no selection and check that the rail is skipped. On Normal, steer until you fall, then push forward after recovery without a retry prompt.

### Physical gamepads

Use a secure browser context such as localhost. Test a DualSense and an Xbox controller, via USB and Bluetooth where available. Focus the demo and press a button. Select the matching tips below the viewport. Check the [three-trick line](skate-controls.md#link-three-tricks-in-rail-grinding) with the D-pad first and then the left stick. Confirm a held shoulder produces one 180°, two presses give a 360° and holding Flip cannot retrigger on the next hop. Compare camera orbit and balance while queuing the trick. Test disconnect and focus loss. Record controller, connection, browser, OS and whether the browser reports a standard mapping.

### Reusing the controls

In a consumer with a dedicated joystick base and a button of type `button`, bind both to the input sampled by the controller. Use a single target per action.

```ts
const input = createInput(canvas)
const unbindGrapple = input.bindButton(grappleButton, 'grapple')
input.bindStick(stickBase, (x, z) => {
  thumb.style.transform = `translate(${x * 80}%, ${z * 80}%)`
})
// In the frame loop use controller.advance(dt, input.sample(dt)).
// When replacing a control, call unbindGrapple(). On teardown call input.dispose().
```

The bindings capture the first pointer on each control. They release on lift, cancellation, lost capture or window blur. The stick reports normalized axes from −1 to 1, with a dead zone around the center. Disposal restores the original inline styles. See [touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action) and [WebKit’s touch callout](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/-webkit-touch-callout) for browser behavior.

## A continuous route

Use the Third-Person Controller with Double Jump, Wall Climb, Grappling Hook and Swimming enabled. Try the course replay first. It runs real inputs through the current controller and extensions. It is tuned for defaults, so edited parameters can change the result. Orbit freely during playback. Movement, actions, configuration changes and reset interrupt it.

To make the run manually, keep **W** down throughout. Avoid sprinting on this first pass.

1. Move straight ahead. Tap **Space**, release it, then tap again just before the first jump peaks. Look for a second upward impulse before landing.
2. Hold **E** on approach to the marked wall. Keep moving up until both feet clear the ledge. Release **E** on the platform.
3. Near the middle of the platform, face the center ring. Hold **Q**. The actor should hop off the surface and swing beneath the anchor. Release **Q** just past the ring, over the middle of the water. The line disappears and the actor continues forward.
4. Let the actor fall in. Swim to the opposite bank. Hold **E** at the wall and climb back onto the path. Release movement on dry ground.

For a deterministic replay run `npm test -- tests/movement.test.ts`. The test runs the real Rapier capsule on the playground geometry twice, including a reset and a change in extension registration order. The input sequence below uses one-based frame numbers with `actor.advance(1 / 60, actions)`. These are simulation inputs. Wall-clock timing in an interactive browser can differ.

| Frames | Actions held | Expected result |
| --- | --- | --- |
| 1–18 | W | Run from the normal spawn |
| 19–36 | W, plus Space on 19 and 36 only | Two jump events |
| 37–84 | W | Descend toward the wall |
| 85–210 | W + E | Grip, reach the ledge and pull up |
| 211–260 | W + Q | Swing across the edge |
| 261–376 | W | Release, fall and swim to shore |
| 377–496 | W + E | Pull onto land and resume running |

Use the state and event assertions for regression testing. A good screenshot alone cannot verify takeoff, attachment, momentum transfer or a valid landing.

## Focused checks

- **Movement.** Drag to orbit and then run forward. Check camera-relative steering and try **Alt** to walk and **Shift** to sprint. Climb the left stairs and the ramp on the right. Back up toward a tall wall and check the camera moves closer without passing through it.
- **Double Jump.** Hold Space for one takeoff, then try separate taps. Set the total count to one. Run off a ledge and immediately jump to test coyote time. Tap just before landing to exercise the input buffer.
- **Wall Climb.** Hold E to grip. Release W to hang, use A/D to shimmy, S to descend and release E to drop. A grip should only latch to flagged vertical faces.
- **Grappling Hook.** Use Q to attach. R shortens the rope and F pays it out. Release Q on the upswing. Repeat facing away from the ring to check that an anchor behind the camera is rejected.
- **Swimming.** Hold C to dive and Space to rise. Change buoyancy and compare the return to the waterline. In the Swimming demo, hold W to walk out on a submerged ramp. In the playground hold E at the bank to transfer directly from swimming into a climb.
- **Skateboard.** Push with W, carve left and right with A/D, tuck with Shift and brake with S. Compare a quick Space tap with a longer hold and release. Test rolling over a bank, leaving the lip, landing and stopping. At reset, hold W for one second and release. Check that the camera holds on the stall and turns downhill on rollback. Push again on the flat. The rider should turn without a second camera reversal. Try dragging the camera and letting go while coasting.
- **Flips.** Try [the three-flip run](rail-grind.md#flip-in-switch-and-flip-out) with keyboard and standard controller. Press □ or X with the D-pad for Flip. Watch both shoes clear the rotating deck and meet it before contact. Check that flipping does not change the jump arc, the selected grind or the exit side. Test a late press on descent. It should have no effect on the next hop. Repeat in Skateboard with both visual styles.
- **Rail Grinding.** Try every [direction with Grind](rail-grind.md#choose-a-grind). Compare the right-facing Noseslide and Tailslide. D lifts the tail on the first and lowers the nose on the second. Compare the single truck touching the bar in Nosegrind and 5-0. On Easy, hold full steering and brake through the end. Try quick corrections on Expert. On Ridiculous check that the gauge disappears while the rider still tilts. Use Play grind to watch the preset.
- **Keyboard and gamepad.** Hold W and tap ← with G on approach. Look for a left Noseslide. Use S + D with G on the rail to queue a right Tailslide, then tap Space to switch. Press E to exit. Repeat with the left stick forward and D-pad left plus △ or Y. Queue a diagonal trick, hop with × or A and exit with ○ or B. Check that a short Ollie while leaning still follows the rail.
- **Skate Pack.** Install the [optional pack](rail-grind.md#skate-pack) into a clean Three.js project. With Auto catch disabled, queue a switch on the rail, hop and override it in the air. Check that `combo` increases once on landing and `comboDistance` stays constant in flight. Exercise a directed `exitRail`, reset during a hop and dispose the pack before freeing the host world.
- **Visual styles.** In Explore, filter by 3D Stylized and open Skateboard. Enable Debug. Switch to 3D Simple and back during Play ollie. The art should change while the position, launch and landing continue. Check for a single collision outline per ramp and constant collider count. Try the same in fullscreen on a phone. Check both shoe contact during the push and clearance under the striped tail from the chase camera.
- **Water rendering.** Orbit and zoom both surfaces. Try zero wave speed, different colors and restored defaults. Compare foam and low detail on Stylized Water. Try shallow and deep settings, reflection, refraction and roughness on Realistic Water. Both are visual treatments. Swimming uses its own volume and buoyancy model.
- **Composition.** Disable an active extension and check for stuck input or a stale attachment. Restore defaults, reset, export a configuration and compare the saved identifiers, exact versions and parameters against the UI.
- **Input.** With a touch screen, move using the stick and use action buttons with a second finger. Try releasing outside the control. With a standard gamepad the left stick moves and the right stick orbits. Use the bottom face button to jump, left face button to climb, right face button to dive, right bumper to grapple and triggers to reel. Check the host permits gamepad access.

## Park and traversal

1. In [Skate Park](skate-park.md), start **Ride curves**. Use D + Space to transfer right and A + Space to return. Check that both transfers register, the rider turns smoothly through the bend and no second catch occurs at an interior knot. Try a centered hop, then set reach to zero. Repeat with the Hop buttons on a phone in both orientations.
2. Choose **Park → Stairs**. Check speed increases downhill and the skater rolls out below all 16 steps. Play **Big air**. Check for a completed 360° Kickflip beyond the gap. In **Bowl** compare the rolling lane with **Spine air**. Add a flip and turn to the latter. Check that the roll-through stays grounded.
3. In [Halfpipe](halfpipe.md) pump for several passes. Choose a spin and flip on each wall. Try slowing to a reversal below the lip. Steer out on the flat, skate into the pipe again and reset in midair.
4. In [Rope Climb](climb-lines.md) shorten the line, swing and leap between all three ropes. Try with Auto grab off. In Cargo Net watch the planted limbs in a diagonal transfer, hop two knots, mantle onto the deck and climb down.
5. In [Spiral Gravity](spiral-gravity.md) switch to Side view. Sprint to the crown, jump upside down and check that the runner lands on the same surface. Compare with Follow view and reset while inverted.
6. Open [Wingsuit](wingsuit.md) with defaults. **Play flight** should show a run-up, leap, wing extension, ten gates, opening canopy and a 100-point touchdown. Check that the feet settle on the center disk. With reduced motion enabled the camera should skip the opening sweep.
7. Take over a replay with A. Dive and flare, then return to neutral. Turn off auto-open and launch with **Fly**. Try E or **Open chute** manually, then try an entire run without deploying. Dive into the water and check that the limbs tumble, the pilot floats and no points appear. **Fly again** should remove the crash bodies and clear the score. Reset should return to the cliff.
8. Try **Practice landing** with a gentle approach and with Dive held through touchdown. Check that only the hard landing triggers a tumble on the island. Disable **Ragdoll on crash** and compare the same impact. Disable **Landing target and points** and confirm the island remains landable with no target, points or accuracy reading. Repeat with two thumbs, touch cancellation and a standard controller.

9. Open [Parachute](parachute.md). Jump from the plane and ignore the cue. The jumper must stay in freefall and tumble on impact. Repeat, tap E while the gauge is green, steer with A / D and flare with S. Check the aircraft separates from the jumper, the hand reaches the handle, the canopy fills gradually and the feet touch down.
10. Compare **Slow motion at pull window** on and off. Turn the target off and check for a clean landing without points. Change opening time before a jump, then during inflation. The second change should affect the next pull. Check **Play jump** with the default settings and take over by steering. Repeat on touch with the same thumb button for opening and braking. In Wingsuit, expand Parachute to verify that only canopy settings appear.

## Vehicle rigs

1. In [Stunt Motorcycle](motorcycle.md) hold E, switch between the two visual styles and confirm the same wheel stays on the ground. Accelerate with W. Turn with A or D while holding Shift, then straighten up, gain speed and hold S plus a direction. At rest, verify the rear axle circles the front axle. With low balance assist, compare a sustained lift with feathering the control near the end of the gauge. Check recovery and reset.
2. On a phone, hold Wheelie and slide the same finger across Brake. Steer with the other thumb. Cancel the hold, change orientation and toggle fullscreen. Check for unwanted text selection and stuck inputs. Repeat with the front brake held during a pivot.
3. In [Helicopter](helicopter.md), attach the hook, lift the crate, fly to the marked pier, lower it, drop it and land on the rooftop. Try releasing early and make sure a miss earns no delivery. Check the load still swings during braking. Verify manual takeover and reset while attached.
4. In [Jet Ski](jet-ski.md) clear a gate, jump and then dismount. Steer the swimmer away and hold Return to board. Check the camera follows the rider and that a jump requires another press after landing. Test ejection both enabled and disabled.
5. In each studio, compare the two installation commands. In a clean project use the same revision to install all three without models. Confirm the controllers run with host geometry, then add one rig at a time using [the CLI](cli.md#optional-3d-models). Compare wheel pitch, helicopter altitude and jump clearance over the same controls and step count. Check the host camera and light survive rig disposal and the controller can still run.

## Quarry

1. Open **Vehicles → Excavator**. Select **Load dumper**. Run **Scoop**, **To truck** and **Dump** separately. Check that each step waits for input at its end. Use **Bucket** view to see the cut. The bucket should carry 12 clods and the mound should lose exactly 12.
2. Reset. Try the [manual sequence](excavator.md#manual-controls) and release half a turn too soon on a second attempt. Compare the count inside the receiver with the number released. Spills and moving clods should earn no credit. Check that lowering stops before trapping the teeth when **Dig depth stop** is on.
3. Switch to **Fill bin** and check the marker moves to the left. Select **Two loads** and use **Play task**. The excavator should return for a second cut. Take over with a control halfway through a second playback. Toggle debug, reset and check the previous loose bodies are gone.
4. On touch, test a mode change and a cancelled hold during a dig. Check the movement stick remains separate from the + and − buttons in both orientations and in fullscreen. On a standard controller test steering, independent cab swing, a short press of the left stick and both trigger directions.

## Dumper

1. Open **Vehicles → Dumper**. In **Load and haul**, tap **Load truck**. Watch the cut and switch to **Bed** view. The bed should receive 12 clods and stay parked until the bucket clears. Tap **Drive**, then **Tip load** once stopped. Wait for the bed and gate to come down. At least 10 clods must settle on the pad.
2. Choose **Reverse tip**. With **Precision stops** enabled, hold S without steering until the dumper stops. Release S, hold E to 59°, wait for unloading and hold Q to lower. The counter should switch from the load to the pad. Repeat with the stop aid off and tip early to check for a missed delivery.
3. Use **Play task** on **Quarry bend**. Watch the hinge and the front wheels. Take over mid-turn with Space, then steer manually. Retry with different driving and tip speeds. Compare the actual number on the pad against the 61 required. Reset while tipping and check in debug mode for old stones.
4. In fullscreen, rotate the phone while driving, cancel a held lift and switch cameras. Watch for text selection and stuck inputs. On a standard gamepad, test the two triggers, right shoulder, brake and south button against the [control map](dumper.md#controls).

## Warehouse

1. Open **Explore → Vehicles → Forklift**. Confirm the category link survives a reload. On **Shelf A3** with **Precision stops** enabled, hold W until the tines enter pallet 01. Press E briefly. Both tines should support the load. Use **Camera** to check the pallet pockets.
2. Drive straight until the next stop. Level with Space, raise to 1.79 m, drive to the last stop, extend with T and lower with Q. Leave the forks in. The delivery must still be pending. Retract with G, reverse with S and wait for the load to settle. The status should change to **Delivered**. The truck should still respond.
3. Choose **Stack crates**. Use **Play task** and check that the green case settles on the gray one. Take over during a second attempt. Turn sharply with the load raised and inspect the contact shapes using **Debug**. Reset should return every case and clear the guide.
4. On **Top shelf A4** the forks start too wide. Narrow them with Z to about 0.66 m. Pick up case 03, then use the upper stage of the mast and reach into A4. Compare with **Play task**. Try the same job with assistance disabled. Check the [target heights and controls](forklift.md#warehouse-tasks).
5. Hold the virtual stick while raising the forks. Lift a finger, change to **Reach** and press + again. Only reach should change. Repeat with a cancelled hold, fullscreen exit, portrait and landscape. Check camera framing at full extension and make sure no long-press menu appears. Repeat with a standard gamepad and record the device.

## Limits and reporting

- This is an experimental static course. Only solid boxes and X-axis ramps collide. Scenery such as trees and flags is decorative. The 1.8 m capsule has a small contact margin. Clear headroom and a sufficiently wide landing are required for climbing. The camera checks a center ray, so corners can clip at close range.
- The rope constrains a single point and does not wrap around scenery. Water volumes are axis aligned. The graphical surface and the trigger can differ slightly as the waves move. No fluid dynamics are modeled.
- Motion arbitration chooses a single owner each fixed step. A valid wall grip outranks swimming, then grappling, then ordinary movement. Jump policies run only during ordinary movement. The controller clamps frame time at 250 ms. The preview can impose a lower limit.
- Report the Git revision, preset, browser and version, OS, CPU/GPU or software renderer, viewport, device pixel ratio, input device and reproduction steps. Include observed versus expected modes and positions. Record graphics backend, quality settings, measurement interval and warmup if reporting frame rates. Repeat with debug drawing off for performance comparisons.

## Hardware rendering

On 2026-12-19, Playwright launched installed Chrome 159.0.8154.107 headlessly on Windows 11 build 26300, Ryzen 7 9700X and NVIDIA GeForce RTX 4080 SUPER. The production build used the rendering sources of `971becf`. WebGL 2 reported ANGLE D3D11 on the 4080 SUPER. The WebGPU adapter identified itself as NVIDIA Lovelace. The profiler ran once per scenario in sequence, at 1280 × 720, device pixel ratio 1, with the default parameters, antialiasing on, and debug drawing off.

| Scenario | Backend | Intervals | Time | Mean FPS | Median / p95 interval |
| --- | --- | ---: | ---: | ---: | ---: |
| Playground with Explorer, 1024² PCF shadows, full replay | WebGL 2 | 559 | 10.0095 s | 55.85 | 18.0 / 18.1 ms |
| Stylized Water, full detail with foam | WebGPU | 559 | 10.0159 s | 55.81 | 18.0 / 18.1 ms |
| Realistic Water, 512² reflection and refraction passes | WebGL 2 | 559 | 10.0156 s | 55.81 | 18.0 / 18.1 ms |

Run `npm run build` followed by `npm run profile` with local Chrome installed. The [script](../scripts/profile.ts) serves the built site temporarily, waits three seconds per scene, then samples browser animation frame timestamps for at least ten seconds. The playground includes the short idle period after the character lands on the far bank. In the measured run, the player ended at y = 0.51 m and z = −31.79 m after two jumps, a wall climb, rope attachment and release, water entry and a second mantle.

These similar rates reflect browser frame scheduling on this machine. They do not establish maximum GPU throughput, equivalent rendering costs, or expected performance on a different device. Use GPU profiling and repeated measurements under load for performance decisions.

## Software rendering

One run per scenario on 2026-12-19, with the movement code at `e9f6fe7`. The Vite development preview ran under Windows 11 build 26300 on an AMD Ryzen 7 9700X (8 cores, 16 threads). Playwright launched headless Chromium 161.0.8219.4 with `--enable-unsafe-swiftshader`. The WebGL 2 context reported ANGLE Vulkan with the SwiftShader software renderer. These results describe software rendering only.

Both demos used a 960 × 540 drawing buffer, device pixel ratio 1, default parameters, antialiasing enabled, PCF shadows with a 1024 × 1024 map and debug drawing off. Each run used a fresh page without the catalog frame. After the first rendered frame and at least 3 s of warmup, a callback recorded `performance.now()` once per `requestAnimationFrame`. The rate is the interval count divided by elapsed time. The table reports observed browser frame intervals, including scheduling and rendering. It does not time individual GPU calls.

| Scenario | Warmup | Intervals | Elapsed | Mean FPS | Median interval | 95th percentile |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Third-person at rest, default camera | 3.026 s | 126 | 10.045 s | 12.54 | 79.5 ms | 85.2 ms |
| Playground course replay | 3.063 s | 125 | 8.513 s | 14.68 | 65.8 ms | 83.0 ms |

To reproduce, visit `demo.html?module=third-person` and sample at least 10 seconds without moving. For the second run visit `demo.html?module=playground`, post `{ om: 1, replay: true }` to the demo window after warmup, then sample until the canvas reports `replay: "done"` in `data-stats`. This includes the delay until the next status update. The replay finished on the far bank at ground height 0.51 m. The browser regression suite in `tests/gameplay.spec.ts` checks the transitions and landing independently of frame rate.
