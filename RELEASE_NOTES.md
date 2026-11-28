### Improved
- Agent and session config is always `risk:high`: `CLAUDE.md`, `docs/project-instructions.md`, `docs/autopilot-prompt.md`, `.mcp.json`, `.pipeline/**`, `bin/autonomy-paused` (a PR can no longer rewrite its own rules and soak-merge).
- Auto-release: a manual run is a **dry run unless the "release" box is ticked**, and the report's first line says which it was (`RELEASING FOR REAL` or `DRY RUN`).
- Auto-release: a failed smoke test no longer reverts the release merge on git (that silently dropped the release from every later one). Set `auto_release.rollback_command` to roll the deployment back; with none set it alerts and says so.
- Soak-merge: a failed commit status (for example a preview deploy) holds the merge.
- `release.yml` also runs daily, so a tag missed because a merge fired no push event heals within a day.
- Core AGENTS § Releases is split into "auto-release installed" and "no module".

### Upgrading
- Rerun `init --upgrade`. If you use auto-release, add the `release` input and `MANUAL_RELEASE` env (they come with the workflow) and, if you want automatic rollback, `auto_release.rollback_command`. `soak-merge.yml` now needs `statuses: read`.
