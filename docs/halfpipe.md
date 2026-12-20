# Halfpipe

Choose **Ride halfpipe** to launch from the middle at 14.8 m/s. Hold **W** or push the stick up to pump through the bottom. Let the board reverse on its own. Tap **Space** or **Boost** on the way up for extra lift at the next lip. With defaults, **Play line** demonstrates two aerials on opposite walls. Steer, brake or choose a trick to take control.

1. Load **X** twice and **F** for a right 360° Kickflip. Hold the stick centred while pressing Flip.
2. On the return, tap **Z** for a left 180°. As the wheels leave the other lip, press **← + F** for a Heelflip. The landing changes stance.
3. Brake with **S**. Press **A** or **D** to move along the coping. Steer through either end while crossing the flat to return to street skating.

On a pad, use the left stick, × / A for Boost, □ / X for Flip and the shoulders for spins. See [controller tips](skate-controls.md). The camera follows the open side. Drag or use the right stick to orbit. Debug shows the support normal in green and velocity in gold.

## Integration

Install `halfpipe@0.1.0` using the [local CLI](cli.md). The [complete example](../modules/vehicles/halfpipe/example.ts) builds a world, board, pipe, rider and camera. Halfpipe can borrow the same board and rider already owned by [Skate Pack](rail-grind.md#skate-pack).

```ts
import { createHalfpipe } from './open-mechanics/modules/vehicles/halfpipe'
import { createPipeMesh } from './open-mechanics/modules/vehicles/halfpipe/mesh'
import { followPipe } from './open-mechanics/modules/vehicles/halfpipe/camera'
import type { GrindInput } from './open-mechanics/modules/vehicles/rail-grind'

const pipe = createHalfpipe(pack.board, { x: -26, y: 0, z: 12 })
const mesh = createPipeMesh(pipe.profile)
scene.add(mesh)

function update(seconds: number, input: GrindInput) {
  if (pipe.state.phase === 'exit') {
    pack.advance(seconds, input)
    if (pack.state.phase === 'ride') pipe.enter()
  } else {
    pipe.advance(seconds, input)
    pack.rider.pose(pack.board.state)
  }
  if (pipe.state.phase !== 'exit') followPipe(camera, pipe)
  // In street mode use the host's existing camera.
}

function removePipe() {
  pipe.dispose()
  mesh.removeFromParent()
  mesh.geometry.dispose()
  mesh.material.dispose()
}
```

Call one simulation owner per frame. Start a dedicated run with `pipe.reset()`, use `pipe.reset(0)` to begin from rest or let `pipe.enter()` capture an existing grounded board crossing the flat. Supply a fixed Rapier floor at the bottom height continuing beyond each open end. Add barriers to the outside of the walls for free riders. The visible shell adds no Rapier bodies.

Treat `pipe.state.phase === 'exit'` as a handoff back to the host. The exit position, velocity and heading are ready for the next street step. For a manual teleport, call `pipe.release()` first and reset the host at a supported spawn. Dispose Halfpipe before disposing the borrowed board.

## Shape and motion

The origin is the centre of the flat. X follows the coping and Z crosses the pipe. The default width is 22 m. A 14 m flat lies between two 5 m radius quarter circles with 0.55 m of vertical extension. Each deck is 2.5 m deep. The footprint is 22 × 29 m. Construct a new profile and mesh to change geometry. Tune pump, target speed, rolling resistance and boost in place with `pipe.configure`.

The [profile](../modules/vehicles/halfpipe/profile.ts) uses signed distance from the middle. Its sample supplies local height, Z and tangent angle to both the [mesh](../modules/vehicles/halfpipe/mesh.ts) and [controller](../modules/vehicles/halfpipe/index.ts). The latter steps at 120 Hz, projects gravity along the surface, and balances squared speed against changes in potential energy. Gravity is 14 m/s². A rider needs about 12.47 m/s at the bottom to reach a 5.55 m lip without losses. Pump adds work near the bottom. The target limits how much work it adds. Lowering the target lets a faster rider coast.

The launch preserves speed along the coping and releases vertically. The controller computes a ballistic arc and the return time to the same lip. It applies the remaining fraction of the landing tick on the wall, then rolls back down. The [Air Spin](skateboard.md#air-spin) and flip clocks scale with available flight time. Select one of each before takeoff or early in the ascent. The HUD reports height relative to the lip.

## Limits and verification

This is a stationary, aligned transition with assisted lateral steering and automatic return to the lip. The straight edge guard prevents leaving a wall or flying through its open side. The decks and coping are visual. Dropping in from a deck, grinding the coping, crashes and arbitrary missed landings need additional contacts. The controller caps frame time at 250 ms.

Run `npm test -- modules/vehicles/halfpipe` for the profile, coast, pump, paired tricks, entry, exit, edge guard, timing and cleanup. The [browser tests](../tests/halfpipe.spec.ts) use Chromium with keyboard and touch emulation. Also check manual orbit, threshold speed, button holds and both sides on physical devices.
