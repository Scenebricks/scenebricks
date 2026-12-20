# Skate Park

![Two curving bars on the harbour plaza](../apps/website/public/thumbnails/skate-park.jpg)

Open **Skate Park** and choose **Ride curves**. The rider pushes, ollies and hands control to you on the coral rail. Tap **Hop right** to land on the turquoise rail. Tap **Hop left** to return. On a phone those buttons read **Hop →** and **← Hop**. On a keyboard hold D for the first jump and A for the return, tapping Space each time. Try X followed by F before a jump to add a 180° Kickflip.

## Six starts, one park

Use **Park** to change the start. **Reset** takes you back to that start. **Play line** previews the current route with recorded inputs. Steering or jumping takes over. Rail Grinding opens this same park at **Pier** and labels the preview **Play grind**. Rail Grinding starts on Normal. Skate Park starts on Easy.

| Line | Try this |
| --- | --- |
| Twin curves | Switch between the two S bends. Center the stick for a same-rail hop. Queue a new grind before you jump. |
| Stairs | Start on the 3.2 m deck. **Ride stairs** lines up the middle of three rails over 16 steps. Use the banks on either side to get back up. |
| Big air | **Start run** drops from 9.4 m to the kicker. Tap X twice and F to take a 360° Kickflip over the gap. Let the ramp launch you. |
| Bowl | **Drop in** uses the open lane to the left of the low rail. Keep pushing through the far bank. **Spine air** takes the other lane over the mound and up the curved wall. Queue a spin and flip before the lip. |
| Halfpipe | Hold W to pump at the bottom, tap Space for extra lift and press Flip or Spin on the way up. Let the board come back down. Steer out through either side on the flat. |
| Pier | Try **Side entry** or open the **Tricks** grid. This is the original straight 18 m bar. |

The 88 × 82 m park has eight bars. Its [layout](../modules/environment/skate-park/layout.ts) exports the starts and rail coordinates. Use the adjacent roll-ins or ride the full arc through either end of the 3.1 m deep concrete bowl. To enter the pipe from the street, roll across the flat between Z = 5 and 19 at X = −37 or −15. For a dedicated practice session with adjustable starting speed, use the separate [Halfpipe](halfpipe.md) module.

## Install in a Three.js project

From this checkout, review the plan first. Keep the six modules on one revision. For just the curved rails or halfpipe, install [Rail Grinding](rail-grind.md#skate-pack) or [Halfpipe](halfpipe.md#integration) directly.

```sh
npm run om -- add skate-park@0.1.0 --project ../game --dry-run
npm run om -- add skate-park@0.1.0 --project ../game
npm install --prefix ../game --ignore-scripts
npm run om -- check --project ../game
```

Supply your lit scene, camera, renderer and input sample. Set up a dedicated world for one rider as in the [standalone example](../modules/environment/skate-park/example.ts).

```ts
import RAPIER from '@dimforge/rapier3d-compat'
import { createSkatePark } from './open-mechanics/modules/environment/skate-park'
import type { GrindInput } from './open-mechanics/modules/vehicles/rail-grind'

await RAPIER.init()
const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
const park = createSkatePark(world, { difficulty: 'Easy', transferReach: 2.6 })
scene.add(park.root)
park.reset('Twin curves')

function update(seconds: number, input: GrindInput) {
  park.advance(seconds, input)
  camera.lookAt(park.pack.board.state.position)
}

function unmount() {
  park.dispose()
  world.free()
}
```

## Contact and ownership

- Advance only the park. The [park controller](../modules/environment/skate-park/index.ts) routes each sample to the skate pack or halfpipe. Both borrow the same board, spin and flip state. Track the active contact with `park.pipe.state.phase` and `park.state.phase`. The pipe owns the board until its phase is `exit`.
- The [terrain builder](../modules/environment/skate-park/terrain.ts) uses the same triangle positions for the rendered concrete and Rapier ground. On street surfaces the board launches on the incoming tangent at a sharp crest. Gentle changes between triangles keep support. The separate pipe profile handles vertical transitions and returns to the same lip.
- [Rail Grinding](rail-grind.md#rail-contract) samples the top of the steel in metres along each bar. Rendered metal and simplified fall colliders follow that path. Use `park.state.rightRailId` and `leftRailId` for prompts, send `{ transfer: 1 }` once to hop right and read `transfers` on landing. Pass a signed spin in degrees and a flip name on the same tick to combine them.
- Set `difficulty`, `pushSpeed`, `pump` and `transferReach` with `park.configure`. For advanced tuning, the third factory argument accepts the [Skate Pack options](../modules/vehicles/rail-grind/pack.ts). The controls, camera, sky, harbour scenery and assisted approaches belong to the demo. The installable park owns the rider, geometry and physics objects.

## Limits and checks

The course has static surfaces. The board uses a centre support probe, simplified bumpers and assisted rail alignment. Tight turns can separate a truck from the top of a curved rail. Sharp obstacles and stair edges can stop the rider. The halfpipe has decorative decks and coping. Return to the street through the flat openings. The scripted previews assume default values. A slow approach, extra friction or late input can miss a landing.

Run `npm test -- modules/environment/skate-park modules/vehicles/rail-grind modules/vehicles/halfpipe` and `npm run verify`. The [park browser tests](../tests/skate-park.spec.ts) compare contact IDs, positions, trick outcomes and control sizes. Also follow the [manual checks](playtesting.md#park-and-traversal) on real devices.
