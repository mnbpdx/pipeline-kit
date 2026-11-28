# pipeline-kit

A small idea-to-production pipeline for repos worked in Claude Projects (cloud sessions): issue -> plan -> PR -> soak -> merge -> release, with a risk tier deciding what a human must look at.

Overview of the whole flow, roles and guardrails: [docs/overview.md](docs/overview.md).

- **`plugins/pipeline`**: the skills. `init`, `backlog`, `implement`, `ship`, `test`, `release`, and the optional `improve`.
- **`plugins/pipeline/template/`**: what `init` copies into a repo: CI, risk labeling, unblock-issues and release workflows, the kill-switch script, PR template and issue forms, labels, an `AGENTS.md` skeleton, and autopilot and project-instructions prompts.
- **`.pipeline.yml`** (in the template): the one config. Branches, soak hours, verify commands, preview kind, UI globs, risk globs, release files, optional modules.

## Defaults

Web app with a preview URL (Vercel). Non-web repos set `preview: none`: `/test` then runs the verify commands and `smoke_command` instead of a click-through, and screenshot rules never fire. DB migrations and Discord pings are off until turned on in `modules`.

## Start

1. Install the plugin, pinned to a tag: `/plugin marketplace add mnbpdx/pipeline-kit#v0.1.2` then `/plugin install pipeline@pipeline-kit`. (The `#tag` ref syntax is untested; verify it on first use.)
2. In the target repo run `/pipeline:init`. It asks a few questions, opens one PR with the template, then walks you through the rest one step at a time with links.
3. `/pipeline:init --check` any time to verify the setup; `--upgrade` after a new tag.

## Releases

Tags and GitHub releases come from `release.yml` (cloud sessions can't create them). Needs Settings -> Actions -> General -> Workflow permissions = **Read and write**. The first tag needs one manual click (Actions -> Release -> Run workflow); after that it runs on every push to the release branch and skips versions already tagged. This kit uses the same workflow for itself: it reads `plugins/pipeline/.claude-plugin/plugin.json` and `RELEASE_NOTES.md`. The workflow file is high-trust: changing it needs the owner's explicit OK.

## How it works

- **Risk tiers.** `risk.yml` labels each PR `risk:low` or `risk:high` from `.pipeline.yml`. It reads the config from the base branch, so a PR can't loosen its own rules. Only escalates.
- **Merging.** `/ship` merges green `risk:low` PRs after the soak; `risk:high` gets a decision card and a human merge (after `/test`).
- **Kill switch.** Label any open issue or PR `autonomy-paused` and every autonomous action stops.
- **Labels.** `planned`, `in-progress`, `human`, `blocked`, `epic`, `icebox`, `mobile`, `review-before-merge`.

## Deliberately left out

Worktrees, personal QA branches, terminal dashboards, lanes, auto-release, local `/test`, and anything app-specific (evals, prompt rules, storage buckets, in-app feedback). If a terminal path is ever wanted it should be an appendix, not a mode in every skill.

## Versioning

Semver tags on this repo; consumers pin one. Skills read `min_pipeline_version` from `.pipeline.yml` and warn on a mismatch. Workflows and scripts are copied, not linked: `PIPELINE_VERSION` records the copy and `/pipeline:init --upgrade` lists the diffs. Improve the kit first, then consumers pick it up. When bumping a skill, bump `plugins/pipeline/.claude-plugin/plugin.json`, `template/PIPELINE_VERSION` and tag.

## Develop

`node --test plugins/pipeline/template/.github/scripts/*.test.cjs` and `node scripts/check-kit.mjs`.
