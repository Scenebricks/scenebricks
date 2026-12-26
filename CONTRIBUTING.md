# Contributing to Open Mechanics

A useful contribution solves one recognizable problem in another developer's existing scene. A second implementation is welcome when it offers a meaningful trade-off. Describe that difference and use a distinct ID with a shared capability.

New here? Try a [starter task](docs/starter-issues.md). Check open issues for existing work and describe your test plan before starting a large change. A reproducible device test or a documentation correction is a useful first contribution too.

## From a fork to a playable module

1. Fork the canonical repository, clone your fork and make a focused branch. Review [conduct](CODE_OF_CONDUCT.md) and [security guidance](SECURITY.md). Use GitHub's no-reply email if desired. Review your staged changes and author metadata before sharing.
2. Use Node 24.14 or newer. Review the lockfile, then run the setup commands below. Run unfamiliar changes only in an isolated checkout without credentials.
3. Search the registry for an existing implementation. Explain any overlap. For a new module replace the example names in the scaffold command with your category, unique ID and GitHub login.
4. Replace the template's rotation behavior and tests. Follow the [module contract](docs/module-contract.md) for files and metadata. Keep module imports independent of the browser host. Use [the AI contribution workflow](docs/ai-contributions.md) when working with a coding agent.
5. Build a focused demo and a minimal integration example. Give users one clear action to try. Test the interaction, configuration controls, reset, activation, deactivation and disposal. Check keyboard usability, the small-screen layout and any input modes you advertise.
6. Validate the full repository and test installation in a separate project. Check for console errors, unintended requests, missed collisions, incompatible configurations and stale state. Include the actual commands and observed behavior in the PR.
7. Open a pull request against `main`. Include provenance, dependency changes, performance trade-offs, limitations and meaningful visual or test evidence. A maintainer reviews the code, example, asset rights and browser behavior before merge. External code requires maintainer approval before release. Contributing grants no write or administrative access.

### Set up and scaffold

```sh
node scripts/lock.ts
npm ci --ignore-scripts
npx playwright install chromium
npm run om -- search rotation
npm run om -- create-module orbit-pivot --category utility --author github-login
npm run registry
npm run dev
```

The generated sample in `modules/utility/orbit-pivot` is playable before editing. Inspect its card and try pausing it with Space. Vite discovers demo entry points automatically. Regenerate the catalog after editing metadata. Keep generated files out of your patch.

### Check before review

```sh
npm run om -- check
npm run verify
npm run om -- add orbit-pivot@0.1.0 --project ../test-app --dry-run
```

`npm run verify` runs policy checks, Vitest, registry generation, typechecking, the production build, fresh demo captures and Playwright. Its [contribution test](tests/contribution.spec.ts) also builds an isolated copy with only a freshly generated module. Examine the actual result before submitting a module.

Repeat the last command without `--dry-run` in a disposable consumer. Install dependencies there with `npm install --ignore-scripts`, run the example and verify `npm run om -- check --project ../test-app` from the repository. The [CLI guide](docs/cli.md) explains how to review the lockfiles and handle preexisting edits.

## Acceptance criteria

- **Reuse.** A small documented API works in a clean TypeScript and Three.js project without the catalog. The module names its owners for inputs, state, camera, GPU resources and cleanup. Preserve host resources on disposal.
- **Contract.** The manifest matches code defaults, units, limits, peers, devices and backend. Use semantic versions. Keep new submissions experimental. Document known constraints and incompatible combinations.
- **Evidence.** Exercise behavior and failure cases with Vitest. Include a working browser demo, a deterministic scenario where feasible, and a real interaction check. Demonstrate what changes when a parameter is adjusted. Preview captures must come from the running implementation.
- **Attribution.** Use a GitHub login for the primary author and list other contributors by login. Use the collective project credit only for project-authored work. Keep private contact details out. Original code is submitted under the repository MIT license by authors with rights to contribute it. Record the source, author, exact license and required notices for every external asset. Omit material with uncertain rights.
- **Reviewability.** Include readable, formatted source and tests. Describe every new dependency and justify its version, license and browser cost. Avoid hidden network calls, analytics, runtime downloads, generated bundles and build hooks. Changes to dependencies, runtime, installer, automation or schema need the appropriate maintainer review. Do not weaken checks to allow a contribution.
- **Release.** Maintainers rerun the checks on the reviewed revision, verify installation and demo behavior, assess compatibility and record release notes. The owner retains administrative control. See [maintainer procedures](MAINTAINERS.md).
