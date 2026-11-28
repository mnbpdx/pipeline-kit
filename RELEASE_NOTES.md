### Changed
- Lean rebuild: `init` is the only skill. Planning, building and review follow `AGENTS.md` and use Anthropic's built-ins (`/code-review`, cloud auto-fix, `/schedule`).
- `soak-merge.yml` replaces the `ship` skill: an hourly GitHub Action merges green `risk:low` PRs after the soak and releases dead `in-progress` claims. No model call, respects the kill switch.
- `AGENTS.md`, `.pipeline.yml` and the PR template trimmed to rules and settings that code reads.

### Removed
- Skills `backlog`, `implement`, `test`, `improve`, `ship`, `release` (release steps are now a short `AGENTS.md` section).
- Autopilot prompt, `unblock-issues` workflow and the `blocked` label, Discord and migration modules, preview/UI config.
- `docs/overview.md` (folded into the README) and a project-specific adoption note.
