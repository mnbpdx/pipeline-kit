# pipeline-kit

A small issue -> PR -> soak -> merge -> release pipeline for repos worked in Claude Projects (cloud sessions). A risk tier decides what a person must look at. It adds only what Anthropic's built-ins don't cover; see [the comparison](docs/anthropic-comparison.md).

## What's in it

- **`plugins/pipeline/skills/init`**: the only skill. Sets a repo up, checks it (`--check`), upgrades it (`--upgrade`).
- **`plugins/pipeline/template/`**, copied into a repo by `init`:
  - `AGENTS.md`: the rules (one page). Everything else defers to it. It and `docs/project-instructions.md` are split into a kit-managed **core block** (between `pipeline-kit:core` markers) and a **project section** the repo owns. `init --upgrade` rewrites only the core block, `--check` reports drift in it.
  - Workflows: `ci` (your verify commands), `risk` (labels PRs `risk:low`/`risk:high`), `soak-merge` (merges green `risk:low` PRs after the soak), `release` (tag and GitHub release, since cloud tokens can't).
  - `.pipeline.yml` (the one config), `labels.yml`, PR and issue templates, `bin/autonomy-paused` (kill switch), `docs/project-instructions.md`.
- **`plugins/pipeline/modules/auto-release/`**, optional, copied only when asked: scheduled gates, then (only with repo variable `RELEASE_ENABLED=true`) migrations, a version-bump PR, release-branch promotion, smoke test with rollback, tag and release, plus an optional webhook announcement. Configured by `auto_release` in `.pipeline.yml`.
- **`plugins/pipeline/modules/autopilot/`**, optional: a scheduled-run prompt (core block + your job list). `kit-upgrade.yml` (template) opens the upgrade PR when the kit tags a release.
- Planning, building, reviewing and fixing CI are plain prompts following `AGENTS.md`, using the built-in `/code-review` and cloud auto-fix. No skills.

## Start

1. `/plugin marketplace add mnbpdx/pipeline-kit` then `/plugin install pipeline@pipeline-kit` (pinning a tag with `#vX.Y.Z` is untested; verify on first use).
2. In the target repo run `/pipeline:init`. `--check` verifies; `--upgrade` follows a new tag (core blocks via `plugins/pipeline/scripts/core-block.cjs`, which also runs standalone: `check` reports drift, `apply` rewrites).

## Guardrails

Risk only escalates and is read from the base branch, so a PR can't loosen its own rules. Draft = hold, close = cancel. One label (`autonomy-paused`) on any open issue or PR stops every autonomous action. Workflows and config change only with the owner's OK.

## Releases and versioning

Tags and releases come from `release.yml` (Settings -> Actions -> General -> Workflow permissions = Read and write; first tag needs one manual run). Consumers pin a tag; workflows are copied, so `PIPELINE_VERSION` records the copy. To bump: `plugin.json`, `template/PIPELINE_VERSION`, the core block labels in the template `AGENTS.md` and `docs/project-instructions.md`, `min_pipeline_version` in the template `.pipeline.yml`, `RELEASE_NOTES.md`.

## Left out on purpose

Worktrees, personal QA branches, `/loop` tabs, terminal dashboards, lanes, `blocked` auto-unblocking, an autopilot prompt, and anything app-specific. Auto-release is a module you opt into, off until `RELEASE_ENABLED=true`.

## Develop

`node --test plugins/pipeline/template/.github/scripts/*.test.cjs plugins/pipeline/scripts/*.test.cjs` and `node scripts/check-kit.mjs`. The module's tests need the template's `pipeline-config.cjs` beside them (see `ci.yml`).
