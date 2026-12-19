# Packaging a mechanic with an AI coding agent

An example task for an agent is “Package our orbit interaction as an Open Mechanics contribution. Keep the original project untouched, verify it in a separate scene and prepare a reviewable patch.”

## Establish the boundary

1. Identify the exact local input files, owner authorization and any third-party code or assets. Read existing tests and capture a repeatable baseline. Record public behavior and independently adjustable values. Keep private source locations, captures, user data and secrets out of the contribution.
2. Search the checkout using `npm run --silent om -- search orbit --json`. Inspect the closest match with `npm run --silent om -- info <id>`. Compare the API, operating cost, rendering backend, device support, dependencies and limitations. Extend a compatible existing module when that meets the requirement.
3. Choose a small API. Separate host glue, framework state, visuals, level data and audio from the mechanic. For rendering modules, accept the scene or expose a mesh and cleanup function. For gameplay extensions, use the existing input snapshot, state and events in [the runtime](../packages/core/runtime.ts). Decide who advances time and who disposes every allocation.

## Prepare a patch

- For hold buttons and sticks follow the [shared input rules](../AGENTS.md#mobile-gameplay-controls). Check long presses with a second finger on the stick. Keep text selection and copying available outside game controls.
- Work in a fork on a topic branch. Run `npm run om -- create-module orbit-pivot --category utility --author github-login` using the authorized contributor's login. Replace the sample implementation, tests, example, manifest and demo. Leave the original project and unrelated files unchanged.
- Follow the [contract](module-contract.md). Define settings in physical or clearly named visual units. Reject unknown, non-finite and impossible inputs. Keep defaults in sync with the manifest through tests. Describe compatibility honestly, including fallbacks, unsupported devices, known failure cases and any performance measurements with their settings.
- Keep the demo self-contained. Prefer procedural geometry. Review and attribute each external asset separately. Do not import a marketplace model or copyrighted capture to make a demo look familiar. Stop inclusion of any disputed material until a human verifies redistribution rights.
- Validate types, source import boundaries, manifests, license metadata, security policy, isolated behavior and browser output with the [contributor commands](../CONTRIBUTING.md). Exercise a second project using the [installer](cli.md). Compare behavior to the baseline and record exceptions. Screenshots show appearance. Assert state transitions and numerical behavior independently.
- Review the staged diff and commit metadata for personal data, secrets, unrelated edits, unlicensed inputs and generated artifacts. Keep all external communication and publication under the user's control.

## Hand off for human review

Summarize the capability and why existing options fall short. Include the exact local installation command, the smallest working API call, steps to playtest, a list of checks and results, relevant browser and device details, the rights review and unverified assumptions. Note material AI assistance and the human responsible for review. Use the repository PR template. Never fabricate identities, verification badges, stability, performance claims, release URLs or approvals.
