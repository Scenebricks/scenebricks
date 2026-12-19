# Security policy

## Report a problem privately

Please report issues affecting the latest reviewed revision, including experimental modules, demos, the CLI and release tooling. No historical support window or stable release line has been established.

On the canonical GitHub repository use **Security and quality → Advisories → Report a vulnerability** when available. [GitHub private vulnerability reporting](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository) requires administrator setup. If the button is absent, request a confidential contact channel from the project owner without posting any details. For an unpublished checkout use the existing private project channel. Never post sensitive details in a public issue, discussion, PR, attachment or build log.

Include the affected Git revision, module IDs and versions, environment, impact and a minimal harmless reproduction. Remove credentials, personal data, local paths and unrelated source. Do not probe other people’s systems or upload sensitive data. Coordinate disclosure with maintainers.

## Maintainer response

1. Acknowledge privately. Limit access to the report and identify affected modules, published artifacts, versions and consumers.
2. Contain the issue. Stop affected deployments and advise users to pin a reviewed revision. Revoke and rotate exposed credentials immediately. Removing a file cannot invalidate a leaked credential.
3. Reproduce in isolation, patch and add a regression test. Obtain independent maintainer review. Recheck releases and generated files on a clean machine.
4. Coordinate a fix, advisory and migration instructions. Include affected revisions and how users can check edited copies of installed modules. Credit reporters with their permission.

## Execution boundaries

Treat all submissions and manifests as untrusted. Review every changed executable path, including tests, examples, dependencies, action definitions and media decoders. Use a disposable environment without secrets. Never execute fork code on a privileged runner, with publishing credentials or via `pull_request_target`. Keep validation separate from deployment. No automatic merges or publication of external code without maintainer approval.

Static demos can consume CPU and GPU resources. An iframe, a content security policy and origin checks reduce some exposure. Directly opening a demo can change the protections applied by its embedding page. A static site cannot provide process isolation for contributed scripts. Only reviewed code belongs on the published site. Keep user secrets out of demos and client environment variables.

See [supply-chain checks](docs/supply-chain.md), [repository setup](docs/github-setup.md) and [release review](MAINTAINERS.md). Automated checks provide evidence for review. They cannot establish that arbitrary code is safe.
