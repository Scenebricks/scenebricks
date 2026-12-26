# Installing source from a checkout

Use a reviewed SceneBricks Git revision and Node 24.14 or newer. From the repository root run `node scripts/lock.ts` and `npm ci --ignore-scripts`. Use the local CLI until a maintainer announces an official distribution. Treat the chosen Git revision as part of your dependency record.

## Project name and compatibility

SceneBricks began as Open Mechanics. The local command remains `npm run om --`. Version 1 keeps `src/open-mechanics/` and `open-mechanics.lock.json` so existing installations and revision-pinned imports continue to work. The original MIT notice and first-party module authorship records retain the earlier collective name. The catalog displays this same group as SceneBricks Contributors. New contributions should use the author’s GitHub login.

## Discover

```sh
npm run om -- list
npm run om -- search water
npm run --silent om -- search movement --json
npm run --silent om -- info rope-swing
npm run om -- check
```

Search covers IDs, titles, descriptions, categories, tags and capabilities. `info` includes the API, parameters, integration example and source paths. `check` from the repository validates module layouts and metadata. `npm run registry` also checks reusable imports and emits [static metadata and docs](module-contract.md). The CLI only reads the local checkout. Incomplete folders still being scaffolded are excluded from discovery commands. Strict registry validation rejects them.

## Find and install an older implementation

Run `npm run om -- history rope-swing` or open **Revision history** on the Grappling Hook page. Several snapshots can have the same module version. A commit identifies one exact tree including the controller and shared runtime. The history lists real local changes, with release tags where they exist. A development snapshot can contain unreviewed or obsolete code. Check its source and dependency versions before using it.

Replace `COMMIT` below with a commit from your history and use the version recorded next to it. Keep the older copy in a separate consumer so that your current edits remain untouched.

```sh
npm run --silent om -- history rope-swing --json
npm run --silent om -- info rope-swing@0.1.0 --revision COMMIT
git diff COMMIT HEAD -- modules/traversal/rope-swing modules/movement/third-person packages/core
npm run om -- add rope-swing@0.1.0 --revision COMMIT --project ../older-game --dry-run
npm run om -- add rope-swing@0.1.0 --revision COMMIT --project ../older-game
npm install --prefix ../older-game --ignore-scripts
npm run om -- check --project ../older-game
```

- `list`, `search`, `info`, `init`, `add` and `check` accept `--revision`. Use a full commit hash, an unambiguous hexadecimal prefix of at least seven characters, `HEAD` or an exact local tag. The CLI resolves it to the full commit once. It reads bounded, regular files from the local object database with [git ls-tree](https://git-scm.com/docs/git-ls-tree) and [git cat-file](https://git-scm.com/docs/git-cat-file). It disables [lazy fetching](https://git-scm.com/docs/git), leaves your working tree in place and runs today's installer. It never imports the old scripts, demos or modules.
- Use a full Git clone with tags and a Git client supporting `--no-lazy-fetch`. Source archives have no history. A shallow clone can only list the history it contains. A missing commit, unsupported schema, linked file, incompatible range or unavailable source blocks installation. The snapshot reader caps a source tree at 4,096 files, 2 MiB per file and 64 MiB total.
- The lock's optional `revision` pins the whole selection. Future additions and checks reuse the pin. The CLI rejects any mismatch between an explicit revision, the preset and the lock. Try a different revision in another target. Without a source pin the CLI uses your current working files, including development edits.
- The static website runs the current demos. Historical metadata and source previews do not certify those older demos. Review and test an old snapshot in isolation, including its dependency audit and compatibility with your current host.

## Install into an existing project

Replace `../game` with the consumer path, relative to the repository. The supported initial layout is an npm project with ordinary files and a bundler that can import TypeScript. Use `--project` even when adding a single module.

```sh
npm run om -- add rope-swing@0.1.0 --project ../game --dry-run
npm run om -- add rope-swing@0.1.0 --project ../game
npm install --prefix ../game --ignore-scripts
npm run om -- check --project ../game
```

The first command prints the dependency pins and planned file changes. The second resolves `third-person` automatically, copies the TypeScript sources, MIT notice and manifests under `src/open-mechanics/` and adds any missing dependencies to `package.json`. The CLI never launches npm, evaluates a demonstration or executes installation hooks. The third command belongs to the consumer's dependency installation workflow. Review npm configuration and any dependency changes before running it. `check` verifies source digests, declarations and the installed versions. Run your own integration tests afterward.

For a clean folder, `npm run om -- init --project ../game` creates a private ESM package and empty lock. `add` also initializes automatically. These commands leave the scene, camera, input and render loop under application control. To install a rendering module by itself, use `npm run om -- add stylized-water --project ../game` followed by the consumer dependency install. That selection requires Three.js and its types, with no gameplay runtime or Rapier.

### Optional 3D models

The [motorcycle](motorcycle.md), [helicopter](helicopter.md) and [jet ski](jet-ski.md) advertise `referenceModel: true`. By default the CLI copies the mechanics and leaves out the rig. To request the rig, choose **With 3D model** in the studio or pass the flag below. You can also run this after installing the controller alone.

```sh
npm run om -- add motorcycle@0.1.0 --with-model --project ../game --dry-run
npm run om -- add motorcycle@0.1.0 --with-model --project ../game
npm install --prefix ../game --ignore-scripts
npm run om -- check --project ../game
```

The flag applies to explicitly requested modules that offer a rig. If none do, the command fails before writing. Earlier model selections survive later installations. The lock records their IDs in `models` and checksums the corresponding files. To reconstruct a mixed selection in a clean project, install the controller set at the recorded revision, then repeat `add --with-model` for the IDs in `models`. Keep custom art and adapters in a separate folder so locked source can still be verified.

The model adds the vehicle and its animated parts. The host supplies lighting, renderer, camera, terrain and input. The [model contract](module-contract.md#optional-reference-model) describes binding and teardown.

### Import in a consumer

An `example.ts` is written relative to its module folder. Adjust those imports if you move the example. With `rope-swing` installed, this consumer code can live under `src/`.

```ts
import { createController } from './open-mechanics/modules/movement/third-person'
import { createRopeSwing } from './open-mechanics/modules/traversal/rope-swing'

const player = await createController({
  spawn: { x: 0, y: 0, z: 3 },
  boxes: [{ center: { x: 0, y: -0.5, z: 0 }, size: { x: 20, y: 1, z: 20 } }],
  anchors: [{ x: 0, y: 9, z: -4 }]
}, {}, [createRopeSwing({ ropeLength: 8 })])

// Each frame, pass real elapsed seconds and the host's input snapshot.
player.advance(1 / 60, { z: -1, grapple: true })
console.log(player.state.mode, player.state.position)
// On teardown
player.dispose()
```

## Reconstruct a Playground selection

Export configuration from the Playground, save it as `playground.json` beside the checkout and import it into a clean target. A v1 export lists the enabled modules, exact versions and parameter values. When a full Git commit is present in `revision`, the CLI uses that snapshot automatically. You can also specify `--revision COMMIT` when importing an unpinned preset. Missing dependencies, conflicts, incompatible backend or device sets, unsupported versions, unknown fields and invalid settings produce errors. The CLI fills in omitted parameter defaults within an explicitly selected module.

```sh
npm run om -- add --config ../playground.json --project ../game --dry-run
npm run om -- add --config ../playground.json --project ../game
npm install --prefix ../game --ignore-scripts
npm run om -- check --project ../game
```

For the five movement modules, copy [templates/playground.ts](../templates/playground.ts) to the consumer's `src/playground.ts`. For a smaller selection, remove each unused import and matching factory registration. With JSON imports enabled, a consumer `src/main.ts` can then use the saved settings directly.

```ts
import { createPlayer } from './playground'
import lock from '../open-mechanics.lock.json'

const player = await createPlayer({
  spawn: { x: 0, y: 0, z: 3 },
  boxes: [
    { center: { x: 0, y: -0.5, z: 0 }, size: { x: 20, y: 1, z: 20 } },
    { center: { x: 0, y: 1.5, z: -3 }, size: { x: 4, y: 3, z: 2 }, climbable: true }
  ],
  anchors: [{ x: 3, y: 9, z: -4 }]
}, lock.modules)

player.advance(1 / 60, { jump: true })
// Render your model using player.state, then dispose on teardown.
player.dispose()
```

The export describes a combination and tuning. Supply your own level, water volumes, visible meshes, input and camera. The reference scene is in [apps/playground](../apps/playground). This template covers the initial movement extensions. A host that adds another category must invoke that category's API.

### Checking rendering dependencies

The installed water implementations use Three.js only at runtime. In the tested npm tree, `@types/three@0.187.0` additionally brings a Rapier type dependency into development installs. The independent WebGL 2 browser builds for the two water consumers contained no Rapier, React or shared controller imports. Inspect the production dependency tree with `npm ls --omit=dev` and confirm your bundler's output when changing versions.

## Pins and updates

- Each snapshot contains one version per ID. `id@version` requires an exact match. A bare ID selects the version in the chosen snapshot. Combine the two pins when a published version and the exact source revision both matter.
- Commit `open-mechanics.lock.json`, `package-lock.json` and the copied sources. The SceneBricks lock records module versions, validated settings, exact npm peer versions and SHA-256 file digests. The npm lock covers the rest of the dependency graph. Preserve compatible package declarations and review how your npm lock resolves them. Missing dependencies receive exact versions.
- `add` merges selections and keeps previous settings. It rejects a preset that would change an existing module's settings. Compare the preset to your existing lock and apply the intended parameter edits explicitly. Run `check` again. To reproduce only the exported set, start in a clean target.
- Source files are create-only. `add` stops if an installed file changed, a required file is missing or a dependency conflicts. Keep your edits in version control, install the reviewed revision in a fresh directory and merge intentionally. Do not silence the check by changing file hashes. Re-run tests for any local fork.
- Review npm declaration, lock and installed versions together on a conflict. Missing packages can be installed with `npm install --ignore-scripts`. Symbolic links and hard-linked files under managed paths are rejected. Work in an ordinary unlinked npm checkout. Preflight detects conflicts before changes. A disk error or concurrent editor can still interrupt a multi-file operation. Inspect the diff and restore from version control if necessary.

To package a new implementation use [the contribution workflow](../CONTRIBUTING.md).
