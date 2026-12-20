# Skate controls

In **Air Spin**, choose **Play spin** to watch a 360° Kickflip at 0.6× speed. To try one yourself, hold Ollie, tap the same shoulder twice, press Flip with the stick centered and release Ollie.

| Action | PS5 DualSense | Xbox | Keyboard and mouse | Touch |
| --- | --- | --- | --- | --- |
| Push / brake | Left stick ↑ / ↓ | Left stick ↑ / ↓ | W / S | Stick ↑ / ↓ |
| Carve / balance | Left stick ← / → | Left stick ← / → | A / D | Stick ← / → |
| Tuck | L3 | Click left stick | Shift | Tuck |
| Orbit | Right stick | Right stick | Drag | Drag the scene |
| Ollie / hop along rail | × | A | Space | Ollie |
| Transfer left or right | Steer + × | Steer + A | A or D + Space | Tap the Hop arrow |
| Pump / boost in pipe | Stick ↑ / × | Stick ↑ / A | W / Space | Stick ↑ / Boost or Ollie |
| Spin left / right | L1 / R1 | LB / RB | Z / X | ↶ / ↷ above stick |
| Flip | □ | X | F | Flip |
| Grind | △ | Y | G | Grind |
| Exit rail | ○ | B | E | Exit |

Tap once for **180°**, twice for **360°** or three times before takeoff to clear the spin. Release between taps. Landing a 180° switches stance. A 360° keeps your stance. Choose **Flip** with no sideways input for Kickflip, left for Heelflip or right for Shove-it. The D-pad takes priority over the stick for tricks. Arrow keys take priority over WASD.

## Link three tricks in Rail Grinding

Start on **Easy** with **Auto catch** on. Release each direction after choosing a trick.

1. **360° Kickflip in.** Start **Side entry**. Tap Spin left twice and Flip while rolling in. Let the preset catch the rail in a Noseslide.
2. **180° Heelflip to 50-50.** Tap Spin right once, press left + Flip, center the stick and tap Grind. Tap Ollie to hop back on.
3. **360° Heelflip out.** Tap Spin right twice, press left + Flip and release. Press Exit. Hold a direction again at Exit to choose the landing side.

Swap either spin or flip independently. See [all grind directions](rail-grind.md#choose-a-grind) for other landings.

The spin is measured relative to travel. A sideways slide adds a quarter turn to line up the board. Leaving one slide and entering another can add to or offset the visible spin. Try 50-50 for a clear view of the rotation by itself.

## Cross the gap

Open [Skate Park](skate-park.md) and choose **Ride curves**. On contact tap the right shoulder and the west face button with the stick centered. Then steer right and tap Ollie. Land a 180° Kickflip on the turquoise rail. Release the stick before picking another flip. Hop back left while the arrow is visible.

The arrows show reachable bars relative to travel. Use a centered Ollie to stay on the current rail and Exit to jump clear. **Transfer reach** sets the maximum sideways gap in metres. With **Auto catch** off in Rail Grinding, choose the next trick with Grind before landing.

## Controller support

The face buttons for Ollie, Flip and Grind and the shoulder turns follow [Activision’s Tony Hawk’s Pro Skater 1 + 2 controls](https://support.activision.com/uk/en/tony-hawks-pro-skater-1-2/articles/controls-and-tricks-in-tony-hawks-pro-skater-1-2). Open Mechanics uses ○ / B for Exit, counts shoulder taps and has its own trick directions.

The [browser input adapter](../packages/core/input.ts) reads the first gamepad with `mapping === 'standard'`. Buttons 0–5 map to Ollie, Exit, Flip, Grind, Spin left and Spin right in the rail demo. These labels describe browser controls. Physical DualSense and Xbox pads and console browsers remain untested.

For a custom HUD, reuse [the shared presets](../modules/vehicles/skateboard/controls.ts). Use `skateBindings` for free skate, `railBindings` for rails and `skatePrompts.PS5` or `skatePrompts.Xbox` for button labels. The selector under the demo changes only the displayed tips.

## Connect a host

Installing Rail Grinding copies the presets with Skateboard. The browser adapter in `packages/core/input.ts` is optional and stays in this repository when you install the skate modules alone. With your own adapter, send signed degrees on a press or pass a signed count of new presses to `tap`. Keep one input sample and one update per frame. Here is a minimal host using the installed [Skate Pack](rail-grind.md#skate-pack).

```ts
import { flipFor } from './open-mechanics/modules/vehicles/skateboard'
import type { createSkatePack } from './open-mechanics/modules/vehicles/rail-grind/pack'

type Sample = {
  x: number
  z: number
  ollie: boolean
  shoulder?: -2 | -1 | 1 | 2
  flipPressed?: boolean
  grindPressed?: boolean
  exitPressed?: boolean
}

function update(pack: ReturnType<typeof createSkatePack>, seconds: number, input: Sample) {
  if (input.shoulder && pack.state.phase !== 'bail') pack.board.spin.tap(input.shoulder)
  return pack.advance(seconds, {
    push: -input.z,
    brake: input.z,
    steer: input.x,
    ollie: input.ollie,
    flip: input.flipPressed ? flipFor(input.x) : undefined,
    grind: input.grindPressed,
    grindX: input.x,
    grindZ: input.z,
    exitRail: input.exitPressed,
  })
}
```

This example shares the steering axes with trick selection. For a separate D-pad, use its axes for `flipFor`, `grindX` and `grindZ` while keeping `steer` on the stick.
