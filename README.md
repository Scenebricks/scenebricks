# SceneBricks

Reusable gameplay, physics and graphics for Three.js. Try a mechanic in the browser, tune it, then copy the TypeScript into your own project. The catalog, CLI and coding agents use the same versioned manifests.

[Explore the demos](https://scenebricks.github.io/scenebricks/) · [Playground](https://scenebricks.github.io/scenebricks/#/playground) · [Run locally](#run-it) · [Install](#install-from-source) · [Contribute](CONTRIBUTING.md) · [Agent guide](AGENTS.md)

![The playable explorer running towards the water in the alpine course](apps/website/public/thumbnails/hero.jpg)

**Experimental preview.** Check each manifest for versions, dependencies and limitations. Reusable modules work without React. The local CLI runs from this repository. No account, API key or published npm package is required. Original project code is [MIT licensed](LICENSE).

**Upgrading from Open Mechanics?** Keep your existing source folder, lockfile and imports. The [compatibility note](docs/cli.md#project-name-and-compatibility) explains why those names and earlier credits remain visible.

| [Balance a motorcycle](docs/motorcycle.md) | [Deliver a suspended load](docs/helicopter.md) | [Combine rails and tricks](docs/skate-park.md) |
| --- | --- | --- |
| ![Motorcycle balancing on its rear tyre](apps/website/public/thumbnails/motorcycle.jpg) | ![Helicopter carrying a crate](apps/website/public/thumbnails/helicopter.jpg) | ![A run through the skate park](apps/website/public/thumbnails/skate-park.jpg) |

## Run it

Use Node 24.14 or newer, npm and a full Git checkout. Review code and the lockfile before running anything from a fork.

```sh
git clone https://github.com/Scenebricks/scenebricks.git
cd scenebricks
node scripts/lock.ts
npm ci --ignore-scripts
npm run dev
```

Open the URL printed by Vite. **Explore** loads only catalog metadata and preview images. Choose **Play demo** to load one scene. Drag to orbit the character. Click the scene to direct keyboard input to it. Use the parameter editor to tune the active module.

In **Playground**, click **Play route** to watch real simulated input traverse the entire course. Take over with WASD. Hold Shift to sprint, press Space twice to double jump, hold E and W to climb, and hold Q to grapple from the high platform. Release Q over the channel. Dive with C and hold E and W at the far wall to climb out. See the [playtest guide](docs/playtesting.md) for the precise route, performance measurements and limitations.

## Pick a module

| ID | Reusable behavior | Try it |
| --- | --- | --- |
| [third-person](modules/movement/third-person) | Fixed-step Rapier capsule and follow camera | Compare the stairs and ramp |
| [double-jump](modules/movement/double-jump) | Buffered takeoff, coyote time and extra jumps | Change the allowed jump count |
| [wall-climb](modules/traversal/wall-climb) | Detect a wall, move sideways and mantle | Hold E and steer up to the lip |
| [rope-swing](modules/traversal/rope-swing) | Pendulum constraint and release velocity | Hold Q, reel with R or F, then release |
| [rope-climb](modules/traversal/rope-climb) | Climb and swing across a row of suspended ropes | W to climb, A / D to swing and Space to leap |
| [net-climb](modules/traversal/net-climb) | Plant hands and feet on a cargo net and mantle onto the roof | Move diagonally, hop with Space and descend with S |
| [spiral-gravity](modules/movement/spiral-gravity) | Run and jump upside down on a twisting track | Choose **Side view** and **Run spiral** |
| [wingsuit](modules/movement/wingsuit) | Glide, deploy a parachute and score a landing | Jump off a cliff, fly through ten gates and land on the island |
| [parachute](modules/movement/parachute) | Freefall, manual deployment, canopy steering and braking | Jump from the plane and land on the tropical airstrip |
| [swimming](modules/movement/swimming) | Water volumes, surface damping and diving | Dive and use the exit ramp |
| [stylized-water](modules/water/stylized-water) | Three.js TSL waves and foam | Change the shore color, toggle low detail |
| [realistic-water](modules/water/realistic-water) | Fresnel shading, planar reflections and refraction | Orbit past the sun and vary roughness |
| [forklift](modules/vehicles/forklift) | Rear steering, telescoping mast and two adjustable forks in Rapier | Stack two loads or extend into the top rack |
| [excavator](modules/vehicles/excavator) | Differential track drive, independent cab swing and articulated digging with finite soil | Load a dumper or fill a concrete bin |
| [dumper](modules/vehicles/dumper) | Articulated steering, tipping bed, automatic tailgate and loose Rapier loads | Collect soil from the excavator, reverse to a pad or follow a bend |
| [motorcycle](modules/vehicles/motorcycle) | Rear-wheel balance, tyre slip, front braking and single-wheel steering | Hold a wheelie, drift and pivot around the front axle |
| [helicopter](modules/vehicles/helicopter) | Hover, yaw, cyclic tilt, winch and suspended Rapier cargo | Fly a crate to a pier and land on the roof |
| [jet-ski](modules/vehicles/jet-ski) | Wave following, jumping, ejection and remounting | Ride nine gates through a lagoon and swim back to the craft |
| [skateboard](modules/vehicles/skateboard) | Carve, ollie and flip with a camera that follows rollbacks | Hold W, load Space, tap F and release Space |
| [air-spin](modules/movement/air-spin) | Turn 180° or 360° around the travel heading, land switch and keep momentum | Choose **180° Heelflip** or **360° Kickflip** |
| [active-ragdoll](modules/physics/active-ragdoll) | Brace for impact, fall and remount the board | Choose **Play fall** or press Space while riding |
| [rail-grind](modules/vehicles/rail-grind) | Combine spins and flips with six grinds and slides, rail magnet and balance | Choose **Side entry**, tap X twice, then F to 360° kickflip in |
| [skate-park](modules/environment/skate-park) | Ride two curved rails, stairs, a high drop, a concrete bowl and a halfpipe | Choose **Ride curves**, hop right, then hop left |
| [halfpipe](modules/vehicles/halfpipe) | Pump through vertical transitions and land on the same lip | Pump with W and tap Space before the lip |

The two water surfaces render visual effects. They do not simulate fluids. Swimming samples volumes independently. The [skateboard adaptation](docs/skateboard.md) preserves selected street behavior from a local prototype using original source and procedural assets.

[Active Ragdoll](docs/active-ragdoll.md) adds a fall controller to the skateboard's Stylized rider. The [optional Blender export](scripts/panda/README.md#export-a-fall) lets you inspect the same motion frame by frame.

[Rail Grinding](docs/rail-grind.md) includes an optional [Skate Pack](docs/rail-grind.md#skate-pack) that assembles the board, stylized rider, falls and rails in one call. Choose an opening move in **Tricks**. Press **Grind** with a direction to queue your next trick or change it in the air. Center the stick to hop along a rail. Steer toward a reachable neighbor and tap **Ollie** to switch rails. Use **Exit** or E to jump off. Disable **Auto catch** to require a selection for every landing. The [50-50 export](scripts/panda/README.md#export-the-50-50) includes the stationary bar for checking truck placement.

For spins, tap Z or X once for 180° and twice for 360°. Select PS5 or Xbox below the demo for button tips. See the [controls and combo guide](docs/skate-controls.md), [Air Spin integration](docs/skateboard.md#air-spin), [Skate Park lines](docs/skate-park.md) and [Halfpipe integration](docs/halfpipe.md).

Use [Rope Climb and Cargo Net](docs/climb-lines.md) for suspended ropes and wall traversal. [Spiral Gravity](docs/spiral-gravity.md) shows how to map a runner and camera onto a gravity-aligned track. Each is independently installable.

[Wingsuit](docs/wingsuit.md) accepts any prone Three.js model and a terrain height sampler. Choose **Play flight** for the full route, **Fly** to steer or **Practice landing** to start with the parachute opening. Bank with A / D, dive with W, flare with S and deploy with E. Import the canopy, landing score and six-body crash rig separately as needed.

[Parachute](docs/parachute.md) works independently. Select **Jump** to leave the aircraft. Press E when the gauge reaches green and brake with S near the ground. **Play jump** demonstrates the complete route. Wingsuit 0.3 also uses this canopy and retains the earlier import paths.

Open **Explore → Vehicles → Forklift** for the [warehouse tasks and integration guide](docs/forklift.md). Select a task, click **Play task**, then drive or move a fork control to take over. To try the first pickup yourself, drive forward with W until the truck stops, then raise the forks with E.

In **Vehicles → Excavator**, try **Scoop → To truck → Dump**. The bucket cuts a groove in the pile, and each clod must come to rest inside the selected target. See the [quarry guide](docs/excavator.md) for manual controls and integration in a host physics world.

In **Vehicles → Dumper**, try **Load truck → Drive → Tip load** to carry that soil away. Switch to **Reverse tip** to start with a full bed and back up to the pad. The [dumper guide](docs/dumper.md) covers the controls and how to share a physics world with another machine.

The [Stunt Motorcycle](docs/motorcycle.md), [Helicopter](docs/helicopter.md) and [Jet Ski](docs/jet-ski.md) include [optional 3D models](docs/cli.md#optional-3d-models). Choose **Mechanics only** for your own artwork or **With 3D model** to install the animated rig. On the motorcycle page, try switching between **3D Stylized** and **3D Simple** during a wheelie.

## Install from source

Run these commands from the SceneBricks checkout. Replace `../game` with your npm project directory. Inspect the plan before installing.

```sh
npm run om -- search grapple
npm run om -- info rope-swing
npm run om -- add rope-swing@0.1.0 --project ../game --dry-run
npm run om -- add rope-swing@0.1.0 --project ../game
npm install --prefix ../game --ignore-scripts
npm run om -- check --project ../game
```

Installations contain editable files under `src/open-mechanics/` and an `open-mechanics.lock.json` recording modules, versions, parameters, peer pins and source digests. Keep the npm lock and installed source in your own repository. The installer never runs dependency scripts. Reconcile local changes in version control before updating an installation.

### Reproduce earlier revisions

Open **History** on a module page or run `npm run om -- history rope-swing`. Each entry identifies a local Git snapshot of the implementation or its dependencies. Several development commits may have the same semantic version. Use the commit hash to distinguish them. Compare the changed files and try the printed pinned install command in a fresh folder. Old code requires its own review. No old demo code is evaluated just to list history.

**Export preset** records the enabled modules with their exact versions and parameter values. A build from clean module sources can include its Git commit. Use `npm run om -- add --config ./playground.json --project ../game` to reconstruct the selection. See the [CLI guide](docs/cli.md) and [consumer template](templates/playground.ts). A preset does not include your level, artwork, camera or save state.

### Bring a character

Use the Character menu to swap Explorer and Capsule rig during a swing. The optional [rig adapter](docs/characters.md) accepts a Three.js model, maps motion states to clips, blends transitions and looks up equipment attachment points on bones. Your rig can change independently of the capsule, controls and camera. Address scale, mesh alignment and animation rights when integrating another model.

## Verify and contribute

Start with a [small contribution](docs/starter-issues.md), bring a mechanic from your own project or share a repeatable test on a device you use. See the [module walkthrough](CONTRIBUTING.md#from-a-fork-to-a-playable-module) for the generator, example and review process.

```sh
npx playwright install chromium
npm audit --audit-level=moderate
npm run verify
```

The verification command checks policy, runs Vitest and strict TypeScript, generates the static registry and docs, builds the site, captures demos and runs Playwright against a project subpath. It includes a generated module in an isolated fixture and a complete course replay. A passing run refreshes tracked preview images and local verification evidence. A simple build without matching evidence shows unverified status. Verification covers the exercised scenarios and browser, with no implication of stability or security.

| Area | Entry point |
| --- | --- |
| Source contract and search API | [Module contract](docs/module-contract.md) · [Schema](packages/module-schema/schema.json) |
| Reusable simulation | [Core](packages/core) · [Implementation decisions](docs/decisions.md) |
| Demo host and React catalog | [Playground](apps/playground) · [Website](apps/website) |
| Human and AI contributions | [Contributing](CONTRIBUTING.md) · [Agents](AGENTS.md) · [AI contribution guide](docs/ai-contributions.md) |
| Trust and release process | [Security](SECURITY.md) · [Supply chain](docs/supply-chain.md) · [Maintainers](MAINTAINERS.md) |
| GitHub Pages and permissions | [Administrator setup](docs/github-setup.md) · [Deployment workflow](.github/workflows/pages.yml) |
| Test results and remaining work | [Progress](PROGRESS.md) |

The static output is `dist/`. Serve it over HTTP with JavaScript, font and WebAssembly support and cross-origin access to public demo scripts. GitHub Pages requires no custom domain. Configure CODEOWNERS, protected branches, reviewers and the Pages environment before public use. The repository owner controls publication.
