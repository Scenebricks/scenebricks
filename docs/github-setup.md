# GitHub administrator checklist

This checkout does not configure a GitHub account, ruleset, repository, website, domain or npm package. These steps belong to the project owner. The working name reserves nothing.

### Working-name checks on 2026-12-26

Both [open-mechanics](https://github.com/open-mechanics) and [openmechanics](https://github.com/openmechanics) are occupied. The [openmechanics.com RDAP record](https://rdap.verisign.com/com/v1/domain/openmechanics.com) also exists. There is no assumed affiliation. The [npm package lookup](https://registry.npmjs.org/open-mechanics) and [openmechanics.dev RDAP lookup](https://pubapi.registry.google/rdap/domain/openmechanics.dev) returned 404. These results do not establish availability, ownership or permission. Nothing was registered or published.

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

After explicit authorization, use the approved organization and repository. Keep Actions and Pages disabled during the initial import. Leave the repository variable `PAGES_REPOSITORY` unset throughout setup. Do not include secrets or unreviewed history. Make `main` the default branch. In **Settings → General** leave automatic merging disabled. Keep organization base permissions minimal. The owner retains administration. Do not invite outside contributors as writers automatically.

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
- Only after site publication is approved, choose **Settings → Pages → Build and deployment → Source → GitHub Actions**. Confirm that the trusted build gets the canonical HTTPS repository URL as `VITE_REPOSITORY` for browser links. Client variables are public. Follow [GitHub’s publishing source guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

Feature availability depends on account plan and repository visibility. GitHub Free supports public repositories for this workflow. Private repositories may lack required protections. If unavailable, retain the local workflow and postpone public deployment or outside review until safeguards are in place. Changing visibility requires explicit owner approval.

## First release and subsequent updates

1. In a **clean checkout of the reviewed commit**, run `node scripts/lock.ts`, `npm ci --ignore-scripts`, `npm audit --audit-level=moderate`, `npx --no-install playwright install chromium`, `npm run verify` and `npm run pages:check`. The last command reads the local build without uploading it. It checks the tested module list, Git revision, file inventory, relative asset paths, notices and site size. Repeat after a new commit. A stale generated directory warrants a fresh checkout.
2. With the protected environment already in place, open **Settings → Secrets and variables → Actions → Variables → New repository variable**. Set `PAGES_REPOSITORY` to the exact approved `OWNER/REPO` pair, without a URL or trailing slash. Use a [repository variable](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-variables), so both jobs can check it before starting. Changing it does not start a run. An unset or different value skips Pages. Forks need their own setup.
3. In **Actions → Build and publish reviewed main → Run workflow**, select the approved `main` commit via the branch picker. Future changes on `main` start this build automatically. The read-only job verifies the release and runs `pages:check -- --release` through npm. It also checks that each CODEOWNERS rule points at an organization team. Confirm the team exists and has write access in GitHub. The local check cannot verify those settings.
4. Check the SHA, validation logs and artifact before approving the `github-pages` deployment. The deployment job has no repository checkout. It checks the deployed home page, demo entry, catalog and history against the build digest, with retries for cache propagation. A mismatch occurs **after** deployment, so investigate the live site immediately.
5. Visit the resulting URL in a clean browser. Check `#/contribute`, `#/module/motorcycle`, `#/playground`, `registry/index.json`, `registry/history.json` and `registry/THIRD_PARTY_NOTICES.txt`. Try a live control, check the GitHub targets and look for console errors and missing assets. Record the commit, run link and verified URL before announcing. Use the [starter issue drafts](starter-issues.md) to invite contributors.

To pause new deployments, unset `PAGES_REPOSITORY` and separately cancel queued or running releases. This leaves the previous site online. Use a reviewed revert PR for a regression. To remove a public site, an administrator must also unpublish it in the Pages settings.

## Static hosting boundaries

GitHub [recommends a source repository up to 1 GB](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) and caps the published site at 1 GB. Monthly transfer has a soft 100 GB limit and deployments time out after 10 minutes. The usual soft limit of ten builds per hour excludes custom Actions builds. Monitor artifacts and transfer, especially WebAssembly, textures and captures. A project subpath is sufficient. Use a dedicated project organization to avoid sharing an origin with unrelated sites. Never place private content, credentials or deployment secrets in site assets.
