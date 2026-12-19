# GitHub administrator checklist

This checkout does not configure a GitHub account, ruleset, repository, website, domain or npm package. These steps belong to the project owner. The working name reserves nothing.

### Working-name checks on 2026-12-19

The public [GitHub account lookup](https://api.github.com/users/open-mechanics) and [openmechanics.com RDAP record](https://rdap.verisign.com/com/v1/domain/openmechanics.com) returned HTTP 200. Treat both names as occupied. There is no assumed affiliation. The [repository lookup](https://api.github.com/repos/open-mechanics/open-mechanics), [npm package lookup](https://registry.npmjs.org/open-mechanics) and [openmechanics.dev RDAP lookup](https://pubapi.registry.google/rdap/domain/openmechanics.dev) returned 404. Those results do not establish availability, ownership or permission. Nothing was registered or published.

## Before creating anything public

1. Confirm the intended owner account, dedicated organization, repository slug, visibility, code license and rights to distribute each contribution. Confirm the separate decision to publish the website. Keep all work local until authorized.
2. Check the proposed organization against GitHub user and organization search and the organization creation form. Check the repository name under the **confirmed** account. Check the proposed package with `npm view PACKAGE_NAME name` and npm’s naming and ownership controls. Check an intended domain through a registrar and [ICANN Lookup](https://lookup.icann.org/). A missing result or an HTTP error cannot guarantee availability. Resolve conflicts and obtain approval before registering anything. Neither an npm package nor a domain is required to use this project.
3. Review Git history, branch and tag names, messages, author and committer identities, assets, generated previews and public URLs. Check for personal information, credentials, documents unrelated to the project and references to private source material. Inspect [the skateboard provenance record](skateboard.md) and all other redistribution decisions.
4. Use a project identity for public branding. In the approved contributor account open **Settings → Emails**, enable email privacy and copy the exact GitHub-provided no-reply address. Consider enabling the option to block pushes that reveal a private email. A no-reply email can still associate a public commit with a GitHub login.

Run the following commands locally with the approved display name and copied address. Review the output privately.

```sh
git config --local user.name "APPROVED_DISPLAY_NAME"
git config --local user.email "GITHUB_PROVIDED_NOREPLY_ADDRESS"
git var GIT_AUTHOR_IDENT
git var GIT_COMMITTER_IDENT
git log --all --format="%h %an <%ae> | %cn <%ce> | %s"
git shortlog -sne --all
git remote -v
git status --short
```

[GitHub’s email setup guide](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address) explains how the address applies to future commits. Stop before sharing if earlier metadata needs remediation. Coordinate corrections with the owner and affected contributors in a separate private copy.

## Bootstrap without publishing the site

After explicit authorization, use the approved organization and repository. Keep Actions and Pages disabled during the initial import. Do not include secrets or unreviewed history. Make `main` the default branch. In **Settings → General** leave automatic merging disabled. Keep organization base permissions minimal. The owner retains administration. Do not invite outside contributors as writers automatically.

1. Create a visible organization team with the slug `maintainers`. Add only approved reviewers and explicitly grant that team **Write** on the repository.
2. Replace **every** `__ORGANIZATION__` in [CODEOWNERS](../.github/CODEOWNERS) with the confirmed organization login. The placeholder deliberately names no valid owner. If the team slug differs, update it too. Ensure the reviewed file is present on the base branch **before public launch**. Open it on GitHub, check for errors and verify the affected files show the right team. [GitHub code owner requirements](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners) include explicit write access and team visibility.
3. Configure the protected environment and Actions settings below before enabling workflows. Run a reviewed, harmless test PR to register the `validate` check. Leave Pages disabled. Confirm an automatic code owner review request and a read-only validation run. Do not accept public contributions until the rules are enforced.

## Protect main

In **Settings → Rules → Rulesets** create a new branch ruleset named `protect-main`. Set enforcement to **Active**, target the exact branch `main` and leave the bypass list empty.

- Restrict deletion and block force pushes.
- Require a pull request with at least one approval and a code owner review. Dismiss stale approvals after changes, require approval from someone other than the last pusher and require conversation resolution.
- Require status checks before merging. Select **validate** from **GitHub Actions** and require the branch to be up to date. Verify the check belongs to the reviewed workflow.
- Save the ruleset. Confirm an unapproved PR cannot merge. Push a harmless follow-up to the test PR and verify renewed approval and a fresh check are required.

A lone owner can review external submissions but cannot approve their own PR. Arrange a separate trusted reviewer before owner-authored changes require independent approval. Do not grant repository access to an unreviewed account to satisfy a check. See GitHub’s [ruleset creation guide](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository) and [available protections](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets).

## Actions, reporting and deployment

- In **Settings → Actions → General** choose read-only repository contents and packages as default workflow permissions. Disable creation and approval of pull requests by Actions. Require manual workflow approval for all external contributors. Disable passing secrets or write tokens to forks. Limit allowed actions to reviewed publishers and revisions. Use disposable GitHub-hosted runners for contributions. Inspect every workflow and automation diff before approving a run. See [Actions settings](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository) and [secure use](https://docs.github.com/en/actions/reference/security/secure-use).
- In **Settings → Advanced Security**, enable the dependency graph, Dependabot alerts, secret scanning, [push protection](https://docs.github.com/en/code-security/how-tos/secure-your-secrets/prevent-future-leaks/enable-push-protection), [private vulnerability reporting](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository) and code scanning. Use CodeQL default setup for JavaScript/TypeScript and Actions unless already using an advanced CodeQL workflow. Verify the first scan and configure maintainer notifications. See [repository security settings](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-security-and-analysis-settings-for-your-repository) and [local supply-chain checks](supply-chain.md).
- In **Settings → Environments**, create `github-pages`. Under deployment branches select specific branches and tags and allow only a **Branch** rule for `main`. Add the approved maintainer team as required reviewers. Disallow administrator bypass. Enable prevention of self-review when a second reviewer is available. With a sole owner, keep manual owner approval for external releases and require independent PR review. Add no secrets. Review [environment protection options](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments).
- Only after site publication is approved, choose **Settings → Pages → Build and deployment → Source → GitHub Actions**. Use the existing workflow. Confirm that the trusted build gets the canonical HTTPS repository URL as `VITE_REPOSITORY` for browser links. Client variables are public. Verify that the release job uses `github-pages` and the reviewed `main` revision before approval. Follow [GitHub’s publishing source guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
- Verify the successful deployment URL in a clean browser. Open the project subpath, a direct module route, the Playground, `registry/index.json` and `registry/THIRD_PARTY_NOTICES.txt`. Confirm assets load without root-relative redirects, console errors or unexpected third-party requests. Record the commit and verified URL only after success.

Feature availability depends on account plan and repository visibility. GitHub Free supports public repositories for this workflow. Private repositories may lack required protections. If unavailable, retain the local workflow and postpone public deployment or outside review until safeguards are in place. Changing visibility requires explicit owner approval.

## Static hosting boundaries

GitHub [recommends a source repository up to 1 GB](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) and caps the published site at 1 GB. Monthly transfer has a soft 100 GB limit and deployments time out after 10 minutes. The usual soft limit of ten builds per hour excludes custom Actions builds. Monitor artifacts and transfer, especially WebAssembly, textures and captures. A project subpath is sufficient. Use a dedicated project organization to avoid sharing an origin with unrelated sites. Never place private content, credentials or deployment secrets in site assets.
