### Fixed
- **The kill switch no longer blocks what the owner asks for.** `autonomy-paused` stopped a manual Auto-release dispatch, though the project instructions say "what I ask for directly still goes". Now a manual Auto-release or Kit upgrade dispatch runs while paused (the release report notes the switch is on); scheduled runs still stop. Soak merge stays paused even when run by hand, since it picks PRs on its own.

### Upgrading
- `init --upgrade` (or the kit-upgrade PR) rewrites the AGENTS.md core block. Copy `auto-release.cjs` and its test (auto-release module), and `kit-upgrade.yml`, from the template; the soak-merge and auto-release workflow changes are comments only.
