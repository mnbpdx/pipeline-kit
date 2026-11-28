# pipeline-kit

A small issue -> PR -> soak -> merge -> release pipeline for repos worked in Claude Projects (cloud sessions). A risk tier decides what a person must look at. It adds only what Anthropic's built-ins don't cover; see [the comparison](docs/anthropic-comparison.md).

## What's in it

- **`plugins/pipeline/skills/init`**: the only skill. Sets a repo up, checks it (`--check`), upgrades it (`--upgrade`).
- **`plugins/pipeline/template/`**, copied into a repo by `init`:
  - `AGENTS.md`: the rules (one page). Everything else defers to it.
  - Workflows: `ci` (your verify commands), `risk` (labels PRs `risk:low`/`risk:high`), `soak-merge` (merges green `risk:low` PRs after the soak), `release` (tag and GitHub release, since cloud tokens can't).
  - `.pipeline.yml` (the one config), `labels.yml`, PR and issue templates, `bin/autonomy-paused` (kill switch), `docs/project-instructions.md`.
- Planning, building, reviewing and fixing CI are plain prompts following `AGENTS.md`, using the built-in `/code-review` and cloud auto-fix. No skills.

## Start

1. `/plugin marketplace add mnbpdx/pipeline-kit` then `/plugin install pipeline@pipeline-kit` (pinning a tag with `#vX.Y.Z` is untested; verify on first use).
2. In the target repo run `/pipeline:init`. `--check` verifies; `--upgrade` follows a new tag.

## Guardrails

Risk only escalates and is read from the base branch, so a PR can't loosen its own rules. Draft = hold, close = cancel. One label (`autonomy-paused`) on any open issue or PR stops every autonomous action. Workflows and config change only with the owner's OK.

## Releases and versioning

Tags and releases come from `release.yml` (Settings -> Actions -> General -> Workflow permissions = Read and write; first tag needs one manual run). Consumers pin a tag; workflows are copied, so `PIPELINE_VERSION` records the copy. To bump: `plugin.json`, `template/PIPELINE_VERSION`, `min_pipeline_version` in the template `.pipeline.yml`, `RELEASE_NOTES.md`.

## Left out on purpose

Worktrees, personal QA branches, `/loop` tabs, terminal dashboards, lanes, auto-release, `blocked` auto-unblocking, an autopilot prompt, Discord and migration modules, and anything app-specific.

## Develop

`node --test plugins/pipeline/template/.github/scripts/*.test.cjs` and `node scripts/check-kit.mjs`.
