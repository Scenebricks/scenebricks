# First contributions

Pick one small change you can demonstrate. Search the repository and open issues first. Tell others which device or example you can test. These are issue drafts, so check whether the work is still needed. Maintainers can post each task separately and apply the suggested labels.

## Test a motorcycle with a physical Xbox controller

Suggested labels · `good first issue`, `help wanted`

Open `#/module/motorcycle` in a local or HTTPS preview. Focus the scene, press a controller button and select **Xbox** under the viewport. See [physical gamepads](playtesting.md#physical-gamepads) and the [bike controls](motorcycle.md#ride-the-line).

- Try a wheelie with A, a slide with X and a front pivot with LT and the left stick. Rotate the camera with the right stick.
- Try unplugging the controller mid-action, reconnecting and switching tabs. Note any stuck input. Test USB and Bluetooth if available.
- Report the controller model, connection, browser, OS and the first input that behaves differently from the guide. Record passes too. Leave out serial numbers, private paths and device IDs.

A compatibility report is enough. No code change needed.

## Show controller tips on Double Jump

Suggested labels · `good first issue`, `documentation`

The [Double Jump manifest](../modules/movement/double-jump/manifest.json) describes the keyboard path. Add PS5 and Xbox tips, following [Spiral Gravity](../modules/movement/spiral-gravity/manifest.json). Check the [input adapter](../packages/core/input.ts) before recording a binding.

- Cover steering, sprint, camera and a second jump after releasing and pressing the jump button again.
- Confirm that both tip buttons appear, the original instructions remain visible and narrow screens can read the text.
- Include a browser test for switching tips. State which inputs were simulated and which used physical devices. Keep shared input behavior unchanged.

## Build a standalone proximity highlight

Suggested labels · `help wanted`, `enhancement`

Propose a small interaction for a host-supplied Three.js mesh. Let the host compute the distance from a player or camera. Show a highlight as the distance crosses a configurable threshold. A demo can let the user drag an object in and out of range.

- Search existing implementations, then use the [module generator](../CONTRIBUTING.md#from-a-fork-to-a-playable-module). Document units, colors and what happens at the threshold.
- Avoid mutating a shared material on unrelated meshes. Restore the original appearance on reset and dispose only resources created by the module.
- Test both sides of the threshold, invalid distances, repeated transitions and disposal. Verify installation in a separate Three.js project without React or Rapier.

For code changes follow the [acceptance criteria](../CONTRIBUTING.md#acceptance-criteria). For sensitive issues use [private reporting](../SECURITY.md#report-a-problem-privately).
