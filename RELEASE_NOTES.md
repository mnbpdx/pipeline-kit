### New
- **Coolify is the default host.** A `deploy` block in `.pipeline.yml` names the prod, dev and per-PR preview URLs (`pr-{n}`), the health path and a public version path. `AGENTS.md` gains a "Deploys and databases" section: prod has its own database, dev and previews share one, migrations are expand-only and run at container start.
- **Skills:** `test`, `preview`, `improve`, `release`, `manual` and `remember`, generalized from a project that ran them for months. They read `.pipeline.yml`.
- **`modules/coolify/`:** Next.js standalone `Dockerfile`, `scripts/migrate.mjs` (plain Postgres, at container start), local Postgres `docker-compose.yml`.
- **`modules/notify/`:** `bin/notify-preview` pings a chat webhook when a PR's preview is ready.
- **`.pipeline/cloud-setup.sh`** in the template: the cloud environment's setup script, installing this plugin and the repo's own.
- **[`docs/new-project.md`](docs/new-project.md):** the checklist of everything outside git, from the Coolify app and backups to the Claude Project and autopilot.
- **`kit_pin`** in `.pipeline.yml` (e.g. `"0.6"`) holds a repo on one release line; `kit-upgrade.yml` skips newer ones.

### Improved
- Auto-release smoke test works without GitHub deployment statuses: with `version_path` it waits until prod serves the new version (default 20 minutes, `deploy_timeout_minutes`), then checks the health path. `prod_url`, `smoke_path` and `version_path` default to the `deploy` block.
- CI builds the `Dockerfile` when `verify.docker: true`, since Coolify posts no build status to GitHub.
- Project-instructions core: `risk:high` PRs get `/pipeline:test` before the merge call; `human` handling, the paused state and "try one alternative" are spelled out.

### Upgrading
- Rerun `init --upgrade` and re-paste `docs/project-instructions.md`. Add a `deploy` block (or leave it out: nothing changes for a repo without one). A repo on another host that isn't ready to move: set `kit_pin: "0.6"` first.

