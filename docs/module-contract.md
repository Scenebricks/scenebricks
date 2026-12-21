# Module contract v1

The [JSON Schema](../packages/module-schema/schema.json) defines the on-disk manifest. The [TypeScript declarations](../packages/module-schema/types.ts) describe the same contract. Run `npm run registry` to check shape, ranges, dependency closure, file layout and portable imports. [Shared config validation](../packages/module-schema/config.ts) checks imported settings without loading Node APIs in the browser.

## Required files

A module lives at `modules/<category>/<id>/`. IDs are unique across categories. The shared host reserves `hero` and `playground`. Use lowercase kebab case and explicit semantic versions. Start with `npm run om -- create-module my-id --category utility --author github-login`.

| File | Contract |
| --- | --- |
| `manifest.json` | Versioned metadata, dependencies and user-facing configuration |
| `index.ts` | Public framework-independent implementation, with named exports |
| `example.ts` | Small runnable integration using only installed sources and declared peers |
| `demo.ts` | Default export matching [Mount](../apps/playground/types.ts) |
| `index.test.ts` | Vitest assertions for actual behavior, invalid inputs and cleanup |

Keep extra reusable files at the module root with simple names such as `math.ts` or `surface-tools.ts`. Use `demo/` for optional TypeScript helpers used only in previews. Keep tests in `*.test.ts`. Runtime source files use static imports and relative paths. They can import files delivered with the chosen dependency closure. Declare core usage using `runtime: true`. Demo and test code, examples, the catalog and the CLI stay in the development checkout. Entry points, reusable helpers, manifests, listed assets, required core files and the project license are installed into the consumer.

## Optional reference model

Set `referenceModel: true` to offer a procedural Three.js rig in the module's root `model.ts`. Declare the Three.js peer and provide a non-empty source file. See the [installation guide](cli.md#optional-3d-models). The entry, helpers and example must work without the rig. The registry checks both import boundaries. Avoid new dependencies, demo imports, network requests, global listeners, hidden clocks and renderer ownership. Keep artwork optional and original.

- Export `createModel(parent, { color? } = {})`. Attach an owned `root` group under the supplied identity parent. Expose named local attachment objects in `mounts` and document their coordinate conventions. The host owns attachments it adds.
- Implement `update(state)` from the controller's current pose. Animation must not step the physics world, sample input or mutate gameplay. A custom host can use the same values for another mesh. Keep the controller's collision geometry in mind when choosing model dimensions.
- Implement `dispose()` to detach the rig and free its own geometries and materials. Leave the scene, simulation and shared resources alive. Test movement, part alignment, restarts and teardown. Run a clean install both with and without the model before review.

The current modules use code-generated geometry. No Blender export, skeleton format or automated asset retargeting is required. The [motorcycle](motorcycle.md) demonstrates two independent meshes using the same live pose.

## Manifest fields

Use [the sample manifest](../templates/module/manifest.json) as a minimal starting point. The parser rejects additional fields, commands and arbitrary package references.

| Fields | Guidance |
| --- | --- |
| `schemaVersion`, `id`, `name`, `version` | Use schema version 1. Match the directory ID exactly. Give the display name a human-readable form. |
| `category`, `capability`, `tags`, `description` | Match the directory category. Use an optional common capability slug for interchangeable implementations and searchable terms for their trade-offs. |
| `author`, `contributors`, `license` | Credit the primary GitHub login and other contributors' logins. The project uses MIT for original code. |
| `assets` | List every file in `assets/` with its module-relative `file`, `author`, SPDX `license` and public HTTPS `source`. Use an empty array for original procedural geometry. See the license and asset rules below. |
| `dependencies`, `peers` | Map module IDs and reviewed npm package names, respectively, to semver ranges. Use empty objects if none. The initial peer allowlist includes `three` and `@dimforge/rapier3d-compat`. |
| `dependencyParameters` | Optionally choose which controls to display for each direct dependency on this module's page. See [dependency controls](#dependency-controls). |
| `conflicts`, `runtime` | List incompatible IDs in the optional conflicts array. Set runtime to true only for modules needing `packages/core`. Name a conflict explicitly when two implementations require exclusive control. |
| `backends`, `devices`, `inputs` | Declare the demo's actual target renderer backends, devices and controls. Distinguish fallback support from measured browser evidence. |
| `visualProfiles` | Optional ordered list of distinct visual styles available in the live demo. The first entry is the default preview. |
| `api`, `lifecycle` | List typed public calls and detail setup, update order, reset, disposal and ownership. Document the coordinate frame and time base. |
| `parameters` | Use the same names and defaults as the implementation. Parameter keys begin with a letter and contain letters, digits and underscores. |
| `events`, `outputs`, `controls` | Document emitted event names and outputs as arrays. Map control labels to instructions. Empty collections are valid where inapplicable. |
| `compatibility`, `limitations`, `status` | Include version or hardware caveats, performance cost and unsupported cases. Allowed maturity values are `experimental`, `beta` and `stable`. Maintainers decide promotion. |

### Dependency controls

A demo may use only part of a dependency. For example, Wingsuit uses the parachute canopy after a glide and provides its own launch. Its manifest can select the applicable controls with `"dependencyParameters": { "parachute": ["openingTime", "canopySpeed", "turnRate", "sinkRate"] }`.

Each key must name a direct dependency. Each array lists unique parameter names in display order. The registry checks them against the resolved dependency version. Omit a dependency to show all its controls or use `[]` to hide its entire panel. These choices apply only to this demo's sidebar. The demo receives complete settings, including defaults for hidden parameters. The dependency's own page, Playground controls, exported configurations and installed files stay unchanged.

### Controller tips

Include concise button instructions in the manifest's `controls` object. When both `PS5` and `Xbox` are present the studio displays a switchable tip below the viewport. This selector changes the legend only. Bind the same actions in the input adapter and test the buttons in the real demo. Keep hardware checks separate from simulated API input. See [skate controls](skate-controls.md) for an example.

### Visual styles

Use `"visualProfiles": ["3d-stylized", "3d-simple"]` when a demo opens in a stylized scene and also offers a simplified view. Each entry must correspond to an implemented preview. A single style needs just one entry. Omit the field when the demo has no declared style. Explore lists only styles present in the catalog and matches any entry in a module's list. Modules without this field remain discoverable when the style filter is clear.

For multiple styles, read the initial `visualProfile` from the demo mount context and implement `setVisualProfile(profile)` on the returned demo. Import the `VisualProfile` type from the playground's `types` helper. The studio builds the buttons from the manifest. The host validates requests and acknowledges successful changes. Retain control bindings, camera, clocks and physics bodies across changes. Dispose every view at teardown. See the [skateboard demo](../modules/vehicles/skateboard/demo.ts).

| ID | Label | What the preview shows |
| --- | --- | --- |
| `2d` | 2D | A flat presentation using sprites, layers or planar artwork. |
| `3d-simple` | 3D Simple | Simplified geometry and a scene designed to make the behavior easy to see. |
| `3d-stylized` | 3D Stylized | A distinctive art direction carried through the shapes, palette and setting. |
| `realism-1` | Realism 1 | Natural-looking material or lighting cues on the subject, with simplified surrounding geometry. Realistic Water demonstrates this through surface ripples, reflections and refraction. |
| `realism-2` | Realism 2 | Detailed naturalistic forms, materials and lighting across both the subject and its environment. |

These labels describe appearance. A change of character rig, animation clip, camera, shader backend or mesh resolution can preserve the same visual style. Document animation methods such as procedural posing, inverse kinematics or clip blending in the API and example. Keep visual choices separate from simulation parameters and dependency resolution. Measure performance independently on the target device. Neither realism label implies physical accuracy, hardware requirements or an FPS target.

### Parameter variants

Each variant has a nonempty label and a default. The editor derives its controls from these definitions.

```json
{
  "height": { "type": "number", "label": "Height", "unit": "m", "min": 0, "max": 3, "step": 0.1, "default": 1.5 },
  "count": { "type": "number", "integer": true, "label": "Count", "unit": "", "min": 1, "max": 5, "step": 1, "default": 2 },
  "foam": { "type": "boolean", "label": "Foam", "default": true },
  "tint": { "type": "color", "label": "Tint", "default": "#009999" },
  "quality": { "type": "select", "label": "Quality", "options": ["low", "high"], "default": "high" }
}
```

Bounds are inclusive. Number steps specify editor increments. Scripts may supply intermediate values. Set `integer` for whole counts. Use an empty unit for dimensionless controls. Validate runtime calls too, since developers may bypass the catalog entirely.

## Demos and composition

A mount function receives a canvas, overlay, configuration map keyed by module ID, capture flag and frame callback. It can return a demo immediately or via a promise. Render the real module and call `frame()` after a completed frame. Implement `configure`, `reset` and `dispose`. Add `stats` or `debug` where useful. Handle resizing, release listeners and GPU resources, and stop animation loops on teardown. The capture flag may select a reproducible starting state and camera. Keep screenshots representative of the actual interaction.

For gameplay, [the runtime contract](../packages/core/runtime.ts) uses meters, seconds, +Y up and zero yaw facing −Z. The player owns the simulation clock, collision capsule and mutable state. Select at most one jump policy. A motion extension uses a distinct priority and declares intent before applying motion. Integrate with one camera and one input snapshot. The Playground binds compatible extensions through its typed host. A standalone module needs only its own demo to join Explore. Joining a composed scene also requires host support for the new capability.

## Assets and review

Use public source URLs that point to the original author or rights statement. The accepted SPDX values in v1 are `CC0-1.0`, `CC-BY-4.0`, `MIT` and `OFL-1.1`. Include a plain-text `LICENSE` in the module folder for assets other than CC0. Preserve notices, identify changes and satisfy license-specific requirements. The installer copies this file with the module.

Put assets directly under `assets/`. Supported extensions are `jpg`, `png`, `webp`, `glb`, `ogg`, `wav`, `ktx2` and `woff2`. The policy caps each asset at 2 MiB, each module source file at 192 KiB and each module at 8 MiB. Automated metadata checks cannot establish ownership. Maintainers must verify rights and inspect every addition.

## Static API

Resolve these paths relative to the deployed project base, including any GitHub Pages repository prefix. A build emits the files under `apps/website/public/registry/`. Search the index locally. Treat all strings as data.

| Relative URL | Representation |
| --- | --- |
| `registry/index.json` | Array of manifests enriched with repository-relative `source`, `demo`, `tests`, example source text and an initial verification state |
| `registry/schema.json` | Draft-07 schema for source manifests |
| `registry/dependencies.json` | Object keyed by ID containing the version, dependencies, peers, conflicts and runtime requirement |
| `registry/history.json` | Object containing a source commit in `head` when available, otherwise null, and `revisions` keyed by module ID |
| `registry/<id>/manifest.json` | Canonical module manifest |
| `registry/<id>/index.ts` and `registry/<id>/example.ts` | Entry source and integration example for inspection |
| `registry/<id>/model.ts` | Optional animated vehicle source when `referenceModel` is true |
| `registry/<id>/README.md` | Generated API, parameters, setup, controls, attribution and limitations |

Generated entries start unverified. A successful `npm run verify` records evidence for the tested revision and updates the catalog. Rebuilding with changed inputs invalidates the previous result. Never infer a pass from a manifest, a thumbnail, maturity or the presence of a test file. For installation, use the reviewed Git checkout and the [CLI](cli.md). The entry source endpoint alone omits helpers and transitive dependencies.

## Revision metadata

Each revision has `id`, `version`, `commit`, `date` in UTC, repository-relative module `path`, `tags` and `changed`. Changes within the module are relative to that folder. Changes to its dependency closure or shared runtime use repository paths. The registry walks local first-parent history for module and core changes and includes available local release tags. A project tag such as `vX.Y.Z` identifies a project snapshot. A module tag can use `id@X.Y.Z` or `modules/id/vX.Y.Z` and must match that module's manifest version. Commit summaries and author details are omitted.

History is limited to available, compatible snapshots. Incomplete trees, missing objects or unsupported manifests can leave gaps. An empty array means the checkout supplies no eligible history for that ID. The newest compatible commit may predate the current build if no relevant files changed. `head` identifies the build's Git source when the installable source tree is clean.

Presets and installation locks can carry an optional full lowercase Git commit in `revision`. Pinning applies to the whole set, including transitive module source and the optional shared runtime. Tags are resolved before writing a lock. Current browser checks apply only to the current build. See [historical installation](cli.md#find-and-install-an-older-implementation) for comparisons and rollback.
