---
name: release
description: Cut a release - version bump PR, default branch to release branch PR, GitHub release via workflow. Owner approves.
---

Read `.pipeline.yml` (`default_branch`, `release_branch`, `release.*`, `modules.*`). If `release_branch` is empty, say the project has no release flow and stop. Cloud tokens can't create tags or releases: `release.yml` does it when the merge lands.

1. Last release: latest GitHub release tag (none: `v0.0.0`).
2. Commits on `<default_branch>` not on `<release_branch>`. None: stop, nothing to release.
3. Pick the next semver (patch by default, minor for new features, major for breaking).
4. Write 2-5 plain-English bullets grouped **New** / **Improved** / **Fixed** (drop empty groups).
5. **Show the owner the version and notes and wait for approval or edits.**
6. Branch off `origin/<default_branch>`, set the version in `release.version_file`, write the notes as markdown (`### New` ...) to `release.notes_file`, commit, push, open a PR into `<default_branch>` titled `Release vX.Y.Z`, assigned to the owner. Merge it once CI is green.
7. Open (or find) the PR `<default_branch>` -> `<release_branch>` titled `Release vX.Y.Z` with the notes as the body. CI must be green (no checks is a failure; subscribe to PR activity if pending).
   - `modules.db_migrations`: if the diff has new migrations, show the owner what prod is missing and apply them **before** merging, on their go-ahead. Expand-only, so the running release keeps working. Stop on failure.
8. Merge with a merge commit. `release.yml` publishes the tag and release; confirm it appeared (give it a minute), else run Actions -> Release -> Run workflow.
9. `modules.discord_release`: POST the notes to `$DISCORD_RELEASE_WEBHOOK_URL` (embed with title, release URL, notes). Running `/release` is the approval. Never print the URL. If unset, say so and continue.
10. Print the release URL.
