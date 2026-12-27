### Fixed
- **Auto-release ships even when GitHub starts it hours late.** It used to skip any scheduled run that didn't start in the exact hour set by `auto_release.hour`, so late runs never released. Now a release day lasts 24 hours from that hour, the first run in it releases, and later ones that day skip.
- **A release that stopped halfway isn't retried on its own.** After a failed release, that day's later scheduled runs skip. And if the version bump reached the default branch but not the release branch, scheduled runs refuse and say how to finish, instead of bumping the version again. A manual run with "release" ticked still works.

### Upgrading
- With the auto-release module: copy `auto-release.cjs`, `auto-release.test.cjs` and the schedule comment in `auto-release.yml`. No settings change. Late runs on other days now do their full dry run instead of skipping, which uses more Actions minutes.
- Core blocks moved to the 0.8.5 label with no other change.
