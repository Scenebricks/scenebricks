# Project stewardship

The project owner retains administrative control, including access grants, name and visibility decisions, repository policies and publication. This document grants no permissions. Configure the [hosting and review controls](docs/github-setup.md) before accepting external executable contributions.

## Roles and progression

Anyone can fork, submit changes, test modules or offer reviews. Contributors receive attribution through authorized GitHub identities and manifest credits. A merged patch conveys no repository access.

A maintainer may nominate someone who has repeatedly shipped tested changes, reviewed other people’s work and demonstrated good judgment about licensing, security and user reports. Document examples, intended scope and any conflicts. The owner confirms consent, reviews account security and grants only the permissions needed. Begin with triage or supervised reviews. Code owner responsibilities require explicit write permission and an owner decision. Do not add contributors to the administrators group for routine maintenance.

The owner reviews team membership and access after responsibility changes and before releases. Revoke unused access, remove departed members from protected teams and rotate any shared credentials they could reach. An uninvolved reviewer handles conflicts. The owner records consequential decisions and their rationale without disclosing sensitive details.

## Reviewing a contribution

1. Check the [acceptance criteria](CONTRIBUTING.md), authorship, asset rights and any AI assistance. Reject unverifiable redistribution rights and unexplained bundles.
2. Inspect the diff against the trusted base, especially workflows, lockfiles, tooling, scripts, runtime boundaries and imported code. Follow the [supply-chain review](docs/supply-chain.md) before approving an isolated fork workflow.
3. Reproduce the behavior in a clean consumer and an existing project. Play the demo, change parameters, test reset and cleanup, inspect resource use and exercise adjacent mechanics. Confirm that docs, manifest defaults, compatibility and limitations match the observed results.
4. Require the `validate` check and an independent code owner’s approval on the latest changes. Resolve outstanding review threads. Approving a CI run permits testing only. A maintainer merges deliberately after review.
5. Record test evidence separately from maturity. New submissions start experimental. Promote only after repeatable use, supported-device evidence, API review and a documented migration path.

## Release procedure

- Select the reviewed `main` commit. Review the change log, license and notices, metadata and unresolved security reports. Bump module versions for behavior or API changes, including breaking changes before 1.0. Record dependency changes, migration instructions and known regressions.
- Rebuild the exact commit in a clean environment, run `npm run verify` followed by `npm run pages:check`, compare generated registry entries and demo captures, and verify asset paths under a project subpath. Never deploy a pull request artifact. Follow the [Pages release steps](docs/github-setup.md#first-release-and-subsequent-updates) for destination binding and smoke tests.
- Obtain explicit owner authorization for each publication destination. A maintainer must approve externally contributed executable code before publication. Confirm the protected environment, provenance and commit before approving a Pages release.
- Record the resulting deployment URL and verify the live catalog, module deep links, registry, license notices and playground before announcing availability. For a versioned release, tag the reviewed commit and include exact module versions in the release notes after authorization. npm publication is a separate decision.
- If a regression escapes, pause deployment. Revert via a reviewed pull request, rebuild and verify the corrected site. Advise consumers about affected versions and how to recover without overwriting local edits. Follow [security response](SECURITY.md) for suspected exposure.
