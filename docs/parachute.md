# Parachute

**Jump** takes the red panda through the open cabin door. The plane continues ahead while the jumper loses forward speed and falls toward the island. The parachute stays packed until you pull. **Play jump** shows one complete guided run. Take over with a flight control.

## Try the drop

| Action | Keyboard | Touch | Standard controller |
| --- | --- | --- | --- |
| Jump | Space | Jump | PS5 × or Xbox A |
| Open | E, P or a second Space press | Open chute | PS5 ○ or Xbox B |
| Turn | A / D | Stick left / right | Left stick left / right |
| Dive | W or Shift | Dive or stick up | Left stick up or L3 |
| Spread or brake | S | Stick down or Flare under canopy | Left stick down or hold × / A under canopy |
| Look around | Drag | Drag outside the controls | Right stick |

1. Leave the steering neutral for your first jump. Watch the moving mark on the gauge. Pull in the green band. **Slow motion at pull window** slows the manual approach to 35% near the cue. Turn it off for a real-time challenge. Neither setting opens the canopy for you.
2. Follow the direction arrow and aim for the striped target by the runway. A short turn changes the heading. Releasing the stick levels the canopy. Brake near touchdown. Pull early and you may need to circle the field to lose height.
3. The demo awards up to 100 points for a safe touchdown within the 16 m target. A safe miss scores zero. A crash has no score. Disable **Landing target and points** to keep the airfield and remove the target, direction hint and score.

The gauge predicts an unsteered path with the current settings. The [demo](../modules/movement/parachute/demo/jump.ts) simulates candidate pulls against the plane of the target. The guide uses the same jump, deploy and brake inputs. Turning, tucking or changing settings during a jump can move the touchdown away from the predicted point.

## Install just the parachute

From the repository, review the plan before adding the exact version to a Three.js project.

```sh
npm run om -- add parachute@0.1.0 --project ../game --dry-run
npm run om -- add parachute@0.1.0 --project ../game
npm install --prefix ../game --ignore-scripts
npm run om -- check --project ../game
```

The [controller](../modules/movement/parachute/index.ts) uses Three.js vectors. It has no dependency on Wingsuit, React, a renderer or the shared input runtime. The installer also pins Rapier for the optional crash rig. If the installer reports a different Rapier in a host, review [peer compatibility](wingsuit.md#install) before changing versions.

## Use a different aircraft or character

Supply the world-space exit position and velocity from your host. The [standalone example](../modules/movement/parachute/example.ts) uses a scripted button press. This version accepts controls from your input loop.

```ts
import { Vector3 } from 'three'
import { createParachute } from './open-mechanics/modules/movement/parachute'

const chute = createParachute(() => 0, () => true, { openingTime: 1.25 })
chute.jump(new Vector3(0, 561, 0), new Vector3(2.5, 1, -31))

function update(dt: number, right: number, dive: number, pullPressed: boolean) {
  if (pullPressed) chute.deploy()
  const s = chute.advance(dt, { right, dive })
  // Copy s.position into the pilot root and drive the canopy with s.inflation.
  return s
}
```

- The first callback returns surface height for world X and Z in metres. The second permits or rejects a touchdown there. For an island above water at zero use `(x, z) => height(x, z) > 0`. The coordinates use +Y up and heading clockwise from −Z. Velocity is in m/s. Both axes use −1 to +1.
- `jump(position, velocity)` copies both vectors. `deploy()` only succeeds in freefall. To transfer from another movement system, stop advancing that system and call `open(position, velocity)` from packed. This is the handoff used by [Wingsuit](wingsuit.md).
- Pass `terminalSpeed`, `openingTime`, `canopySpeed`, `sinkRate` and `turnRate` to the constructor or `configure`. Opening duration is fixed at the moment of deployment. Keep the demo settings `slowMotion` and `scoreLanding` in the host.
- On the transition into `landed`, optionally call [scoreLanding](../modules/movement/parachute/landing.ts) once. On `crash`, [createFlightCrash](../modules/movement/parachute/crash.ts) can animate a compatible rig using `impactVelocity`. Initialize Rapier first and dispose the rig on teardown. The [shared pilot](../modules/movement/parachute/demo/pilot.ts) shows one way to animate the exit, handle pull and toggles.
- State vectors are reused. Clone any snapshots you keep. `reset()` packs the chute for a new jump. The core controller owns no external resources. The aircraft, jumper, canopy mesh, scenery, camera and controls are demo assets and stay outside the CLI install.

## Scope

This is an assisted game model. The timing, heights, landing rules and cues are unsuitable for real skydiving or training. The integrator uses quadratic vertical drag, assisted horizontal steering and a gradual transition to canopy speeds at 120 Hz. It caps each frame at 250 ms. Contact uses a single terrain height, with no overhangs, wind, fabric or line simulation. Trees, structures and the aircraft are scenery.

Run `npm test -- modules/movement/parachute tests/parachute-demo.test.ts` and follow the [playtesting guide](playtesting.md#park-and-traversal).
