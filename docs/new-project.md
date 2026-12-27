# New project checklist

Everything a new project needs that lives outside git, in order. `/pipeline:init` walks these one step at a time and verifies each; this page is the list to check against. The kit is Coolify-first: every app runs on the owner's own Coolify server. Server address, logins and secrets go in Coolify, GitHub secrets or the password manager, never in a repo or in chat. Every secret is saved in Bitwarden first, in the same layout for every project: folder `Projects/<project>`, items `<project>: prod`, `<project>: dev`, `<project>: github` and `<project>: claude-cloud`, one hidden field per secret named as it's typed. The full layout is in [init's § Secrets in Bitwarden](../plugins/pipeline/skills/init/SKILL.md#secrets-in-bitwarden).

## 1. Repo and pipeline

- [ ] **Bitwarden:** folder `Projects/<project>` with the items this project needs (above). Shared infrastructure stays in `Infra`.
- [ ] Private repo on GitHub, integration branch `dev` set as the default, release branch `main`.
- [ ] `/pipeline:init` template PR merged (`AGENTS.md`, `.pipeline.yml`, workflows, `.pipeline/cloud-setup.sh`, labels, kill-switch issue).
- [ ] Actions: Workflow permissions **Read and write**, and **Allow GitHub Actions to create and approve pull requests** (Settings -> Actions -> General).
- [ ] First tag: Actions -> Release -> Run workflow once.

## 2. Coolify app (one per project)

Optional modules to copy first: `modules/coolify/` (a `Dockerfile` for Next.js standalone, `scripts/migrate.mjs` that runs migrations at container start, a local Postgres `docker-compose.yml`).

- [ ] **Database:** one Postgres 16 resource per project, holding two databases: `<app>` (prod, used by the superuser) and `<app>_dev`, owned by its own login role `<app>_dev` that can't connect to prod. Every non-prod environment uses that role, so a preview can't read or change prod data.
- [ ] **Dashboard:** the Coolify dashboard URL in `deploy.dashboard_url` (init asks once; leave it out of a public repo).
- [ ] **App resource:** this GitHub repo through the Coolify GitHub App, build pack **Dockerfile**, port 3000, health check path = `deploy.health_path`.
- [ ] **Environments:** `main` -> `<app>.<domain>` on the prod database; `dev` -> `dev.<app>.<domain>` on the dev database. Fill `deploy.prod_url` and `deploy.dev_url` in `.pipeline.yml`.
- [ ] **PR previews:** on, for PRs opened by repo members, URL template `pr-{{pr_id}}.<app>.<domain>`. The app's **Preview deployments** variables point at the dev database and dev secrets; a URL-like variable can be `$COOLIFY_URL` so each preview gets its own address. Fill `deploy.preview_url` as `https://pr-{n}.<app>.<domain>`.
- [ ] **Environment variables:** every name in `.env.example`, per environment (prod differs from dev and previews). Secrets saved in `<project>: prod` / `<project>: dev` first, then typed into Coolify by hand.
- [ ] **DNS** (Cloudflare, DNS only, not proxied): `*.<app>` A record to the server, if the domain's wildcard doesn't already cover it.
- [ ] **Version endpoint:** `deploy.version_path` serves the current version without a login (simplest: make `release.version_file` a public file such as `public/version.json`). Auto-release waits on it, since Coolify posts no GitHub deployment statuses.
- [ ] **Backups:** nightly dump of both databases to the shared S3-compatible bucket (Cloudflare R2), 7 days local, 30 days remote. Then a **restore drill**: restore last night's prod backup into a throwaway Postgres resource, check row counts, delete the throwaway (leave "delete backups" unchecked).
- [ ] **Scheduled jobs** (cron-like work): a Coolify scheduled task on the app container, never a GitHub cron.
- [ ] Verify: a push to `dev` deploys to the dev URL, and a PR gets a preview at its `pr-<n>` URL.
- [ ] Recommended **in-app feedback** (`modules/feedback/`): the form, its migration, labels and three secrets, per [its README](../plugins/pipeline/modules/feedback/README.md).

## 3. GitHub secrets and variables

At https://github.com/OWNER/REPO/settings/secrets/actions, only what the workflows use, each saved in `<project>: github` first:

- [ ] `ANTHROPIC_API_KEY` (optional): plain-English release notes in auto-release.
- [ ] `RELEASE_WEBHOOK_URL` (optional): release announcement and failure pings (Discord by default).
- [ ] `PIPELINE_BOT_TOKEN` (optional): a token so kit-upgrade PRs start CI.
- [ ] Variable `RELEASE_ENABLED=true` only when the owner wants hands-off releases (auto-release module).

## 4. Claude

- [ ] GitHub connected (https://claude.ai/connect-github) and the Claude GitHub App granted on the repo (https://github.com/apps/claude/installations/select_target).
- [ ] **Cloud environment** for the project (https://claude.ai/code): setup script is the one line `bash /home/user/<repo>/.pipeline/cloud-setup.sh`; network allows GitHub plus the app domain (`*.<domain>`) and anything else listed in `external.cloud_network`; variables are dev-only secrets from `external.cloud_secrets` (never a prod credential), saved in `<project>: claude-cloud`, plus `PREVIEW_WEBHOOK_URL` if the notify module is in.
- [ ] **Claude Project** for the repo, using that environment, with the repo attached. Paste everything below the `---` of `docs/project-instructions.md` into its instructions.
- [ ] Optional **autopilot**: a scheduled task (weekday cron, Pacific time) whose prompt reads `docs/autopilot-prompt.md` from `dev`. Record the cron in `external.schedule`.
- [ ] Optional **preview pings**: copy `modules/notify/bin/notify-preview` and add the `PREVIEW_WEBHOOK_URL` secret to the cloud environment.

## 5. Check

- [ ] `/pipeline:init --check` is all OK.
- [ ] Every secret set above has its field in `Projects/<project>` in Bitwarden.
- [ ] A trivial docs PR gets `ci` green and `risk:low`, and soak-merge logs it as soaking. Close it.
