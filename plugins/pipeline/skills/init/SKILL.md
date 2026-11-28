---
name: init
description: Set up the pipeline in a repo, one step at a time with links. Also --check (verify setup) and --upgrade (diff against a newer kit).
---

Walk the owner through setup. **One step per message.** Each step says what you did, or what to click or run, with a **direct clickable link to every page it mentions**, and how to tell it worked. Do everything the tools can do yourself; hand off only what needs the owner (dashboards, secrets, their machine). Check each step before the next. Never print secrets or webhook URLs; secrets go in the environment, never in files.

`$ARGUMENTS`: empty = full setup, `--check` = run only the checks at the bottom, `--upgrade` = see the end.

The template files ship inside this plugin, at `${CLAUDE_PLUGIN_ROOT}/template/` (if that variable is not set, find the `template/` folder beside the plugin's `skills/` folder). They are copied, not linked.

## Step 0: Questions (one per message)
1. Which repo? (`owner/name`; link https://github.com/new if it doesn't exist yet, empty, private.)
2. Is it a web app with a preview URL (Vercel by default), or something else? Else `preview: none`.
3. Integration branch name (default `dev`) and release branch (default `main`; empty for no release flow).
4. Does it have a database with migrations? Discord pings wanted? (both default off)

## Step 1: Branches
Do this first. If the repo is empty, make an initial commit on the release branch. If the integration branch doesn't exist, create it from the release branch via REST. The owner then sets the integration branch as the GitHub default (can wait until the template PR has merged): link `https://github.com/<owner>/<repo>/settings/branches`. Verify with `gh api repos/<owner>/<repo> --jq .default_branch`.

## Step 2: Copy the template
Open ONE PR into the integration branch (created in step 1; it need not be the GitHub default yet) with everything under `template/`:
- Replace `__DEFAULT_BRANCH__` and `__RELEASE_BRANCH__` in every file with the answers (if no release branch: drop `release.yml`, and change `branches: [dev, main]` in `ci.yml` to just the integration branch).
- Fill `.pipeline.yml`: `project`, branches, `verify` commands detected from the repo (`package.json` scripts, `Makefile`, `pyproject.toml`, `Cargo.toml`...; confirm with the owner), `preview`, `ui_globs` (empty list if non-web), `risk.server` / `risk.high` from the real directory layout, `release.version_file`, `modules`. Edit the setup block in `ci.yml` if the stack isn't Node.
- If `AGENTS.md` already exists, merge the template's sections into it instead of overwriting.
- Don't carry over anything project-specific you aren't asked to.
Expect `ci` to run on this PR and `risk` to label it `risk:high` with a warning (the base has no classifier yet); the owner merges it. Link it. Wait for the merge before the steps below (they need the files on the integration branch).

## Step 3: Let Actions create tags and releases
Cloud tokens can't create tags or releases, so `release.yml` does it. The owner sets Settings -> Actions -> General -> Workflow permissions to **Read and write**: link `https://github.com/<owner>/<repo>/settings/actions`. Verify with `gh api repos/<owner>/<repo>/actions/permissions/workflow --jq .default_workflow_permissions` (expect `write`). The first tag needs one manual click: Actions -> Release -> Run workflow (link `https://github.com/<owner>/<repo>/actions/workflows/release.yml`); later releases are automatic when a release PR lands. `release.yml` is high-trust (it holds write access): it is `risk:high`, and changing it needs the owner's explicit OK.

## Step 4: Labels and the kill switch
Create every label in `.github/labels.yml` that's missing (REST `POST repos/{o}/{r}/labels`, 422 = exists). Then create the kill-switch issue "Autonomy kill switch (keep open)" with a one-line body explaining the label; write its number into `kill_switch_issue` in `.pipeline.yml` (small PR, or fold it into step 1's PR by creating the issue first). Never put `Closes` for it in any PR.

## Step 5: Plugin install
Give the owner the two commands for Claude Code, pinned to a tag so updates are deliberate (check `PIPELINE_VERSION` for the tag):
```
/plugin marketplace add mnbpdx/pipeline-kit#v<version>
/plugin install pipeline@pipeline-kit
```
For cloud sessions, the same marketplace goes in the cloud environment's setup script or plugin list; read the environment docs first (https://code.claude.com/docs/en/claude-code-on-the-web) rather than guessing.

## Step 6: GitHub access for Claude
Links: connect GitHub https://claude.ai/connect-github and install the Claude GitHub App https://github.com/apps/claude/installations/select_target on the repo. Verify: you can read the repo with `gh api repos/<owner>/<repo>`.

## Step 7: Preview (`preview: vercel` only)
Link https://vercel.com/new: import the repo, set the production branch to the release branch. Preview deploys per branch are on by default. If previews sit behind Vercel's protection, the cloud environment needs the bypass secret as `VERCEL_AUTOMATION_BYPASS_SECRET` (Project settings -> Deployment Protection; link the project's page). Verify: open a PR, find the preview URL in its checks. `command` and `none`: nothing to do here.

## Step 8: Secrets and environment
List only what this project's config turns on: `DISCORD_PREVIEW_WEBHOOK_URL`, `DISCORD_RELEASE_WEBHOOK_URL`, DB credentials for dev (never prod in the cloud environment). Walk the owner through adding each to the cloud environment's secrets, one per message, and allow the needed hosts in the network settings (read the environment docs page for the current steps and link it).

## Step 9: Autopilot (optional)
Create a scheduled task: weekdays, 1-2 runs a day, in the owner's time zone, same cloud environment, this repo, prompt: "Read docs/autopilot-prompt.md from <default_branch> below the --- line and follow it." Link the scheduled-tasks page you find in the docs. Mention that the schedule edit in the UI is the owner's.

## Step 10: Project instructions
Paste everything below the `---` in `docs/project-instructions.md` into the Claude Project settings (give the link to the project's settings). Future changes go via PR first.

## Step 11: Smoke test
Run `--check`, then open a trivial docs PR and confirm: CI runs and passes, `risk:low` is applied, `/pipeline:ship` reports it as soaking. Close it.

## `--check`
Report OK / FIX per item, with the exact fix: `.pipeline.yml` parses (`node .github/scripts/pipeline-config.cjs`), `PIPELINE_VERSION` >= `min_pipeline_version`, the template tests pass, all labels exist, the kill-switch issue is open and `bin/autonomy-paused` prints `running`, the default branch matches `default_branch`, workflows `ci`, `risk`, `unblock-issues` (and `release`) exist and recent runs aren't failing for config reasons, no `__DEFAULT_BRANCH__` placeholders remain.

## `--upgrade`
Compare each copied template file (workflows, scripts, PR template, `bin/`, `labels.yml`) with the version at the new tag. List the diffs per file in plain English, flag any that touch behavior, and open one PR applying them with placeholders substituted. Never overwrite `.pipeline.yml`, `AGENTS.md` or `docs/*`; show the owner what changed upstream and let them pick. Update `PIPELINE_VERSION`. The owner merges.
