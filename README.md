# pipeline-kit

A small issue -> PR -> soak -> merge -> release pipeline for repos worked in Claude Projects (cloud sessions), Coolify-first: apps run on the owner's own Coolify server. A risk tier decides what a person must look at. Everything that isn't app-specific lives here, so a new project is `init` plus [the checklist](docs/new-project.md). It adds only what Anthropic's built-ins don't cover; see [the comparison](docs/anthropic-comparison.md).

## What's in it

- **`plugins/pipeline/skills/`**: `init` sets a repo up, checks it (`--check`), upgrades it (`--upgrade`). Day-to-day: `test` (QA a PR on its preview, then merge on the owner's word), `preview` (drive a preview with Playwright), `improve` (one small contradiction / tech-debt / ui-polish PR), `release` (dispatch auto-release after the go-ahead), `manual` (walk a `human` setup checklist), `remember` (a rule into `AGENTS.md`).
- **`plugins/pipeline/template/`**, copied into a repo by `init`:
  - `AGENTS.md`: the rules (one page). Everything else defers to it. It and `docs/project-instructions.md` are split into a kit-managed **core block** (between `pipeline-kit:core` markers) and a **project section** the repo owns. `init --upgrade` rewrites only the core block, `--check` reports drift in it.
  - Workflows: `ci` (your verify commands), `risk` (labels PRs `risk:low`/`risk:high`), `soak-merge` (merges green `risk:low` PRs after the soak), `release` (tag and GitHub release, since cloud tokens can't).
  - `.pipeline.yml` (the one config, including `deploy`: prod, dev and per-PR preview URLs), `labels.yml`, PR and issue templates, `bin/autonomy-paused` (kill switch), `docs/project-instructions.md`, `.pipeline/cloud-setup.sh` (the cloud environment's setup script, which installs this plugin).
- **`plugins/pipeline/modules/auto-release/`**, optional, copied only when asked: scheduled gates, then (only with repo variable `RELEASE_ENABLED=true`) migrations, a version-bump PR, release-branch promotion, smoke test with rollback, tag and release, plus an optional webhook announcement. Configured by `auto_release` in `.pipeline.yml`.
- **`plugins/pipeline/modules/autopilot/`**, optional: a scheduled-run prompt (core block + your job list). `kit-upgrade.yml` (template) opens the upgrade PR when the kit tags a release; `kit_pin` in `.pipeline.yml` holds a repo on one release line.
- **`plugins/pipeline/modules/coolify/`**, optional: a Next.js standalone `Dockerfile`, `scripts/migrate.mjs` (plain Postgres, runs at container start) and a local Postgres `docker-compose.yml`.
- **`plugins/pipeline/modules/notify/`**, optional: `bin/notify-preview`, a chat ping when a PR's preview is ready (`PREVIEW_WEBHOOK_URL`).
- **`plugins/pipeline/modules/feedback/`**, optional, recommended for any app with testers: an in-app "Send feedback" form files a GitHub issue with screenshots and the right labels. The kit owns the plumbing (`lib/feedback.mjs`, a Postgres migration); the app builds the form in its own style. Setup in [its README](plugins/pipeline/modules/feedback/README.md).
- **[`docs/new-project.md`](docs/new-project.md)**: every step that lives outside git (Coolify app, database, previews, backups, secrets, Claude Project, cloud environment, autopilot).
- Planning, building, reviewing and fixing CI are plain prompts following `AGENTS.md`, using the built-in `/code-review` and cloud auto-fix.

## Start

To adopt the kit, tell a Claude Project thread for the target repo one line: **"Adopt mnbpdx/pipeline-kit: read its README and follow Start."** That thread (or you, in a terminal):

1. Gets the `init` skill. In a session that doesn't have the plugin yet (a new project's cloud thread), clone this repo (if the clone is refused, attach it with `add_repo`) and follow `plugins/pipeline/skills/init/SKILL.md`, reading `${CLAUDE_PLUGIN_ROOT}` as `<clone>/plugins/pipeline`. With the plugin installed (`init` step 6), run `/pipeline:init`.
2. Works through `init` with the owner, one step per message. It covers new and existing repos, and `docs/new-project.md` is its checklist for everything outside git.

Afterwards `--check` verifies and `--upgrade` follows a new tag (core blocks via `plugins/pipeline/scripts/core-block.cjs`, which also runs standalone: `check` reports drift, `apply` rewrites).

## Guardrails

Risk only escalates and is read from the base branch, so a PR can't loosen its own rules. Draft = hold, close = cancel. One label (`autonomy-paused`) on any open issue or PR stops every autonomous action; what an owner asks for directly, including a manual workflow dispatch, still runs. Workflows and config change only with the owner's OK.

## Releases and versioning

Tags and releases come from `release.yml` (Settings -> Actions -> General -> Workflow permissions = Read and write; first tag needs one manual run). Consumers pin a tag; workflows are copied, so `PIPELINE_VERSION` records the copy. To bump: `plugin.json`, `template/PIPELINE_VERSION`, the core block labels in the template `AGENTS.md` and `docs/project-instructions.md`, `min_pipeline_version` in the template `.pipeline.yml`, `RELEASE_NOTES.md`.

## Left out on purpose

Worktrees, personal QA branches, `/loop` tabs, terminal dashboards, lanes, `blocked` auto-unblocking, and anything app-specific. Hosts other than Coolify work (`deploy.target: other`, GitHub deployment statuses for the smoke test) but get no setup steps. Auto-release is a module you opt into, off until `RELEASE_ENABLED=true`.

## Develop

`node --test plugins/pipeline/template/.github/scripts/*.test.cjs plugins/pipeline/scripts/*.test.cjs plugins/pipeline/modules/feedback/lib/*.test.mjs` and `node scripts/check-kit.mjs`. The module's tests need the template's `pipeline-config.cjs` beside them (see `ci.yml`).
