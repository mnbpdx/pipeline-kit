### Added
- `after_merge` in `.pipeline.yml`: soak-merge can dispatch another workflow after it merges a PR (optionally only when the PR touched given paths). A merge made with the default token fires no push event, so a project that applies database migrations on merge needs this.
- `soak-merge.yml` has a manual `dry_run` input that logs what would merge (and which claims would be released) without doing it.
- Optional auto-release module (`plugins/pipeline/modules/auto-release`): scheduled gate checks, a dry-run status issue, and, only when repo variable `RELEASE_ENABLED=true`, an expand-only migration guard, optional migrate commands, a version-bump PR, release-branch promotion, an optional smoke test with rollback, tag and release, and a separate optional webhook announcement. Configured by `auto_release` in `.pipeline.yml`; off by default.

### Upgrading
- Take the new `soak-merge.yml` (adds `actions: write`), `soak-merge.cjs` and `pipeline-config.cjs`. Nothing changes unless you set `after_merge` or the module.
