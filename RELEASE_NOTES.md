### Added
- **Every setup secret has a fixed place in Bitwarden.** `init` now names where each key, token or password goes before the owner pastes it anywhere: folder `Projects/<project>`, one Login item per place it's typed (`<project>: prod`, `<project>: dev`, `<project>: github`, `<project>: claude-cloud`), one hidden field per secret named as it's typed. Accounts made for the project get their own `<project>: <service>` item, and infrastructure shared across projects lives in `Infra`. Random secrets come from Bitwarden's generator, and Claude never sees a value. The smoke test ends with the list of items and fields to tick off. Layout: `init` § Secrets in Bitwarden; `docs/new-project.md` checks it.

### Upgrading
- Nothing to copy: only `init` and `docs/new-project.md` changed, and the core blocks moved to the 0.8.3 label with no other change. Projects already set up can file their existing secrets into the new layout whenever convenient.
