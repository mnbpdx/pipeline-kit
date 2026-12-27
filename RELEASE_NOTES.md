### Added
- **The Coolify dashboard URL is asked once.** `init` asks for it in step 0 and writes it to the new `deploy.dashboard_url` in `.pipeline.yml`; Coolify steps in `init`, `manual` and `release` read it from there instead of asking again. Leave it out of a public repo, since it points at the server's login page.

### Fixed
- **A manual dry run no longer makes a failed release retry.** It rewrote the status issue and dropped the note that today's release had failed, so the second cron could try again. The note now survives any later run.

### Upgrading
- Add `dashboard_url:` under `deploy` in `.pipeline.yml` (private repos).
- With the auto-release module: copy `auto-release.cjs` and `auto-release.test.cjs`.
- Core blocks moved to the 0.8.6 label with no other change.
