# Reviewing dependencies and demos

A contribution may include code that runs in Node during validation and code delivered to other developers and browsers. Review both. Keep a clean trusted checkout for comparison. Use isolated, disposable machines for unfamiliar patches. Keep credentials, browser profiles, signing agents and production services out of reach. A contributor can change the checker on their own branch. Review the checker and automation diff against the trusted base first.

## Local checks

On Node 24.14 or newer in a Git checkout, run these commands after source review.

```sh
node scripts/lock.ts
npm ci --ignore-scripts
npm audit --audit-level=moderate
npm run lint
npm test
npm run build
npm run e2e
```

Install Playwright Chromium from the reviewed toolchain for browser tests. The [npm clean install](https://docs.npmjs.com/cli/v11/commands/npm-ci/) uses the submitted lock and suppresses dependency lifecycle scripts with this flag. It replaces the checkout’s installed dependency directory. Explicit npm commands, tests, transforms and builds can still execute code. [npm audit](https://docs.npmjs.com/cli/v11/commands/npm-audit/) sends dependency data to the configured registry to check known advisories. Investigate findings and outages. Do not apply force upgrades automatically.

| Check | What gets checked |
| --- | --- |
| `scripts/lock.ts` | The [npm v3 lock](https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json/), permitted root packages, exact pins, workspace links, lifecycle flags, registry URLs, SHA-512 field shape and SPDX metadata. npm checks archive integrity during installation. |
| `npm run lint` | Tracked and nonignored working files, path case collisions, regular files, size, common credential patterns, unsafe direction markers, manifest and asset metadata, import boundaries and selected risky TypeScript syntax. |
| `scripts/review.ts` | Parses module, template, runtime and playground TypeScript. Flags common dynamic execution, network and storage APIs, remote payloads and imports outside review boundaries. Scans file signatures and rejects external GLB URIs. |
| `scripts/notices.ts` | Matches installed non-development versions and license IDs to the lock. Includes package license and notice text plus module credits in `registry/THIRD_PARTY_NOTICES.txt` for the static site. |
| Browser checks | Run real demos and inspect failed assets, external requests, console errors and interaction. Review the network panel manually for behavior reached only after input. |

## Dependency changes

1. Explain the need and whether the dependency ships to browsers, consumer projects or build machines. Compare bundle impact and API compatibility. Review upstream ownership, provenance, known advisories, release notes, source changes and redistribution terms.
2. Keep direct dependencies pinned at the workspace root. Update the relevant list in `scripts/lock.ts` with maintainer review. Module peers are restricted to Three.js and Rapier in schema v1. A change here also needs installer, schema, notice, compatibility and clean-consumer checks.
3. Inspect every lockfile change, including optional platform packages, URLs, integrity values and unexpected lifecycle flags. The initial exceptions for declared install hooks belong to esbuild and fsevents. Installs still suppress their hooks. MIT, BSD-3-Clause, ISC, Apache-2.0 and OFL-1.1 metadata pass the initial filter. The MPL-2.0 exception is limited to development-time Lightning CSS packages.
4. Rebuild from a fresh checkout. Compare the generated notices with the shipped files. Confirm font notices, Lucide’s embedded Feather credits and any separately licensed embedded code. Automated license labels alone cannot establish redistribution rights.

## Asset review

Commit original procedural content or rights-cleared assets. The manifest must list each asset file exactly once with its author, HTTPS source and license ID. Keep any required copyright statements, attribution, modification notices and license text in the module’s `LICENSE` file. Include this file for non-CC0 assets. Reject unknown rights and missing source records. Check the decoded content, dimensions, embedded data, external references and personal metadata.

The file budget is 192 KiB per module text file, 2 MiB per media asset and 8 MiB per module. Other text files are limited to 1 MiB. These bounds and header checks cannot detect decompression bombs or all malformed files. Use a disposable viewer.

## Limits and escalation

Static analysis can miss obfuscation, transitive behavior, browser-only paths and new credential formats. This scan covers current files. Review Git history separately before publishing. Treat suspicion as a reason to pause release and investigate privately under [the security policy](../SECURITY.md). Never attach secrets to a public issue. Configure [repository protections](github-setup.md) separately.
