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
- Independently adapted the existing street-skate feel with procedural park and rider, no source or assets copied. Seven skateboard tests and browser interaction checks passed. See docs/skateboard.md for differences.
- Live character selection switches visual rigs on a single controller. Tested skinned geometry, clip blending, root motion, attachments and a handoff on the course. See docs/characters.md.
- Experimental modules remain at 0.1.0. Historical installs use Git objects and a clean target. The catalog, editor, CLI, static registry, community guides, sandboxed demo and release workflows are implemented.
- Both water modules passed independent CLI installation in clean npm projects. External Vite browser builds included Three.js and the selected module without React, the core or Rapier runtime. The Three.js type package brings a development dependency on Rapier. Tested configuration changes, motion and teardown. WebGL 2 and a software WebGPU adapter rendered the stylized surface.
- The Grappling Hook history has two untagged 0.1.0 snapshots. The latter adds the rig adapter to the shared core. Tested an older install and checked version mismatch handling, snapshot dependency matching, lock replay and isolation. The UI displays current demos only. A true older behavior release has yet to be tagged.
- Checked the proposed names without registering anything. The proposed GitHub account and .com domain were already occupied. Other lookup results do not establish availability.

## E · Verification record

- Local `npm run verify` passed 91 Vitest tests across 15 files and 15 Chromium Playwright tests. The browser checks used headless Chromium 161.0.8219.4 at a nested project URL. They cover all eight embedded demos, module generation in an isolated fixture, touch and keyboard, fullscreen, live changes, session reset, character handoff, revision selection, registry paths, import errors and preset round trips.
- The course replay ends on dry land after two jumps, wall traversal, swinging, release, swimming and the final mantle. Fresh screenshots from the real scenes supply the eight cards and the featured view. The build outputs a static `dist/` of about 7 MB.
- The hardware run of `npm run profile` recorded 55.85 FPS for the replay, 55.81 for stylized water on WebGPU and 55.81 for realistic water on WebGL 2. Chrome 159, RTX 4080 SUPER, 1280 × 720, DPR 1. [Full measurements and software renderer context](docs/playtesting.md). The profiler uses Node's native TypeScript support so the callback sent to Chrome has no transpiler helper dependency.
- The installed npm audit reported zero known vulnerabilities. Lock validation, dependency license checks, notices, manifest validation and the repository policy scan passed. Reviewed the project identity in Git and parsed the workflow YAML locally. Browser test badges indicate a passing suite for checked inputs. They are not a security certification or a stable release.

## Known limits and next work

1. Test other browsers, hardware gamepads and actual mobile device performance. The current automated device tests use Chromium and simulated inputs. Keep maturity experimental pending independent playtesting and compatibility feedback.
2. The movement course uses static boxes, ramps, a single-point rope and simple water volumes. Skating covers street movement and jumps. It omits the reference project's advanced tricks. Neither water renderer models physical flow. Rigs support clips and procedural bone adjustments. Full retargeting, IK and ragdolls remain future work.
3. The optional Rapier WASM and WebGPU renderer produce large lazy chunks. Profile on lower-end devices before tuning fidelity or splitting the renderer further. The catalog avoids loading those chunks until a demo is opened.
4. Before external distribution, confirm ownership, licensing, repository destination and visibility. Replace the unbound CODEOWNERS team, apply the documented repository rules, configure manual Pages approval and review skateboard provenance. No CI job has run on GitHub. Deployment and a live URL remain unverified.
5. The environment blocked recursive removal of three disposable external smoke-test projects. They remain in OS temporary storage outside Git and the deployment artifact.
