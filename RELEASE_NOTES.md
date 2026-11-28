### Improved
- Auto-release: the read-only migration dry run now also runs on every gate run (not only release day), so a broken secret or migration history shows up days early. The workflow installs project tooling before the gate step.
- Auto-release: the kill switch is re-checked right before migrations are applied and before promoting to the release branch.
- Auto-release: failures (gate refusal on release day, migration, bump, smoke test, rollback) are also posted to the release webhook, not only the status issue.
- New `auto_release.blocking_issue_titles`: an open issue with a listed title (for example a failed dev migration run) refuses the release.

### Upgrading
- Rerun `init --upgrade`; the auto-release workflow now needs the project-tooling step before `final` and the migration secret on the `final` step if you use `migrate_dry_run_command`.
