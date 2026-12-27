---
name: release
description: Cut a release after the owner's go-ahead — dispatch the auto-release workflow if the repo has it, otherwise the manual flow in AGENTS.md.
---

Never hand-merge the integration branch into the release branch when `.github/workflows/auto-release.yml` exists: that skips the expand-only migration guard.

1. **What's pending:** `git fetch origin && git log origin/<release_branch>..origin/<default_branch> --oneline`. Nothing: say so and stop.
2. **Migrations:** if `auto_release.migrations_path` (or the repo's migrations folder) changed in that range, list them and say whether each is expand-only. With `deploy.migrations: on-start` (Coolify) prod applies them when the new container starts.
3. **Wait for the owner's explicit go-ahead.**
4. **Auto-release module:** dispatch Actions -> Auto-release -> Run workflow with **release** ticked (unticked is a dry run): `gh api -X POST repos/{owner}/{repo}/actions/workflows/auto-release.yml/dispatches -f ref=<default_branch> -F 'inputs[release]=true'`. If the dispatch is refused here, give the owner the one click: https://github.com/OWNER/REPO/actions/workflows/auto-release.yml. Read the run summary (its first line says real release or dry run) and report the version and release link, or the reasons in the "Auto-release status" issue.
   **No module:** follow `AGENTS.md` § Releases, "No module".
5. **After it ships:** check `deploy.prod_url` + `deploy.version_path` shows the new version and `deploy.health_path` answers 200. If not, say so plainly: on Coolify the owner rolls back in the app's Rollback tab (link it from `deploy.dashboard_url`), then we fix forward.
