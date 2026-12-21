### Added
- **The Coolify dashboard URL is asked once.** `init` asks for it in step 0 and writes it to the new `deploy.dashboard_url` in `.pipeline.yml`; Coolify steps in `init`, `manual` and `release` read it from there instead of asking again. Leave it out of a public repo, since it points at the server's login page.

### Upgrading
- Add `dashboard_url:` under `deploy` in `.pipeline.yml` (private repos). Nothing else to copy: the core blocks moved to the 0.8.4 label with no other change.
