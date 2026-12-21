---
name: init
description: Set up the pipeline in a repo, one step at a time with links. Also --check (verify setup) and --upgrade (diff against a newer kit).
---

Walk the owner through setup. **One step per message**, each with a **direct link to every page it mentions** and how to tell it worked. Do what the tools can, dashboards included: with a browser tool (built-in browser or Claude in Chrome) where the owner is signed in, make the change yourself and read it back (`AGENTS.md`, Drive dashboards yourself). Hand off only passwords, codes, payments, approvals and secrets. Verify each step before the next. Never print secrets.

`$ARGUMENTS`: empty = full setup, `--check` = checks only, `--upgrade` = see the end. The template is at `${CLAUDE_PLUGIN_ROOT}/template/` (else the `template/` folder beside `skills/`). Files are copied, not linked. Prefer Anthropic's built-ins to explaining things yourself: https://code.claude.com/docs/en/commands

**Secrets:** every key, token or password the setup creates goes in the owner's Bitwarden, in the same place in every project (§ Secrets in Bitwarden below). In the message where a secret appears, name its exact spot before the owner pastes it anywhere else.

**Existing repo or app:** run each step's verify first and skip what's already done. Keep the repo's own rules in the project sections, and keep its working Dockerfile, migrations and deploy setup over `modules/coolify/` unless the module is clearly better (compare them and say which you kept). When the kit gets something wrong or lacks it, fix it in the kit (a PR to mnbpdx/pipeline-kit), not in the repo's copy.

## 0. Questions (one per message)
Repo (`owner/name`; empty private repo at https://github.com/new if needed). Integration branch (default `dev`) and release branch (default `main`, empty = no release flow). Verify commands (detect from `package.json`, `Makefile`, `pyproject.toml`..., confirm). Web app? Then its subdomain on the owner's Coolify server (`<app>.<domain>`), the Coolify dashboard URL (ask once, write it to `deploy.dashboard_url`, and never ask again; with an existing `.pipeline.yml`, read it from there), whether it needs a database, and whether people other than the developer will use it (then recommend in-app feedback, step 11). The full list of outside-git steps is the kit's `docs/new-project.md`; keep it open as the checklist.

Then, before step 1: the owner makes the Bitwarden folder and the items this project will use (§ Secrets in Bitwarden), and says when they exist. Shared infrastructure that already has an `Infra:` item is not saved again.

## 1. Branches
Create the integration branch from the release branch via REST (empty repo: initial commit first). Owner sets it as the GitHub default: https://github.com/OWNER/REPO/settings/branches. Verify: `gh api repos/OWNER/REPO --jq .default_branch`.

## 2. Template PR
One PR into the integration branch with everything under `template/`: replace `__DEFAULT_BRANCH__` / `__RELEASE_BRANCH__` everywhere (no release branch: drop `release.yml`, and use only the integration branch in `ci.yml`); fill `.pipeline.yml` (`project`, branches, `verify`, `risk.high` / `risk.server` from the real layout, `release.version_file`, and `deploy` with the app's URLs, or delete `deploy` for a repo with no app); edit the setup block in `ci.yml` if the stack isn't Node; `AGENTS.md` and `docs/project-instructions.md` each hold a kit-managed core block between `<!-- pipeline-kit:core begin X -->` and `<!-- pipeline-kit:core end -->` markers, then the project's own section: keep the markers, put project rules only below the end marker, and for an existing `AGENTS.md` keep its rules in the project section rather than overwriting. Expect `risk` to label it `risk:high` with a warning (no classifier on the base yet). The owner merges it; later steps need the files on the integration branch.

## 3. Actions permissions
Cloud tokens can't tag or release, and `soak-merge.yml` merges PRs. Owner sets Workflow permissions to **Read and write**: https://github.com/OWNER/REPO/settings/actions. Verify: `gh api repos/OWNER/REPO/actions/permissions/workflow --jq .default_workflow_permissions` is `write`. First tag: one click on Actions -> Release -> Run workflow (https://github.com/OWNER/REPO/actions/workflows/release.yml). Scheduled workflows run only from the default branch and GitHub pauses them after 60 days without repo activity.

## 4. Required checks
Check whether GitHub can enforce green CI: `gh api repos/OWNER/REPO/branches/<integration>/protection`. A 403 saying to upgrade means required checks aren't available (private repo, free plan): say so, and rely on the `AGENTS.md` rule. Otherwise walk the owner through a rule for the integration branch (and release branch) at https://github.com/OWNER/REPO/settings/branches: require a PR, require status checks `ci` and `risk`, block force pushes. Verify with the same API call.

## 5. Labels and kill switch
Create each label in `.github/labels.yml` (REST `POST repos/{o}/{r}/labels`, 422 = exists). Create the issue "Autonomy kill switch (keep open)" and put its number in `kill_switch_issue` (small PR). Never `Closes` it.

## 6. Claude access
Connect GitHub https://claude.ai/connect-github and install the app on the repo https://github.com/apps/claude/installations/select_target (or `/install-github-app`). Install this plugin where sessions run: `/plugin marketplace add mnbpdx/pipeline-kit` then `/plugin install pipeline@pipeline-kit`; for cloud, the environment's setup script is the one line `bash /home/user/<repo>/.pipeline/cloud-setup.sh`, which installs this plugin (plugins only in user settings don't load in cloud; https://code.claude.com/docs/en/claude-code-on-the-web). Its network must allow the app domain; list hosts and secret names under `external` in `.pipeline.yml`. Cloud environment variables are saved in the `<project>: claude-cloud` item. Pin a tag for the marketplace add if you want deliberate updates; verify the syntax on first use.

## 7. Coolify (web apps)
Follow `docs/new-project.md` § 2 one step per message, starting each from `deploy.dashboard_url`: database (prod + dev, dev on its own role), app resource from this repo (Dockerfile build pack), `main` -> prod and `dev` -> dev environments, PR previews with URL template `pr-{{pr_id}}.<app>.<domain>`, env vars, a public `deploy.version_path`, backups and a restore drill. Offer `${CLAUDE_PLUGIN_ROOT}/modules/coolify/` (Dockerfile, `scripts/migrate.mjs` run at container start, local `docker-compose.yml`) and set `verify.docker: true`. Drive Coolify in the browser yourself when you can (the owner types secrets and any password prompt); otherwise give field values. Verify from outside: `deploy.health_path` on the dev URL answers 200, and a PR's `pr-<n>` URL does once its preview builds. Never ask for the server's credentials in chat. For each secret env var, give its Bitwarden spot (`<project>: prod` or `<project>: dev`) before the owner types it into Coolify. Optional preview pings: copy `${CLAUDE_PLUGIN_ROOT}/modules/notify/bin/notify-preview` and add the cloud secret `PREVIEW_WEBHOOK_URL`.

## 8. Project instructions
Paste everything below the `---` in `docs/project-instructions.md` into the Claude Project settings yourself when you can reach them; otherwise ask the owner once (link its settings page). After that the coordinator re-pastes every merged change itself. Scheduled runs are step 10.

## 9. Optional: auto-release
Only if the owner wants hands-off releases (not the default). Copy `${CLAUDE_PLUGIN_ROOT}/modules/auto-release/.github/` into the repo (same placeholder fill as step 2; its two crons mean 10:00 in `auto_release.timezone`, so adjust them), fill the `auto_release` block in `.pipeline.yml` (every key is optional; `release.version_file` is what it bumps), add any migration CLI install under the workflow's "Project tooling" and secrets under "Project secrets", and optional secrets `ANTHROPIC_API_KEY` (release notes) and `RELEASE_WEBHOOK_URL` (announcement): https://github.com/OWNER/REPO/settings/secrets/actions, each saved in the `<project>: github` item. Owner enables "Allow GitHub Actions to create and approve pull requests" at https://github.com/OWNER/REPO/settings/actions. It stays a dry run until the owner sets repo variable `RELEASE_ENABLED=true` at https://github.com/OWNER/REPO/settings/variables/actions. Verify: Actions -> Auto-release -> Run workflow, then read the "Auto-release status" issue or the run summary.

## 10. Optional: autopilot
Only if the owner wants scheduled runs. Copy `${CLAUDE_PLUGIN_ROOT}/modules/autopilot/docs/autopilot-prompt.md` to `docs/autopilot-prompt.md` (placeholders filled), write the project section (schedule, caps, ordered jobs). Schedule it with `/schedule` so the task reads that file from the integration branch each run, and record the cron under `external.schedule` in `.pipeline.yml`.

## 11. Recommended: in-app feedback
For a web app that people other than the developer use, recommend the feedback module: testers report from the screen they're on and it lands as a labeled issue, which is how most work enters the pipeline. Ask once; skip it if the owner says no. Follow `${CLAUDE_PLUGIN_ROOT}/modules/feedback/README.md` § Add it to an app. Build the form to match the app's existing UI; the README lists what has worked, not a design to copy. The owner creates the issue token (link in the README); type the secrets into Coolify only through the owner, after saving each in `<project>: prod` and `<project>: dev` (the signing secret differs per environment). Verify with its § Check.

## 12. Smoke test
Run `--check`, open a trivial docs PR, confirm `ci` passes and `risk:low` applies, and that `soak-merge` (Actions -> Soak merge -> Run workflow) logs it as still soaking. Close it. List every Bitwarden item and field name the project should now have (names only, from `.env.example`, the GitHub secrets and `external.cloud_secrets`) for the owner to tick off in one message. Then take one small real issue end to end (plan, PR, preview, soak-merge) and, with a release branch, one release with the owner's go.

## Secrets in Bitwarden
One layout for every project, so the owner finds any value the same way. You never see, ask for or print a value: you name where it goes, the owner saves it, then pastes it into Coolify, GitHub or the cloud environment. Save first, paste second, so a closed tab loses nothing. Coolify dies with the server and GitHub secrets can't be read back, so Bitwarden is the copy that lasts.

- **Folder** `Projects/<project>`, where `<project>` is `project` in `.pipeline.yml` (Bitwarden nests a folder named with a `/`).
- **One item per place the values are typed**, type Login, named `<project>: <place>`, with the item's URI set to that page:
  - `<project>: prod`: Coolify env vars of the `main` environment.
  - `<project>: dev`: Coolify env vars of `dev` and the PR previews, which share them.
  - `<project>: github`: GitHub Actions secrets (https://github.com/OWNER/REPO/settings/secrets/actions).
  - `<project>: claude-cloud`: the cloud environment's variables (dev-only values).
- **One hidden custom field per secret**, named exactly as it's typed at that place (`DATABASE_URL`, `FEEDBACK_SIGNING_SECRET`). Only secrets: plain config is already in `.env.example` or `.pipeline.yml`. Make only the items the project needs.
- **Item notes:** one line per field: what it is, where it came from (link), the date, and its expiry if it has one. A value reused in another item lives in one place, and the other item's notes say which.
- **Accounts made for the project** (a provider's dashboard, an API console): a Login item `<project>: <service>` with username, password, TOTP and URL. Its API keys still go as fields in the item where they're typed.
- **Shared across projects** (Coolify server, Cloudflare, the backup bucket): folder `Infra`, items `Infra: <service>`. Check it before saving something twice.
- **Random secrets** come from Bitwarden's generator (Generator tab, 32+ characters), never from chat or a command whose output you'd see.

Say it in one line, in this form:

> Save in Bitwarden: **Projects/acme > acme: prod > `SESSION_SECRET`** (hidden field, from the generator). Then paste it into Coolify: <link>.

Rotating a secret: overwrite the field, update the date in the notes, then paste the new value at the place. Another password manager works the same way with its own words for folder and hidden field.

## `--check`
Report OK / FIX per item: `.pipeline.yml` parses (`node .github/scripts/pipeline-config.cjs`), `PIPELINE_VERSION` >= `min_pipeline_version`, `node --test .github/scripts/*.test.cjs` passes, all labels exist, kill-switch issue is open and `bin/autonomy-paused` prints `running`, GitHub default branch matches `default_branch`, required checks on the integration branch (or the AGENTS fallback, if unavailable), workflows `ci`, `risk`, `soak-merge`, `kit-upgrade` (and `release`, and `auto-release` if adopted) exist with no config-related failures, no `__DEFAULT_BRANCH__` placeholders remain, core blocks current (below), and with `deploy` set: `prod_url` and `dev_url` answer 200 on `health_path`, and `version_path` on prod shows `release.version_file`'s version. A `kit_pin` that holds the repo below the latest kit release is reported, not a failure.

## `--upgrade`
Core blocks first: run `node ${CLAUDE_PLUGIN_ROOT}/scripts/core-block.cjs apply .` in the repo. It rewrites only what sits between the core markers in `AGENTS.md` and `docs/project-instructions.md` (placeholders filled from `.pipeline.yml`) and never the project section. Then diff each copied template file (workflows, scripts, PR template, `bin/`, `labels.yml`) against the new tag, list the changes in plain English, flag behavior changes, and open one PR with the core blocks, those files (placeholders filled) and `PIPELINE_VERSION`. Never overwrite `.pipeline.yml` or the project sections; show what changed upstream in `.pipeline.yml` and let the owner pick. If the instructions' core block changed, bump the Version line in `docs/project-instructions.md` and say the coordinator re-pastes it once merged. The owner merges.

`--check` also lists what lives outside git, from `external` in `.pipeline.yml`, one OK / FIX each. With the cloud tools (`get_environment`) verify the environment's allowed hosts, variable names (names only) and that its setup script runs `external.cloud_setup_script`; without them, list the items as a checklist with a link (https://claude.ai/code) for the owner to confirm in one message. Check the scheduled task's cron against `external.schedule` (`list_triggers`, if available). Never print secret values. It also runs `node ${CLAUDE_PLUGIN_ROOT}/scripts/core-block.cjs check .`, which changes nothing: `current`, `relabel` or `outdated` (run `--upgrade`), `edited` (someone changed the core under the current label: move the change to the project section or the kit), `no-markers` (add them).
