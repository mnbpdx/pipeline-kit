---
name: init
description: Set up the pipeline in a repo, one step at a time with links. Also --check (verify setup) and --upgrade (diff against a newer kit).
---

Walk the owner through setup. **One step per message**, each with a **direct link to every page it mentions** and how to tell it worked. Do what the tools can; hand off only what needs the owner (dashboards, secrets). Verify each step before the next. Never print secrets.

`$ARGUMENTS`: empty = full setup, `--check` = checks only, `--upgrade` = see the end. The template is at `${CLAUDE_PLUGIN_ROOT}/template/` (else the `template/` folder beside `skills/`). Files are copied, not linked. Prefer Anthropic's built-ins to explaining things yourself: https://code.claude.com/docs/en/commands

## 0. Questions (one per message)
Repo (`owner/name`; empty private repo at https://github.com/new if needed). Integration branch (default `dev`) and release branch (default `main`, empty = no release flow). Verify commands (detect from `package.json`, `Makefile`, `pyproject.toml`..., confirm). Web app with a preview URL?

## 1. Branches
Create the integration branch from the release branch via REST (empty repo: initial commit first). Owner sets it as the GitHub default: https://github.com/OWNER/REPO/settings/branches. Verify: `gh api repos/OWNER/REPO --jq .default_branch`.

## 2. Template PR
One PR into the integration branch with everything under `template/`: replace `__DEFAULT_BRANCH__` / `__RELEASE_BRANCH__` everywhere (no release branch: drop `release.yml`, and use only the integration branch in `ci.yml`); fill `.pipeline.yml` (`project`, branches, `verify`, `risk.high` / `risk.server` from the real layout, `release.version_file`); edit the setup block in `ci.yml` if the stack isn't Node; `AGENTS.md` and `docs/project-instructions.md` each hold a kit-managed core block between `<!-- pipeline-kit:core begin X -->` and `<!-- pipeline-kit:core end -->` markers, then the project's own section: keep the markers, put project rules only below the end marker, and for an existing `AGENTS.md` keep its rules in the project section rather than overwriting. Expect `risk` to label it `risk:high` with a warning (no classifier on the base yet). The owner merges it; later steps need the files on the integration branch.

## 3. Actions permissions
Cloud tokens can't tag or release, and `soak-merge.yml` merges PRs. Owner sets Workflow permissions to **Read and write**: https://github.com/OWNER/REPO/settings/actions. Verify: `gh api repos/OWNER/REPO/actions/permissions/workflow --jq .default_workflow_permissions` is `write`. First tag: one click on Actions -> Release -> Run workflow (https://github.com/OWNER/REPO/actions/workflows/release.yml). Scheduled workflows run only from the default branch and GitHub pauses them after 60 days without repo activity.

## 4. Required checks
Check whether GitHub can enforce green CI: `gh api repos/OWNER/REPO/branches/<integration>/protection`. A 403 saying to upgrade means required checks aren't available (private repo, free plan): say so, and rely on the `AGENTS.md` rule. Otherwise walk the owner through a rule for the integration branch (and release branch) at https://github.com/OWNER/REPO/settings/branches: require a PR, require status checks `ci` and `risk`, block force pushes. Verify with the same API call.

## 5. Labels and kill switch
Create each label in `.github/labels.yml` (REST `POST repos/{o}/{r}/labels`, 422 = exists). Create the issue "Autonomy kill switch (keep open)" and put its number in `kill_switch_issue` (small PR). Never `Closes` it.

## 6. Claude access
Connect GitHub https://claude.ai/connect-github and install the app on the repo https://github.com/apps/claude/installations/select_target (or `/install-github-app`). Install this plugin where sessions run: `/plugin marketplace add mnbpdx/pipeline-kit` then `/plugin install pipeline@pipeline-kit`; for cloud, see https://code.claude.com/docs/en/claude-code-on-the-web (plugins only in user settings don't load in cloud). Pin a tag for the marketplace add if you want deliberate updates; verify the syntax on first use.

## 7. Preview (web apps)
https://vercel.com/new: import the repo, production branch = release branch. If previews are behind protection, the cloud environment needs `VERCEL_AUTOMATION_BYPASS_SECRET`. Verify: open a PR and find the preview URL in its checks.

## 8. Project instructions and optional schedule
Paste everything below the `---` in `docs/project-instructions.md` into the Claude Project settings (link its settings page). Optional: `/schedule` a weekday run whose prompt starts with `bin/autonomy-paused`, then "plan the clearest open issue" or "build one planned issue" per `AGENTS.md`.

## 9. Optional: auto-release
Only if the owner wants hands-off releases (not the default). Copy `${CLAUDE_PLUGIN_ROOT}/modules/auto-release/.github/` into the repo (same placeholder fill as step 2; its two crons mean 10:00 in `auto_release.timezone`, so adjust them), fill the `auto_release` block in `.pipeline.yml` (every key is optional; `release.version_file` is what it bumps), add any migration CLI install under the workflow's "Project tooling" and secrets under "Project secrets", and optional secrets `ANTHROPIC_API_KEY` (release notes) and `RELEASE_WEBHOOK_URL` (announcement): https://github.com/OWNER/REPO/settings/secrets/actions. Owner enables "Allow GitHub Actions to create and approve pull requests" at https://github.com/OWNER/REPO/settings/actions. It stays a dry run until the owner sets repo variable `RELEASE_ENABLED=true` at https://github.com/OWNER/REPO/settings/variables/actions. Verify: Actions -> Auto-release -> Run workflow, then read the "Auto-release status" issue or the run summary.

## 10. Optional: autopilot
Only if the owner wants scheduled runs. Copy `${CLAUDE_PLUGIN_ROOT}/modules/autopilot/docs/autopilot-prompt.md` to `docs/autopilot-prompt.md` (placeholders filled), write the project section (schedule, caps, ordered jobs). Schedule it with `/schedule` so the task reads that file from the integration branch each run, and record the cron under `external.schedule` in `.pipeline.yml`.

## 11. Smoke test
Run `--check`, open a trivial docs PR, confirm `ci` passes and `risk:low` applies, and that `soak-merge` (Actions -> Soak merge -> Run workflow) logs it as still soaking. Close it.

## `--check`
Report OK / FIX per item: `.pipeline.yml` parses (`node .github/scripts/pipeline-config.cjs`), `PIPELINE_VERSION` >= `min_pipeline_version`, `node --test .github/scripts/*.test.cjs` passes, all labels exist, kill-switch issue is open and `bin/autonomy-paused` prints `running`, GitHub default branch matches `default_branch`, required checks on the integration branch (or the AGENTS fallback, if unavailable), workflows `ci`, `risk`, `soak-merge`, `kit-upgrade` (and `release`, and `auto-release` if adopted) exist with no config-related failures, no `__DEFAULT_BRANCH__` placeholders remain, core blocks current (below).

## `--upgrade`
Core blocks first: run `node ${CLAUDE_PLUGIN_ROOT}/scripts/core-block.cjs apply .` in the repo. It rewrites only what sits between the core markers in `AGENTS.md` and `docs/project-instructions.md` (placeholders filled from `.pipeline.yml`) and never the project section. Then diff each copied template file (workflows, scripts, PR template, `bin/`, `labels.yml`) against the new tag, list the changes in plain English, flag behavior changes, and open one PR with the core blocks, those files (placeholders filled) and `PIPELINE_VERSION`. Never overwrite `.pipeline.yml` or the project sections; show what changed upstream in `.pipeline.yml` and let the owner pick. If the instructions' core block changed, bump the Version line in `docs/project-instructions.md` and say the owner must re-paste it. The owner merges. A change a project wants in the core belongs in the kit, not the copy.

`--check` also lists what lives outside git, from `external` in `.pipeline.yml`, one OK / FIX each. With the cloud tools (`get_environment`) verify the environment's allowed hosts, variable names (names only) and that its setup script runs `external.cloud_setup_script`; without them, list the items as a checklist with a link (https://claude.ai/code) for the owner to confirm in one message. Check the scheduled task's cron against `external.schedule` (`list_triggers`, if available). Never print secret values. It also runs `node ${CLAUDE_PLUGIN_ROOT}/scripts/core-block.cjs check .`, which changes nothing: `current`, `relabel` or `outdated` (run `--upgrade`), `edited` (someone changed the core under the current label: move the change to the project section or the kit), `no-markers` (add them).
