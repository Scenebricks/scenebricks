# Open Mechanics · work log

## Phase E · Local experimental preview

The checked-out library contains eight experimental modules. All releases, names and publication settings remain under owner control. The project uses a local, non-personal Git identity. No GitHub remote is configured. See [setup](README.md), [playtesting](docs/playtesting.md), [rig integration](docs/characters.md), [revision support](docs/cli.md) and [administrator tasks](docs/github-setup.md).

## A · Foundation

Empty workspace initialized on main. Local project identity only. No remotes, publication, account registration or changes to existing projects.

- Checked npm versions, engine requirements and license metadata against the public registry. Node 24.14, npm 11.9.
- Architecture uses TypeScript source delivery, relative imports, a versioned manifest, optional Rapier runtime and a single lazy demo host.
- Located a local skateboard project. Keep its code and assets private. Independently adapt behavior with original art.
- Prioritized isolated controller verification before exposing it to traversal extensions.

## Controller milestone

- Six controller tests passed for collisions, slope, stair, camera, short jump, cleanup and stepping. Browser W moved from z=8 to z=3.63, reset to idle at z=8.
- Fresh external installation via the local CLI, npm --ignore-scripts, om check and strict TypeScript ran independently. One-second test with jump reached 1.479 m and landed.
- Shared low-poly mountain course, procedural articulated suit, follow camera, virtual stick and lazy host.

## B through D · Composition, independent renderers and public platform

- Five movement modules share one camera, input and Rapier capsule. Verified keyboard movement, two-finger virtual controls and the complete real-time replay. The swimming-only course also supports a ramp exit.
- Added stylized TSL water and a WebGL 2 surface with scene reflection/refraction. Both are visual only. Traced an initial negative animation time to the difference between frame and startup timestamps, clamped at zero, then passed both production browser checks.
- Independently adapted the existing street-skate feel with procedural park and rider, no source or assets copied. Ten skateboard tests and browser interaction checks passed. See docs/skateboard.md for differences.
- Live character selection switches visual rigs on a single controller. Tested skinned geometry, clip blending, root motion, attachments and a handoff on the course. See docs/characters.md.
- Experimental modules remain at 0.1.0. Historical installs use Git objects and a clean target. The catalog, editor, CLI, static registry, community guides, sandboxed demo and release workflows are implemented.
- Both water modules passed independent CLI installation in clean npm projects. External Vite browser builds included Three.js and the selected module without React, the core or Rapier runtime. The Three.js type package brings a development dependency on Rapier. Tested configuration changes, motion and teardown. WebGL 2 and a software WebGPU adapter rendered the stylized surface.
- The Grappling Hook history has three untagged 0.1.0 snapshots. Changes include the rig adapter and shared mobile controls. Tested an older install and checked version mismatch handling, snapshot dependency matching, lock replay and isolation. The UI displays current demos only. A true older behavior release has yet to be tagged.
- Checked the proposed names without registering anything. The proposed GitHub account and .com domain were already occupied. Other lookup results do not establish availability.

## E · Verification record

- Local `npm run verify` passed 95 Vitest tests across 15 files and 18 Chromium Playwright tests. The browser checks used headless Chromium 161.0.8219.4 at a nested project URL. They cover all eight embedded demos, module generation in an isolated fixture, touch and keyboard, fullscreen, live changes, session reset, character handoff, revision selection, registry paths, import errors and preset round trips.
- The course replay ends on dry land after two jumps, wall traversal, swinging, release, swimming and the final mantle. Fresh screenshots from the real scenes supply the eight cards and the featured view. The build outputs a static `dist/` of about 7 MB.
- The hardware run of `npm run profile` recorded 55.85 FPS for the replay, 55.81 for stylized water on WebGPU and 55.81 for realistic water on WebGL 2. Chrome 159, RTX 4080 SUPER, 1280 × 720, DPR 1. [Full measurements and software renderer context](docs/playtesting.md). The profiler uses Node's native TypeScript support so the callback sent to Chrome has no transpiler helper dependency.
- The installed npm audit reported zero known vulnerabilities. Lock validation, dependency license checks, notices, manifest validation and the repository policy scan passed. Reviewed the project identity in Git and parsed the workflow YAML locally. Browser test badges indicate a passing suite for checked inputs. They are not a security certification or a stable release.

## E · Mobile follow-up

- The previous HUD relied on unprefixed selection styling. Added WebKit selection and callout protection, scoped event cancellation and per-pointer ownership to the installable `createInput` bindings. All movement and skate demos share the controls. See [agent guidance](AGENTS.md#mobile-gameplay-controls) and [manual checks](docs/playtesting.md#phone-controls).
- In the embedded Grappling Hook demo with emulated iPhone 13 touch input, Chromium WebGL 2 via ANGLE SwiftShader held Grapple and Reel + for over a second while dragging over Sprint. Both original controls remained active in swing mode, selections stayed empty in the parent and child, and release detached the rope.
- Enlarged touch targets, moved reel controls to the left thumb and kept camera drags available between buttons. A rejected or missing fullscreen API expands the existing sandbox in place. Fixed a focus restoration issue detected when pressing Escape inside the iframe.
- A fresh CLI consumer passed installation, TypeScript and lock checks. Tested an independent Rapier grapple, normal text selection, cancellation and teardown in Chromium 161.0.8219.4 and WebKit 27.2 on Windows. Reviewed embedded, expanded and landscape views using emulated touch. System callouts on a physical iPhone still require testing.
- Rechecked the original skateboard rider in read-only mode. The reference has richer authored animation and an optional motion transfer step. The [skateboard notes](docs/skateboard.md#rider-animation) distinguish the current demo and the reference. No private files were imported or changed.

## E · Skateboard motion study

- Reviewed samples from seven local synthetic reference clips. Documented the observations and limitations in [the motion study](docs/skateboard.md#motion-study). No frames, motion tracks or game assets from the private project shipped. The controller now supplies fixed-step motion cues and an optional procedural Three.js rider with two-link leg IK. The rider is a separate import.
- Try **Play ollie** on the Skateboard page. It plays real inputs at 0.6× speed and follows the athlete from the side. Interrupt with movement or drag, or stop to reset. An initial pass had a sharp hip-height change at takeoff. Smoothed the knee response and rechecked the rendered lift and compression.
- Ran the preview on Windows in Chromium with WebGL 2 via SwiftShader and WebKit with emulated phone input. A 320 × 568 Chromium test checks completion, interruption by touch, and reset. Compared renders of the previous and current rider on the same approach. The flat-ground test checks rear-foot drift below 1 mm during both pushes. This constraint is approximate through turns and banks.
- A clean CLI consumer installed the skateboard without the shared runtime or React. Strict TypeScript, CLI check and Chromium 161 browser interaction passed at 800 × 560. A charged flat-ground ollie rose about 1.03 m. All seven phases, steering, braking, repeatable reset and disposal of 48 geometries and 48 materials were checked. Keep the module experimental pending playtesting, especially on physical phones.

## E · Visual styles and red panda

- Final `npm run verify` passed policy checks, 99 Vitest tests, typecheck, production build and 20 Playwright tests on the Pages subpath. Chromium 161.0.8219.4 captured all eight demos. The visual style tests check available filters, rejection of unsupported styles, uninterrupted movement and constant collider counts across live switches.
- Added an ordered, optional [visualProfiles field](docs/module-contract.md#visual-styles) and generated Explore filters independent of device, renderer, rig, simulation settings and performance. The schema has five labels. The current catalog has examples for 3D Simple, 3D Stylized and Realism 1. Leave 2D and Realism 2 hidden until contributors implement them.
- On Skateboard choose **Play ollie** and change the style during the ride. The default seaside park has a red panda, hand-built clothing and skate shoes, a curling tail, toon shading, a painted court and wooden ramps, animated ocean and gulls. Simple retains the original city. Both share the camera, input, replay, rider targets and all 18 static colliders. The second scene is built lazily and kept until disposal. The [installed rider](docs/skateboard.md#changing-the-look) defaults to Simple for existing callers. Art changes are recorded in Git revisions of the experimental module.
- No separate Dream Loop panda model was located. Used a generated visual target based on the live scene to refine the new 3D rider. Only original geometry and shader code ship. Captures, target and a local six-second recording of the 0.6× replay stay outside Git. Fine seams, cheek contours, material shading and the visibility of the rear sneaker in the ramp camera still differ from the reference. Do not use the generated target as evidence or a catalog thumbnail.
- A clean CLI consumer installed the final source at 0.1.0 and passed source digest checks and strict TypeScript with ESNext.Disposable for Rapier. No React or shared runtime. Chromium 161, WebGL 2 via SwiftShader at 800 × 560, ran 499 flat-ground ticks at 120 Hz. All seven phases rendered, an ollie rose 1.033 m, steering, braking, planted foot contact, reset and disposal passed. Stylized rider only, 44,552 triangles and 36 geometry draws, two materials and one light ramp released.
- WebKit 27.2 with an emulated iPhone 13 at 390 × 844 and 844 × 390 passed touch switching during playback, fullscreen and exit. Check the [phone procedure](docs/playtesting.md#phone-controls) on physical devices before claiming support.
- Local performance sample on Windows, RTX 4080 SUPER, headless Chrome 159.0.8154.107 via ANGLE D3D11, WebGL 2, 1280 × 720 at DPR 1, antialiasing and 1024 px shadow map. Production demo after 3 s warmup. One replay then idle per 10 s sample. Stylized yielded 559 animation frames in 10.009 s (55.85 FPS), Simple 559 in 10.015 s (55.82 FPS). Both p95 frame intervals were 18.1 ms. This measures browser scheduling with other checks running, not maximum throughput or mobile performance.

## E · Red panda in Blender and Three.js

- Used Blender MCP in a separate factory scene on Blender 5.0.1. Sculpted the crown, muzzle, ears and cheek tufts with editable subdivision cages. Reopening the head file and rebaking all nine shapes reproduced the 83,961-byte TypeScript mesh data exactly. The [Blender workflow](scripts/panda/README.md) requires no Blender installation for players or consumers. The local workshop is closed. No persistent add-on settings changed.
- Compared the running skateboard demo with the earlier Dream Loop target and inspected 17 views in a clean consumer. The profile exposed a smile partly hidden under the snout. Reshaped the jaw and cheeks, adjusted the nose and projected smile, and checked the expression again during the jump. The eyes narrow on impact and recover on reset. Added curved high tops, laces, paw creases, fabric folds, ribbing and softer edge light. Cheek tips, sneaker seams and rim light still differ from the painted reference.
- Ran `npm run verify`. Policy, 101 Vitest tests, TypeScript, production build, captures of eight modules and 20 Playwright tests passed in Chromium 161.0.8219.4. Only the skateboard thumbnail changed. WebKit 27.2 emulating iPhone 13 at 390 × 844 and 844 × 390 passed style switching during replay, fullscreen entry and exit. No physical mobile result.
- A fresh CLI install passed source digest checks, strict TypeScript and an independent 800 × 560 SwiftShader WebGL 2 run in Chromium 161. In 499 steps at 120 Hz the rider pushed twice, reached 1.033 m, landed, steered and braked. Verified foot contact, reset, topology and teardown. The 44,640-triangle rider including the skateboard and outlines released 38 geometries, two materials and one light ramp. No React or gameplay runtime required.
- The optional Blender studio samples the same poses into 171 frames at 30 Hz. Loading the GLB back into Three.js matched all 63 node transforms at every frame within 0.000004 per matrix element. These keyframes move rigid parts. There is no weighted skeleton. Toon lighting is specific to the browser. Local studio, GLB, replay videos, offline comparison and ZIP stay outside Git under `.dream-loop/`. Checked the comparison controls and both videos at 390 and 1080 px in Chrome and verified all ten archive entries against their source files.
- Windows production sample after verification on RTX 4080 SUPER, headless Chrome 159.0.8154.107, WebGL 2 via ANGLE D3D11, 1280 × 720 DPR 1, antialiasing and 1024 px shadow map. Three seconds of warmup, one replay and then idle. Stylized and Simple each returned 559 animation frames in 10.012 s (55.83 FPS, p95 interval 18.1 ms). This is a short local browser scheduling sample.

## Known limits and next work

1. Repeat the phone checks on physical iOS Safari and Android, including a long hold across labels and a second finger on the joystick. Test hardware gamepads and actual mobile performance. The CI browser suite uses Chromium and simulated inputs. Keep maturity experimental pending independent playtesting and compatibility feedback.
2. The movement course uses static boxes, ramps, a single-point rope and simple water volumes. Skating covers street movement and jumps. It omits the reference project's advanced tricks. Neither water renderer models physical flow. Rigs support clips and procedural bone adjustments. Full retargeting, general-purpose IK and ragdolls remain future work.
3. The optional Rapier WASM and WebGPU renderer produce large lazy chunks. Profile on lower-end devices before tuning fidelity or splitting the renderer further. The catalog avoids loading those chunks until a demo is opened.
4. Before external distribution, confirm ownership, licensing, repository destination and visibility. Replace the unbound CODEOWNERS team, apply the documented repository rules, configure manual Pages approval and review skateboard provenance. No CI job has run on GitHub. Deployment and a live URL remain unverified.
5. The environment blocked recursive removal of three disposable external smoke-test projects. They remain in OS temporary storage outside Git and the deployment artifact.
6. Suggested follow-up for the mascot is a shared rig with foot and hand IK. Exercise the same character on a ledge and the skateboard before adding active ragdoll recovery or rail grinding. Time rewind and boat handling on water are separate experimental candidates. None of these extensions are in this preview.
