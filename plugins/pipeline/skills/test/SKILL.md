---
name: test
description: QA a PR on its preview — read the diff, run what you can check yourself, walk the owner through the rest one step at a time, then merge into the integration branch once validated.
---

Run in the session's own checkout. Settings come from `.pipeline.yml` (`node .github/scripts/pipeline-config.cjs <key>`); rules from `AGENTS.md`.

## Preview

The PR's preview is `deploy.preview_url` with `{n}` replaced by the PR number (Coolify builds one per PR). With no `deploy.preview_url`, look for a URL in the PR's deployment statuses (`gh api "repos/{owner}/{repo}/deployments?ref=<head-branch>"`, then its `statuses`, field `environment_url`) or a bot comment. A preview is ready when `deploy.health_path` answers 200; poll it (a minute apart) rather than guessing. Log in with the test account named in `AGENTS.md`'s project section, if it has one. Previews share the dev database, so a PR's migration applies there when its preview starts.

---

1. **Identify the PR.** `$ARGUMENTS` is a number: use it. Otherwise list open, non-draft PRs into `default_branch` and take the oldest. Prefer `mobile` PRs (they need a real device), and add `mobile` to one that obviously needs touch or PWA testing.

2. **Read the PR**: title, body, files, labels, head branch, diff. Merging green `risk:low` PRs is `soak-merge.yml`'s job; `/test` is the hands-on walkthrough for `risk:high` PRs, or for checking one sooner.

   **Docs-only** (every file is docs or comments): skip steps 3 and 5. Check each factual claim the diff makes against the code and report it ✅ / ❌ / ⚠️, then wait for the owner's explicit "merge".

3. **Set up.** Wait for the preview, give the owner its full URL, and the head commit (`git log --oneline -1 origin/<head-branch>`) so they can tell the right build is live. Behind the base and the merged result matters: `git merge origin/<default_branch>` into the branch (never rebase or force-push).

4. **Invite code review**: drop the PR link and ask the owner to read the diff alongside testing.

5. **Test, one step at a time.** Write the fewest steps that prove the change works: happy path first, then one edge case. **Run every step you can yourself** (a `curl`, a script, Playwright against the preview with `/pipeline:preview`, a `gh` query, a reversible action) and report the result. Hand the owner only what needs a person (judging how it looks, a real phone), one instruction at a time, one sentence each, with full URLs; wait for each answer.
   - **A problem turns up:** fix it on the PR branch yourself, push, and carry on. Only a large refactor goes back to the author as a PR comment, and the merge waits.
   - **Docs check:** a user-facing change that touches none of the docs `AGENTS.md` says to update gets flagged before merge.

6. **Merge when validated.** Only after the owner's explicit "merge" (a `risk:high` PR always needs it).
   - CI must be green (GitHub may not enforce it here). Still running: subscribe to the PR's activity and end the turn. Red, or no checks at all: stop and report.
   - Merge with a merge commit (not squash or rebase). Confirm it merged.

7. **Unblock.** If the PR's issue was the last `Blocked by` of a `blocked` issue, remove `blocked` there.
