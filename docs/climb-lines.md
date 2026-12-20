# Rope Climb and Cargo Net

Two separate traversal controllers share an alpine reservoir preview and an articulated rescue suit. Their source, parameters and clocks are independent. Choose **Rope Climb** for a suspended line that can move with the character. Choose **Cargo Net** for a fixed grid with explicit hand and foot targets. [Grappling Hook](../modules/traversal/rope-swing) is the existing extension for firing a tether from a walking character.

| Action | Keyboard | Touch | PS5 / Xbox standard layout |
| --- | --- | --- | --- |
| Climb up or down | W / S | Stick up or down | Left stick up or down |
| Swing or traverse | A / D | Stick left or right | Left stick left or right |
| Leap or hop | Space | Leap or Hop | × / A |
| Drop or climb faster | Shift | Drop or Fast | Click the left stick |
| Orbit | Drag | Drag away from controls | Right stick |

Use **Play crossing** or **Play climb** to try a recorded input sequence at the current settings. Directional input or a button takes over. Reset clears the controller and camera. Debug shows limb targets and, on the ropes, the grab radius. Browser tests use keyboard and emulated touch. Test physical controllers and phones independently.

## Try the ropes

1. Climb for about half a second. Use short left and right pushes in rhythm with the swing. Leap toward the second rope while travelling right.
2. With **Auto grab** on, release the buttons and let the harness enter range of the next line. Wait for the new grip, then leap while moving toward the third line. The arrival carries speed into the next swing.
3. From the last rope, jump right toward the green flag. Walk back toward the edge of the deck and jump left to return.
4. Turn **Auto grab** off and tap Leap a second time as the next rope approaches. A manual catch accepts a press up to 160 ms early. Drop releases without jump assistance. Hold Drop to ignore nearby ropes.

### Integrate a hanging line

Use the [example](../modules/traversal/rope-climb/example.ts) and [manifest](../modules/traversal/rope-climb/manifest.json) from the same revision.

- Initialize Rapier, set a negative Y gravity and step the host world after adding static level decks. The module reads gravity on creation and uses a downward query on descent. The host owns and frees the world.
- Supply unique fixed anchors and an initial grip. All distances are metres in the XY plane at Z = 0. Radius runs from a 1.05 m upper stop to the line length, at least 2 m. The reference point is a harness 1.23 m above standing feet.
- Call `rig.advance(seconds, { swing, climb, jump, drop })` once per frame. Signed inputs in [−1, 1] point right and up. Jump and drop act on a new press. Assign `state.position` to the harness, and rotate a line hanging down from its anchor around Z by `line.angle` radians. Positive angles move right. The free tail below the climber is a visual detail.
- A shorter radius increases angular speed. The controller limits the swing to ±1.32 radians and angular speed to 4.8 rad/s. A leap adds a horizontal assist that decreases at speed plus a vertical impulse. A catch transfers the tangential component of velocity. A missed jump leaves the actor in free flight. The demo resets below the waterline.
- Only the level deck directly under the feet is queried. Other actors, solid sides, overhead obstructions and rope wrapping need host handling. This is a controlled pendulum for gameplay.

## Try the net

Hold the stick diagonally to move one column and one row per step. Reverse, traverse sideways or hold Fast. Hop skips a knot in the chosen direction. A neutral hop goes up. Keep climbing straight up at the last row to pull onto the roof. Press down to reverse the mantle, then keep holding down to descend. The bottom and side stops keep the climber on the net.

### Integrate a net

See the [example](../modules/traversal/net-climb/example.ts) and [manifest](../modules/traversal/net-climb/manifest.json). This controller has no runtime dependencies.

- Use local XY coordinates measured from the bottom-left knot, with +Z away from the wall. Supply at least three horizontal and six vertical intervals. Spacing is 0.2–0.5 m. The demo uses 0.32 m.
- Choose the pelvis cell with one free column on each side, two rows below and three above. Call `net.advance(seconds, { x, up, fast, hop })`. Inputs beyond the 0.32 dead zone choose one of eight directions. Each step finishes on knots. One hop can be buffered during a step.
- Apply the wall transform to `state.position` and the four entries of `state.contacts`. Use them as world-space targets after transformation. In a rig rooted at the pelvis, convert those world targets to the rig's local space. A normal step keeps one opposite hand and foot planted. A hop releases all four and catches with the hands first. The demo bends each pair of segments analytically, with slight stretch for distant targets.
- Supply a roof at `rows * spacing` with room for the climber behind the lip. On `state.mode === 'deck'` the host can resume walking. Resolve nearby obstacles and falls separately. The net is rigid.

## Install and test

To use either controller alone, omit the other ID from both add commands. Install from a reviewed checkout. The demos and rendering helpers stay in this repository.

```sh
npm run om -- add rope-climb@0.1.0 net-climb@0.1.0 --project ../game --dry-run
npm run om -- add rope-climb@0.1.0 net-climb@0.1.0 --project ../game
npm install --prefix ../game --ignore-scripts
npm run om -- check --project ../game
```

Both controllers use fixed 120 Hz updates and consume at most 250 ms per call. Pass settings to `configure`, use `reset` for respawns and call `dispose` before discarding the controller. Read state after each update. Copy values before recording them, since subsequent steps mutate the same objects. Only one controller should own the actor's movement at a time.

```sh
npm test -- modules/traversal/rope-climb modules/traversal/net-climb
npm run build
npm run e2e -- climb-lines.spec.ts
```
